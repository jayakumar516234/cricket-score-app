import { Router } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Subscription } from '../models/Subscription.js';
import { User } from '../models/User.js';
import { Team } from '../models/Team.js';
import { Match } from '../models/Match.js';
import { Tournament } from '../models/Tournament.js';
import { getFeatureFlags } from '../models/AppConfig.js';
import { requireAuth, requireRole, publicUser, resolveUserSubscription, evaluateMatchQuota, evaluateTournamentQuota, computePlanExpiry } from '../middleware/auth.js';
import { HttpError, wrap, parse, sid, escapeRegex, pageParams } from '../utils/http.js';
import { audit } from '../utils/audit.js';

const router = Router();

const subscribeSchema = z.object({
  planKey: z.string().trim().min(1).max(60),
  notes: z.string().trim().max(200).optional().default(''),
});

const buyCreditsSchema = z.object({
  packKey: z.string().trim().min(1).max(60),
  notes: z.string().trim().max(200).optional().default(''),
});

const adminCreditsSchema = z.object({
  userId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid user ID').optional(),
  teamId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid team ID').optional(),
  packKey: z.string().trim().min(1).max(60).optional(),
  matches: z.coerce.number().int().min(1).max(1000).optional(),
  tournaments: z.coerce.number().int().min(1).max(500).optional(),
  amount: z.coerce.number().min(0).max(100000).optional(),
  notes: z.string().trim().max(300).optional().default(''),
});

const adminAssignSchema = z.object({
  userId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid user ID').optional(),
  teamId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid team ID').optional(),
  planKey: z.string().trim().min(1).max(60),
  amount: z.coerce.number().min(0).max(100000).optional(),
  periodDays: z.coerce.number().int().min(1).max(3650).optional(),
  notes: z.string().trim().max(300).optional().default(''),
});

const adminUpdateSchema = z.object({
  status: z.enum(['active', 'expired', 'cancelled']).optional(),
  extendDays: z.coerce.number().int().min(1).max(3650).optional(),
  amount: z.coerce.number().min(0).max(100000).optional(),
  notes: z.string().trim().max(300).optional(),
});

function formatSubDoc(doc) {
  if (!doc) return null;
  const effectiveExpired =
    doc.status === 'active' && doc.expiresAt && new Date(doc.expiresAt).getTime() <= Date.now();
  return {
    id: sid(doc._id),
    userId: doc.user?._id ? sid(doc.user._id) : sid(doc.user),
    userName: doc.userName || doc.user?.name || '',
    username: doc.username || doc.user?.username || '',
    phone: doc.user?.phone || '',
    teamId: doc.team?._id ? sid(doc.team._id) : (doc.team ? sid(doc.team) : null),
    teamName: doc.teamName || doc.team?.name || '',
    teamCode: doc.teamCode || doc.team?.code || '',
    planKey: doc.planKey,
    planName: doc.planName,
    purchaseType: doc.purchaseType || 'plan',
    creditsAdded: doc.creditsAdded || 0,
    amount: doc.amount,
    currency: doc.currency || 'INR',
    status: effectiveExpired ? 'expired' : doc.status,
    source: doc.source || 'test',
    paymentRef: doc.paymentRef,
    periodDays: doc.periodDays || 30,
    subscribedAt: doc.subscribedAt || doc.createdAt,
    expiresAt: doc.expiresAt,
    notes: doc.notes || '',
    createdByName: doc.createdBy?.name || null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

async function applyPlanToUser({ targetUser, teamDoc, plan, amount, periodDays, source, notes, actorUser }) {
  const now = new Date();
  const paymentRef = `SUB-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  if (plan.key === 'free') {
    await Subscription.updateMany(
      { user: targetUser._id, status: 'active' },
      { $set: { status: 'cancelled' } }
    );
    targetUser.subscription = {
      status: 'free',
      planKey: 'free',
      planName: plan.name,
      amount: 0,
      currency: 'INR',
      adFree: false,
      allowTournaments: false,
      startedAt: now,
      expiresAt: null,
      lastSubscriptionId: null,
      lastPaymentRef: '',
      source: 'free',
    };
    await targetUser.save();
    return null;
  }

  // Mark any prior active subscription for this user as replaced/cancelled so active counts remain accurate
  await Subscription.updateMany(
    { user: targetUser._id, status: 'active' },
    { $set: { status: 'cancelled' } }
  );

  const days = periodDays || plan.periodDays || 30;
  const expiresAt = computePlanExpiry(now, days);
  const finalAmount = amount !== undefined ? amount : plan.price;

  const subDoc = await Subscription.create({
    user: targetUser._id,
    team: teamDoc?._id || null,
    teamName: teamDoc?.name || '',
    teamCode: teamDoc?.code || '',
    userName: targetUser.name || '',
    username: targetUser.username || '',
    planKey: plan.key,
    planName: plan.name,
    purchaseType: 'plan',
    creditsAdded: 0,
    amount: finalAmount,
    currency: 'INR',
    status: 'active',
    source,
    paymentRef,
    periodDays: days,
    subscribedAt: now,
    expiresAt,
    notes: notes || '',
    createdBy: actorUser?._id || targetUser._id,
  });

  targetUser.subscription = {
    status: 'active',
    planKey: plan.key,
    planName: plan.name,
    amount: finalAmount,
    currency: 'INR',
    adFree: Boolean(plan.adFree),
    allowTournaments: Boolean(plan.allowTournaments),
    startedAt: now,
    expiresAt,
    lastSubscriptionId: subDoc._id,
    lastPaymentRef: paymentRef,
    source,
  };
  await targetUser.save();
  return subDoc;
}

export async function getMonthlyUsage(userId) {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const nextMonthStart = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const [monthlyMatchesUsed, monthlyTournamentsUsed, totalTournamentsUsed] = await Promise.all([
    Match.countDocuments({
      createdBy: userId,
      $or: [{ tournament: null }, { tournament: { $exists: false } }],
      createdAt: { $gte: monthStart },
    }),
    Tournament.countDocuments({ organizer: userId, createdAt: { $gte: monthStart } }),
    Tournament.countDocuments({ organizer: userId }),
  ]);
  return { monthlyMatchesUsed, monthlyTournamentsUsed, totalTournamentsUsed, monthStart, nextMonthStart };
}

// GET /api/subscriptions/plans — configured plans & toggle status
router.get('/plans', requireAuth, wrap(async (req, res) => {
  const [features, usage] = await Promise.all([getFeatureFlags(), getMonthlyUsage(req.user._id)]);
  const current = resolveUserSubscription(req.user, features);
  res.json({
    enabled: Boolean(features.subscriptionEnabled),
    mode: features.subscriptionMode || 'test',
    monthlyFreeMatchesEnabled: features.monthlyFreeMatchesEnabled !== false,
    monthlyPlansEnabled: features.monthlyPlansEnabled !== false,
    matchCreditsEnabled: features.matchCreditsEnabled !== false,
    tournamentPacksEnabled: features.tournamentPacksEnabled !== false,
    welcomeFreeMatchesEnabled: features.welcomeFreeMatchesEnabled !== false,
    welcomeFreeMatchesCount: Number(features.welcomeFreeMatchesCount ?? 5),
    offerBannerEnabled: Boolean(features.subscriptionOfferBannerEnabled && features.subscriptionOfferBannerText),
    offerBannerText: features.subscriptionOfferBannerText || '',
    perMatchPrice: Number(features.perMatchPrice ?? 5),
    freeTournamentLimit: Number(features.subscriptionFreeTournamentLimit ?? 1),
    supportWhatsApp: features.supportWhatsApp || '9363639612',
    plans: features.subscriptionPlans || [],
    matchPacks: features.subscriptionMatchPacks || [],
    tournamentPacks: features.subscriptionTournamentPacks || [],
    current,
    quota: evaluateMatchQuota(current, usage.monthlyMatchesUsed),
    tournamentQuota: evaluateTournamentQuota(current, usage.totalTournamentsUsed, features),
    usage,
  });
}));

// GET /api/subscriptions/me — current user's subscription & recent records
router.get('/me', requireAuth, wrap(async (req, res) => {
  const [features, usage, history] = await Promise.all([
    getFeatureFlags(),
    getMonthlyUsage(req.user._id),
    Subscription.find({ user: req.user._id })
      .sort({ subscribedAt: -1, createdAt: -1 })
      .limit(15)
      .lean(),
  ]);

  const subscription = resolveUserSubscription(req.user, features);
  res.json({
    enabled: Boolean(features.subscriptionEnabled),
    mode: features.subscriptionMode || 'test',
    monthlyFreeMatchesEnabled: features.monthlyFreeMatchesEnabled !== false,
    monthlyPlansEnabled: features.monthlyPlansEnabled !== false,
    matchCreditsEnabled: features.matchCreditsEnabled !== false,
    tournamentPacksEnabled: features.tournamentPacksEnabled !== false,
    welcomeFreeMatchesEnabled: features.welcomeFreeMatchesEnabled !== false,
    welcomeFreeMatchesCount: Number(features.welcomeFreeMatchesCount ?? 5),
    offerBannerEnabled: Boolean(features.subscriptionOfferBannerEnabled && features.subscriptionOfferBannerText),
    offerBannerText: features.subscriptionOfferBannerText || '',
    perMatchPrice: Number(features.perMatchPrice ?? 5),
    freeTournamentLimit: Number(features.subscriptionFreeTournamentLimit ?? 1),
    supportWhatsApp: features.supportWhatsApp || '9363639612',
    plans: features.subscriptionPlans || [],
    matchPacks: features.subscriptionMatchPacks || [],
    tournamentPacks: features.subscriptionTournamentPacks || [],
    subscription,
    quota: evaluateMatchQuota(subscription, usage.monthlyMatchesUsed),
    tournamentQuota: evaluateTournamentQuota(subscription, usage.totalTournamentsUsed, features),
    usage,
    history: history.map(formatSubDoc),
  });
}));

// POST /api/subscriptions/claim-welcome — one-time first-login bonus free matches (not valid for tournaments)
router.post('/claim-welcome', requireAuth, wrap(async (req, res) => {
  if (req.user.role === 'viewer' || req.user.role === 'scorer') {
    throw new HttpError(403, 'Viewer or scorer accounts cannot claim welcome bonus');
  }
  const features = await getFeatureFlags();
  if (!features.subscriptionEnabled) {
    throw new HttpError(400, 'Subscription mode is OFF — all matches are already free');
  }
  if (features.welcomeFreeMatchesEnabled === false) {
    throw new HttpError(400, 'Welcome free matches bonus is currently disabled');
  }
  const bonusCount = Math.max(0, Math.round(Number(features.welcomeFreeMatchesCount ?? 5)));
  if (bonusCount <= 0) {
    throw new HttpError(400, 'Welcome free matches bonus is currently 0');
  }

  const claimedUser = await User.findOneAndUpdate(
    { _id: req.user._id, welcomeBonusClaimed: { $ne: true } },
    {
      $set: { welcomeBonusClaimed: true, welcomeBonusClaimedAt: new Date() },
      $inc: { matchCredits: bonusCount },
    },
    { new: true }
  );
  if (!claimedUser) {
    throw new HttpError(409, 'You have already claimed your first-time welcome free matches');
  }

  const primaryTeam = await Team.findOne({
    createdBy: req.user._id,
    isGuest: { $ne: true },
    isOpponent: { $ne: true },
  }).select('_id name code').lean();

  const paymentRef = `WEL-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const subDoc = await Subscription.create({
    user: req.user._id,
    team: primaryTeam?._id || null,
    teamName: primaryTeam?.name || '',
    teamCode: primaryTeam?.code || '',
    userName: req.user.name || '',
    username: req.user.username || '',
    planKey: 'welcome_bonus',
    planName: `Welcome Gift (${bonusCount} Free Matches)`,
    purchaseType: 'welcome',
    creditsAdded: bonusCount,
    amount: 0,
    currency: 'INR',
    status: 'active',
    source: 'test',
    paymentRef,
    periodDays: 0,
    subscribedAt: new Date(),
    expiresAt: null,
    notes: `One-time first-login bonus: ${bonusCount} free matches (matches only)`,
    createdBy: req.user._id,
  });

  await audit(req.user, 'subscription.welcome.claim', 'Subscription', subDoc._id, {
    creditsAdded: bonusCount,
    totalMatchCredits: claimedUser.matchCredits,
  });

  res.status(201).json({
    ok: true,
    message: `Welcome gift claimed! ${bonusCount} free matches added to your account.`,
    subscription: formatSubDoc(subDoc),
    user: publicUser(claimedUser, features),
  });
}));

// POST /api/subscriptions/subscribe — user activates/tests a plan (no bank details required)
router.post('/subscribe', requireAuth, wrap(async (req, res) => {
  if (req.user.role === 'viewer' || req.user.role === 'scorer') {
    throw new HttpError(403, 'Viewer or scorer accounts cannot manage subscriptions');
  }
  const features = await getFeatureFlags();
  if (!features.subscriptionEnabled) {
    throw new HttpError(400, 'Subscription mode is currently OFF — all features are free for everyone');
  }
  if (features.subscriptionMode === 'admin_only' && req.user.role !== 'superadmin') {
    throw new HttpError(403, 'Please contact support to activate your subscription plan');
  }

  const { planKey, notes } = parse(subscribeSchema, req.body);
  if (planKey !== 'free' && features.monthlyPlansEnabled === false) {
    throw new HttpError(400, 'Monthly subscription plans are currently turned OFF by Super Admin');
  }
  const plan = (features.subscriptionPlans || []).find((p) => p.key === planKey);
  if (!plan || !plan.enabled) {
    throw new HttpError(400, 'Selected subscription plan is not currently available');
  }

  const primaryTeam = await Team.findOne({
    createdBy: req.user._id,
    isGuest: { $ne: true },
    isOpponent: { $ne: true },
  }).select('_id name code').lean();

  const subDoc = await applyPlanToUser({
    targetUser: req.user,
    teamDoc: primaryTeam,
    plan,
    source: 'test',
    notes: notes || (planKey === 'free' ? 'Switched back to Free plan' : 'Activated in app'),
    actorUser: req.user,
  });

  await audit(req.user, 'subscription.activate', 'Subscription', subDoc?._id || req.user._id, {
    planKey,
    amount: plan.price,
    team: primaryTeam?.name || '',
  });

  res.status(subDoc ? 201 : 200).json({
    ok: true,
    message: planKey === 'free' ? 'Switched to Free Plan' : `${plan.name} activated successfully!`,
    subscription: subDoc ? formatSubDoc(subDoc) : null,
    user: publicUser(req.user, features),
  });
}));

// POST /api/subscriptions/buy-credits — user purchases pay-per-match credits (₹5/match, ₹45/10, ₹100/22)
router.post('/buy-credits', requireAuth, wrap(async (req, res) => {
  if (req.user.role === 'viewer' || req.user.role === 'scorer') {
    throw new HttpError(403, 'Viewer or scorer accounts cannot purchase match credits');
  }
  const features = await getFeatureFlags();
  if (!features.subscriptionEnabled) {
    throw new HttpError(400, 'Subscription mode is currently OFF — all matches are already free');
  }
  if (features.matchCreditsEnabled === false) {
    throw new HttpError(400, 'Pay-per-match packs are currently turned OFF by Super Admin');
  }
  if (features.subscriptionMode === 'admin_only' && req.user.role !== 'superadmin') {
    throw new HttpError(403, 'Please contact support to add match credits');
  }

  const { packKey, notes } = parse(buyCreditsSchema, req.body);
  const pack = (features.subscriptionMatchPacks || []).find((p) => p.key === packKey);
  if (!pack || !pack.enabled) {
    throw new HttpError(400, 'Selected match pack is not currently available');
  }

  const primaryTeam = await Team.findOne({
    createdBy: req.user._id,
    isGuest: { $ne: true },
    isOpponent: { $ne: true },
  }).select('_id name code').lean();

  const now = new Date();
  const paymentRef = `CRD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  const [updatedUser, subDoc] = await Promise.all([
    User.findByIdAndUpdate(
      req.user._id,
      { $inc: { matchCredits: pack.matches } },
      { new: true }
    ),
    Subscription.create({
      user: req.user._id,
      team: primaryTeam?._id || null,
      teamName: primaryTeam?.name || '',
      teamCode: primaryTeam?.code || '',
      userName: req.user.name || '',
      username: req.user.username || '',
      planKey: pack.key,
      planName: pack.name,
      purchaseType: 'credits',
      creditsAdded: pack.matches,
      amount: pack.price,
      currency: 'INR',
      status: 'active',
      source: 'test',
      paymentRef,
      periodDays: 0,
      subscribedAt: now,
      expiresAt: null,
      notes: notes || `${pack.matches} match credit${pack.matches > 1 ? 's' : ''} added`,
      createdBy: req.user._id,
    }),
  ]);

  await audit(req.user, 'subscription.credits.buy', 'Subscription', subDoc._id, {
    packKey: pack.key,
    matches: pack.matches,
    amount: pack.price,
    totalCredits: updatedUser?.matchCredits ?? pack.matches,
  });

  res.status(201).json({
    ok: true,
    message: `${pack.matches} match credit${pack.matches > 1 ? 's' : ''} added! Balance: ${updatedUser?.matchCredits ?? pack.matches} matches.`,
    subscription: formatSubDoc(subDoc),
    user: publicUser(updatedUser || req.user, features),
  });
}));

// POST /api/subscriptions/buy-tournament-credits — user buys tournament pass (₹50 / 1 or ₹500 / 12)
router.post('/buy-tournament-credits', requireAuth, wrap(async (req, res) => {
  if (req.user.role === 'viewer' || req.user.role === 'scorer') {
    throw new HttpError(403, 'Viewer or scorer accounts cannot purchase tournament credits');
  }
  const features = await getFeatureFlags();
  if (!features.subscriptionEnabled) {
    throw new HttpError(400, 'Subscription mode is currently OFF');
  }
  if (features.tournamentPacksEnabled === false) {
    throw new HttpError(400, 'Tournament packs are currently turned OFF by Super Admin');
  }
  if (features.subscriptionMode === 'admin_only' && req.user.role !== 'superadmin') {
    throw new HttpError(403, 'Please contact support to purchase tournament packs');
  }

  const { packKey, notes } = parse(buyCreditsSchema, req.body);
  const pack = (features.subscriptionTournamentPacks || []).find((p) => p.key === packKey);
  if (!pack || !pack.enabled) {
    throw new HttpError(400, 'Selected tournament pack is not currently available');
  }

  const primaryTeam = await Team.findOne({
    createdBy: req.user._id,
    isGuest: { $ne: true },
    isOpponent: { $ne: true },
  }).select('_id name code').lean();

  const now = new Date();
  const paymentRef = `TRN-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  const [updatedUser, subDoc] = await Promise.all([
    User.findByIdAndUpdate(
      req.user._id,
      { $inc: { tournamentCredits: pack.tournaments } },
      { new: true }
    ),
    Subscription.create({
      user: req.user._id,
      team: primaryTeam?._id || null,
      teamName: primaryTeam?.name || '',
      teamCode: primaryTeam?.code || '',
      userName: req.user.name || '',
      username: req.user.username || '',
      planKey: pack.key,
      planName: pack.name,
      purchaseType: 'tournament_credits',
      creditsAdded: pack.tournaments,
      amount: pack.price,
      currency: 'INR',
      status: 'active',
      source: 'test',
      paymentRef,
      periodDays: 0,
      subscribedAt: now,
      expiresAt: null,
      notes: notes || `${pack.tournaments} tournament credit${pack.tournaments > 1 ? 's' : ''} added`,
      createdBy: req.user._id,
    }),
  ]);

  await audit(req.user, 'subscription.tournament_credits.buy', 'Subscription', subDoc._id, {
    packKey: pack.key,
    tournaments: pack.tournaments,
    amount: pack.price,
    totalTournamentCredits: updatedUser?.tournamentCredits ?? pack.tournaments,
  });

  res.status(201).json({
    ok: true,
    message: `${pack.tournaments} tournament credit${pack.tournaments > 1 ? 's' : ''} added! Balance: ${updatedUser?.tournamentCredits ?? pack.tournaments}.`,
    subscription: formatSubDoc(subDoc),
    user: publicUser(updatedUser || req.user, features),
  });
}));

// ======================================================
// SUPER ADMIN ONLY: Subscription Records, Totals & Controls
// ======================================================

// GET /api/subscriptions/admin/list — Super Admin only
router.get('/admin/list', requireAuth, requireRole('superadmin'), wrap(async (req, res) => {
  const { page, limit, skip } = pageParams(req.query);
  const filter = {};
  if (typeof req.query.planKey === 'string' && req.query.planKey.trim()) {
    filter.planKey = req.query.planKey.trim().slice(0, 60);
  }
  if (['active', 'expired', 'cancelled'].includes(req.query.status)) {
    filter.status = req.query.status;
  }
  if (req.query.search) {
    const rx = new RegExp(escapeRegex(String(req.query.search).trim()), 'i');
    filter.$or = [
      { teamName: rx },
      { teamCode: rx },
      { userName: rx },
      { username: rx },
      { paymentRef: rx },
      { planName: rx },
    ];
  }

  const now = new Date();
  const [docs, total, totalsAgg] = await Promise.all([
    Subscription.find(filter)
      .populate('user', 'name username phone')
      .populate('team', 'name code location')
      .populate('createdBy', 'name username')
      .sort({ subscribedAt: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Subscription.countDocuments(filter),
    Subscription.aggregate([
      {
        $group: {
          _id: null,
          totalCount: { $sum: 1 },
          totalRevenue: {
            $sum: {
              $cond: [{ $ne: ['$status', 'cancelled'] }, '$amount', 0],
            },
          },
          activeCount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$status', 'active'] },
                    { $or: [{ $eq: ['$expiresAt', null] }, { $gt: ['$expiresAt', now] }] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          adFreeCount: {
            $sum: {
              $cond: [{ $eq: ['$planKey', 'ad_free'] }, 1, 0],
            },
          },
          tournamentProCount: {
            $sum: {
              $cond: [{ $eq: ['$planKey', 'tournament_pro'] }, 1, 0],
            },
          },
          creditPackCount: {
            $sum: {
              $cond: [{ $eq: ['$purchaseType', 'credits'] }, 1, 0],
            },
          },
        },
      },
    ]),
  ]);

  const summary = totalsAgg[0] || {
    totalCount: 0,
    totalRevenue: 0,
    activeCount: 0,
    adFreeCount: 0,
    tournamentProCount: 0,
    creditPackCount: 0,
  };

  res.json({
    items: docs.map(formatSubDoc),
    total,
    page,
    pages: Math.ceil(total / limit) || 1,
    summary: {
      totalCount: summary.totalCount || 0,
      totalRevenue: summary.totalRevenue || 0,
      activeCount: summary.activeCount || 0,
      adFreeCount: summary.adFreeCount || 0,
      tournamentProCount: summary.tournamentProCount || 0,
      creditPackCount: summary.creditPackCount || 0,
    },
  });
}));

// GET /api/subscriptions/admin/candidates — list teams/users for Super Admin assignment
router.get('/admin/candidates', requireAuth, requireRole('superadmin'), wrap(async (_req, res) => {
  const [teams, users] = await Promise.all([
    Team.find({ isGuest: { $ne: true }, isOpponent: { $ne: true } })
      .select('_id name code createdBy')
      .sort({ name: 1 })
      .lean(),
    User.find({ role: { $in: ['user', 'teamadmin', 'admin'] }, active: true })
      .select('_id name username subscription')
      .sort({ name: 1 })
      .lean(),
  ]);
  const userMap = new Map(users.map((u) => [sid(u._id), u]));
  res.json({
    teams: teams.map((t) => {
      const owner = userMap.get(sid(t.createdBy));
      return {
        teamId: sid(t._id),
        teamName: t.name,
        teamCode: t.code,
        userId: owner ? sid(owner._id) : null,
        userName: owner?.name || '',
        username: owner?.username || '',
      };
    }).filter((t) => t.userId),
    users: users.map((u) => ({
      userId: sid(u._id),
      userName: u.name,
      username: u.username,
      currentPlanKey: u.subscription?.planKey || 'free',
      currentStatus: u.subscription?.status || 'free',
    })),
  });
}));

// GET /api/subscriptions/admin/:subId — single subscription detail (Super Admin only)
router.get('/admin/:subId', requireAuth, requireRole('superadmin'), wrap(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.subId)) throw new HttpError(404, 'Subscription record not found');
  const doc = await Subscription.findById(req.params.subId)
    .populate('user', 'name username phone email')
    .populate('team', 'name code location ballType')
    .populate('createdBy', 'name username')
    .lean();
  if (!doc) throw new HttpError(404, 'Subscription record not found');
  res.json({ subscription: formatSubDoc(doc) });
}));

// POST /api/subscriptions/admin/assign — Super Admin activates or changes a team/user subscription
router.post('/admin/assign', requireAuth, requireRole('superadmin'), wrap(async (req, res) => {
  const d = parse(adminAssignSchema, req.body);
  const features = await getFeatureFlags();
  const plan = (features.subscriptionPlans || []).find((p) => p.key === d.planKey);
  if (!plan) throw new HttpError(400, 'Invalid subscription plan');

  let teamDoc = null;
  let targetUser = null;
  if (d.teamId) {
    teamDoc = await Team.findById(d.teamId).select('_id name code createdBy').lean();
    if (!teamDoc) throw new HttpError(404, 'Team not found');
    targetUser = await User.findById(teamDoc.createdBy);
  } else if (d.userId) {
    targetUser = await User.findById(d.userId);
    if (targetUser) {
      teamDoc = await Team.findOne({ createdBy: targetUser._id, isGuest: { $ne: true }, isOpponent: { $ne: true } })
        .select('_id name code')
        .lean();
    }
  }
  if (!targetUser) throw new HttpError(404, 'Team owner / user account not found');

  const subDoc = await applyPlanToUser({
    targetUser,
    teamDoc,
    plan,
    amount: d.amount,
    periodDays: d.periodDays,
    source: 'admin',
    notes: d.notes || 'Activated by Super Admin',
    actorUser: req.user,
  });

  await audit(req.user, 'subscription.admin.assign', 'Subscription', subDoc?._id || targetUser._id, {
    targetUser: targetUser.username,
    team: teamDoc?.name || '',
    planKey: d.planKey,
    amount: subDoc?.amount ?? 0,
  });

  res.status(201).json({
    ok: true,
    message: d.planKey === 'free' ? `Reset ${targetUser.name} to Free Plan` : `${plan.name} assigned to ${teamDoc?.name || targetUser.name}`,
    subscription: subDoc ? formatSubDoc(subDoc) : null,
  });
}));

// POST /api/subscriptions/admin/add-credits — Super Admin grants match credits (₹5/match or ₹100/22 matches)
router.post('/admin/add-credits', requireAuth, requireRole('superadmin'), wrap(async (req, res) => {
  const d = parse(adminCreditsSchema, req.body);
  const features = await getFeatureFlags();
  const pack = d.packKey ? (features.subscriptionMatchPacks || []).find((p) => p.key === d.packKey) : null;
  const matchesToAdd = d.matches ?? pack?.matches;
  if (!matchesToAdd || matchesToAdd < 1) {
    throw new HttpError(400, 'Select a valid match pack or enter match count');
  }

  let teamDoc = null;
  let targetUser = null;
  if (d.teamId) {
    teamDoc = await Team.findById(d.teamId).select('_id name code createdBy').lean();
    if (!teamDoc) throw new HttpError(404, 'Team not found');
    targetUser = await User.findById(teamDoc.createdBy);
  } else if (d.userId) {
    targetUser = await User.findById(d.userId);
    if (targetUser) {
      teamDoc = await Team.findOne({ createdBy: targetUser._id, isGuest: { $ne: true }, isOpponent: { $ne: true } })
        .select('_id name code')
        .lean();
    }
  }
  if (!targetUser) throw new HttpError(404, 'Team owner / user account not found');

  const now = new Date();
  const paymentRef = `CRD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const finalAmount = d.amount !== undefined
    ? d.amount
    : (pack ? pack.price : matchesToAdd * Number(features.perMatchPrice ?? 5));

  const [updatedUser, subDoc] = await Promise.all([
    User.findByIdAndUpdate(targetUser._id, { $inc: { matchCredits: matchesToAdd } }, { new: true }),
    Subscription.create({
      user: targetUser._id,
      team: teamDoc?._id || null,
      teamName: teamDoc?.name || '',
      teamCode: teamDoc?.code || '',
      userName: targetUser.name || '',
      username: targetUser.username || '',
      planKey: pack?.key || `pack_${matchesToAdd}`,
      planName: pack?.name || `${matchesToAdd} Match Credits`,
      purchaseType: 'credits',
      creditsAdded: matchesToAdd,
      amount: finalAmount,
      currency: 'INR',
      status: 'active',
      source: 'admin',
      paymentRef,
      periodDays: 0,
      subscribedAt: now,
      expiresAt: null,
      notes: d.notes || `Added ${matchesToAdd} match credits by Super Admin`,
      createdBy: req.user._id,
    }),
  ]);

  await audit(req.user, 'subscription.admin.credits', 'Subscription', subDoc._id, {
    targetUser: targetUser.username,
    team: teamDoc?.name || '',
    matches: matchesToAdd,
    amount: finalAmount,
  });

  res.status(201).json({
    ok: true,
    message: `Added ${matchesToAdd} match credits to ${teamDoc?.name || targetUser.name} (Balance: ${updatedUser?.matchCredits ?? matchesToAdd})`,
    subscription: formatSubDoc(subDoc),
  });
}));

// POST /api/subscriptions/admin/add-tournament-credits — Super Admin grants tournament credits (₹50 / ₹500)
router.post('/admin/add-tournament-credits', requireAuth, requireRole('superadmin'), wrap(async (req, res) => {
  const d = parse(adminCreditsSchema, req.body);
  const features = await getFeatureFlags();
  const pack = d.packKey ? (features.subscriptionTournamentPacks || []).find((p) => p.key === d.packKey) : null;
  const countToAdd = d.tournaments ?? pack?.tournaments;
  if (!countToAdd || countToAdd < 1) {
    throw new HttpError(400, 'Select a valid tournament pack or enter tournament count');
  }

  let teamDoc = null;
  let targetUser = null;
  if (d.teamId) {
    teamDoc = await Team.findById(d.teamId).select('_id name code createdBy').lean();
    if (!teamDoc) throw new HttpError(404, 'Team not found');
    targetUser = await User.findById(teamDoc.createdBy);
  } else if (d.userId) {
    targetUser = await User.findById(d.userId);
    if (targetUser) {
      teamDoc = await Team.findOne({ createdBy: targetUser._id, isGuest: { $ne: true }, isOpponent: { $ne: true } })
        .select('_id name code')
        .lean();
    }
  }
  if (!targetUser) throw new HttpError(404, 'Team owner / user account not found');

  const now = new Date();
  const paymentRef = `TRN-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const finalAmount = d.amount !== undefined
    ? d.amount
    : (pack ? pack.price : countToAdd * 50);

  const [updatedUser, subDoc] = await Promise.all([
    User.findByIdAndUpdate(targetUser._id, { $inc: { tournamentCredits: countToAdd } }, { new: true }),
    Subscription.create({
      user: targetUser._id,
      team: teamDoc?._id || null,
      teamName: teamDoc?.name || '',
      teamCode: teamDoc?.code || '',
      userName: targetUser.name || '',
      username: targetUser.username || '',
      planKey: pack?.key || `trn_${countToAdd}`,
      planName: pack?.name || `${countToAdd} Tournament Credits`,
      purchaseType: 'tournament_credits',
      creditsAdded: countToAdd,
      amount: finalAmount,
      currency: 'INR',
      status: 'active',
      source: 'admin',
      paymentRef,
      periodDays: 0,
      subscribedAt: now,
      expiresAt: null,
      notes: d.notes || `Added ${countToAdd} tournament credits by Super Admin`,
      createdBy: req.user._id,
    }),
  ]);

  await audit(req.user, 'subscription.admin.tournament_credits', 'Subscription', subDoc._id, {
    targetUser: targetUser.username,
    team: teamDoc?.name || '',
    tournaments: countToAdd,
    amount: finalAmount,
  });

  res.status(201).json({
    ok: true,
    message: `Added ${countToAdd} tournament credits to ${teamDoc?.name || targetUser.name} (Balance: ${updatedUser?.tournamentCredits ?? countToAdd})`,
    subscription: formatSubDoc(subDoc),
  });
}));

// PATCH /api/subscriptions/admin/:subId — Super Admin updates status / extends validity / notes
router.patch('/admin/:subId', requireAuth, requireRole('superadmin'), wrap(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.subId)) throw new HttpError(404, 'Subscription record not found');
  const d = parse(adminUpdateSchema, req.body);
  const doc = await Subscription.findById(req.params.subId);
  if (!doc) throw new HttpError(404, 'Subscription record not found');

  if (d.status !== undefined) doc.status = d.status;
  if (d.amount !== undefined) doc.amount = d.amount;
  if (d.notes !== undefined) doc.notes = d.notes;
  if (d.extendDays !== undefined) {
    const baseDate = doc.expiresAt && new Date(doc.expiresAt).getTime() > Date.now()
      ? new Date(doc.expiresAt)
      : new Date();
    doc.expiresAt = computePlanExpiry(baseDate, d.extendDays);
    doc.periodDays = (doc.periodDays || 30) + d.extendDays;
    if (doc.status === 'expired') doc.status = 'active';
  }
  await doc.save();

  // Keep User.subscription synced if this is the user's latest subscription
  const targetUser = await User.findById(doc.user);
  if (targetUser && (!targetUser.subscription?.lastSubscriptionId || sid(targetUser.subscription.lastSubscriptionId) === sid(doc._id))) {
    targetUser.subscription.status = doc.status;
    targetUser.subscription.amount = doc.amount;
    targetUser.subscription.expiresAt = doc.expiresAt;
    await targetUser.save();
  }

  await audit(req.user, 'subscription.admin.update', 'Subscription', doc._id, d);
  const populated = await Subscription.findById(doc._id)
    .populate('user', 'name username phone')
    .populate('team', 'name code location')
    .populate('createdBy', 'name username')
    .lean();

  res.json({ ok: true, subscription: formatSubDoc(populated) });
}));

export default router;
