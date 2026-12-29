import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { User } from '../models/User.js';
import { resolveEffectiveFixedXI, resolveUserTournamentFormats } from '../models/AppConfig.js';
import { HttpError, wrap } from '../utils/http.js';

export const signToken = (user, sessionToken) => {
  const payload = { sub: String(user._id) };
  if (sessionToken) payload.sid = sessionToken;
  return jwt.sign(payload, config.jwtSecret, { expiresIn: config.jwtExpires });
};

export const signImpersonationToken = (targetUser, adminUser) => {
  const payload = {
    sub: String(targetUser._id),
    impBy: String(adminUser._id),
    impSid: adminUser.sessionToken || '',
  };
  return jwt.sign(payload, config.jwtSecret, { expiresIn: '12h' });
};

export const requireAuth = wrap(async (req, _res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new HttpError(401, 'Please sign in');
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    throw new HttpError(401, 'Your session has expired. Please sign in again');
  }
  const user = await User.findById(payload.sub);
  if (!user || !user.active) throw new HttpError(401, 'Account not found or disabled');

  if (payload.impBy) {
    // Super Admin impersonation session: verify the Super Admin account is still active and valid,
    // without disrupting the real user's active session or lastActiveAt timestamp.
    const admin = await User.findById(payload.impBy);
    if (!admin || !admin.active || admin.role !== 'superadmin') {
      throw new HttpError(401, 'Super Admin impersonation session is no longer valid');
    }
    if (admin.sessionToken && payload.impSid !== admin.sessionToken) {
      throw new HttpError(401, 'Super Admin session has expired. Please sign in again');
    }
    req.impersonatedBy = admin;
  } else {
    // Single-session check: non-viewer and non-scorer users must have a matching session token.
    // Viewers and tournament scorers are allowed unlimited concurrent sessions.
    if (user.role !== 'viewer' && user.role !== 'scorer' && user.sessionToken && payload.sid !== user.sessionToken) {
      throw new HttpError(401, 'You have been logged in on another device. Please sign in again');
    }

    // Keep track of user's last active timestamp (throttled to once per minute)
    const now = new Date();
    if (!user.lastActiveAt || (now.getTime() - new Date(user.lastActiveAt).getTime() > 60 * 1000)) {
      User.updateOne({ _id: user._id }, { $set: { lastActiveAt: now } }).exec().catch(() => {});
      user.lastActiveAt = now;
    }
  }

  req.user = user;
  next();
});

export const optionalAuth = wrap(async (req, _res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next();
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const user = await User.findById(payload.sub);
    if (user && user.active) {
      req.user = user;
    }
  } catch {}
  next();
});

export const requireRole = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.user.role)) return next(new HttpError(403, 'You do not have permission to do that'));
  next();
};

/** Compute subscription expiry date: monthly multiples (30, 60, 90...) map to the exact same calendar date next month (e.g., 4th -> next month 4th, clamping 31st -> 28th/30th). */
export function computePlanExpiry(startDate = new Date(), periodDays = 30) {
  const base = new Date(startDate);
  const days = Math.max(1, Math.round(Number(periodDays) || 30));
  if (days % 30 === 0) {
    const months = Math.max(1, days / 30);
    const targetMonthIndex = base.getMonth() + months;
    const targetYear = base.getFullYear() + Math.floor(targetMonthIndex / 12);
    const targetMonth = targetMonthIndex % 12;
    const lastDayOfTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
    const clampedDay = Math.min(base.getDate(), lastDayOfTargetMonth);
    return new Date(
      targetYear,
      targetMonth,
      clampedDay,
      base.getHours(),
      base.getMinutes(),
      base.getSeconds(),
      base.getMilliseconds()
    );
  }
  return new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
}

export function roundCoins(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n * 100) / 100;
}

export function computeRewardCoinsEarned(amountPaid, features = {}) {
  if (features?.rewardCoinsEnabled === false) return 0;
  const paid = Number(amountPaid);
  if (!Number.isFinite(paid) || paid <= 0) return 0;
  const pct = Number(features?.rewardCoinPercent ?? 5);
  if (!Number.isFinite(pct) || pct <= 0) return 0;
  return roundCoins((paid * pct) / 100);
}

export function resolveUserSubscription(u, features = {}) {
  const matchCredits = Math.max(0, Math.floor(Number(u?.matchCredits) || 0));
  const tournamentCredits = Math.max(0, Math.floor(Number(u?.tournamentCredits) || 0));
  const rewardCoins = roundCoins(u?.rewardCoins);
  const welcomeBonusClaimed = Boolean(u?.welcomeBonusClaimed);
  const welcomeBonusAvailable = Boolean(
    features?.subscriptionEnabled &&
    features?.welcomeFreeMatchesEnabled !== false &&
    Number(features?.welcomeFreeMatchesCount ?? 5) > 0 &&
    !welcomeBonusClaimed &&
    u?.role !== 'viewer' &&
    u?.role !== 'scorer'
  );
  const perMatchPrice = Number.isFinite(Number(features?.perMatchPrice)) ? Number(features.perMatchPrice) : 5;
  const enabled = Boolean(features?.subscriptionEnabled);
  if (!enabled) {
    return {
      systemEnabled: false,
      status: 'free',
      planKey: 'free',
      planName: 'Free (All Features Open)',
      amount: 0,
      currency: 'INR',
      isProActive: false,
      adFree: false,
      allowTournaments: true,
      unlimitedMatches: true,
      monthlyMatchLimit: null,
      unlimitedTournaments: true,
      monthlyTournamentLimit: null,
      matchCredits,
      tournamentCredits,
      rewardCoins,
      welcomeBonusClaimed,
      welcomeBonusAvailable: false,
      welcomeFreeMatchesCount: Number(features?.welcomeFreeMatchesCount ?? 5),
      perMatchPrice,
      startedAt: null,
      expiresAt: null,
      lastPaymentRef: '',
      source: 'free',
    };
  }

  const raw = u?.subscription || {};
  const expiresAt = raw.expiresAt ? new Date(raw.expiresAt) : null;
  const notExpired = !expiresAt || expiresAt.getTime() > Date.now();
  const plans = Array.isArray(features?.subscriptionPlans) ? features.subscriptionPlans : [];
  const defaultPlanCfg = plans.find((p) => p.isDefault) || plans.find((p) => p.key === 'free') || plans[0];
  const fallbackKey = defaultPlanCfg?.key || 'free';
  const isPaidActive =
    features?.monthlyPlansEnabled !== false &&
    raw.status === 'active' &&
    raw.planKey &&
    raw.planKey !== 'free' &&
    notExpired;
  const effectiveStatus = raw.status === 'active' && !notExpired ? 'expired' : (raw.status || 'free');
  const activeKey = isPaidActive ? raw.planKey : fallbackKey;

  const planCfg = plans.find((p) => p.key === activeKey) || defaultPlanCfg;

  const monthlyFreeEnabled = features?.monthlyFreeMatchesEnabled !== false;
  const unlimitedMatches = planCfg ? Boolean(planCfg.unlimitedMatches) : activeKey === 'tournament_pro';
  const defaultFreeLimit = Number.isFinite(Number(features?.monthlyFreeMatchLimit))
    ? Math.max(0, Math.round(Number(features.monthlyFreeMatchLimit)))
    : 5;
  const rawMatchLimit = unlimitedMatches
    ? null
    : Number(planCfg?.monthlyMatchLimit ?? defaultFreeLimit);
  const monthlyMatchLimit = unlimitedMatches
    ? null
    : (!isPaidActive && !monthlyFreeEnabled ? 0 : rawMatchLimit);
  const allowTournaments = planCfg ? Boolean(planCfg.allowTournaments) : true;
  const unlimitedTournaments = allowTournaments && (planCfg ? Boolean(planCfg.unlimitedTournaments) : activeKey === 'tournament_pro');
  const monthlyTournamentLimit = !allowTournaments
    ? 0
    : unlimitedTournaments
    ? null
    : Number(features?.subscriptionFreeTournamentLimit ?? planCfg?.monthlyTournamentLimit ?? 1);

  return {
    systemEnabled: true,
    status: isPaidActive ? 'active' : effectiveStatus,
    planKey: activeKey,
    planName: isPaidActive ? (planCfg?.name || raw.planName || activeKey) : (planCfg?.name || 'Free'),
    amount: isPaidActive ? (raw.amount ?? planCfg?.price ?? 0) : 0,
    currency: raw.currency || 'INR',
    isProActive: isPaidActive,
    adFree: isPaidActive ? Boolean(planCfg?.adFree ?? raw.adFree) : Boolean(planCfg?.adFree),
    allowTournaments,
    unlimitedMatches,
    monthlyMatchLimit,
    unlimitedTournaments,
    monthlyTournamentLimit,
    matchCredits,
    tournamentCredits,
    rewardCoins,
    welcomeBonusClaimed,
    welcomeBonusAvailable,
    welcomeFreeMatchesCount: Number(features?.welcomeFreeMatchesCount ?? 5),
    perMatchPrice,
    startedAt: raw.startedAt || null,
    expiresAt: raw.expiresAt || null,
    lastPaymentRef: raw.lastPaymentRef || '',
    source: raw.source || 'free',
  };
}

/** Determine whether a user can create an online match using (1) unlimited plan, (2) monthly free quota (resets 1st of month, no carryover), or (3) non-expiring purchased/welcome match credits. */
export function evaluateMatchQuota(sub, monthlyMatchesUsed = 0) {
  const used = Math.max(0, Math.floor(Number(monthlyMatchesUsed) || 0));
  const matchCredits = Math.max(0, Math.floor(Number(sub?.matchCredits) || 0));
  if (!sub?.systemEnabled) {
    return {
      enabled: false,
      allowed: true,
      reached: false,
      unlimited: true,
      reason: 'system_off',
      consumesCredit: false,
      freeLimit: null,
      freeUsed: used,
      freeRemaining: null,
      matchCredits,
    };
  }
  if (sub.unlimitedMatches || sub.monthlyMatchLimit === null || sub.monthlyMatchLimit === undefined) {
    return {
      enabled: true,
      allowed: true,
      reached: false,
      unlimited: true,
      reason: 'unlimited_plan',
      consumesCredit: false,
      freeLimit: null,
      freeUsed: used,
      freeRemaining: null,
      matchCredits,
    };
  }
  const freeLimit = Math.max(0, Math.floor(Number(sub.monthlyMatchLimit) || 0));
  const freeRemaining = Math.max(0, freeLimit - used);
  if (freeRemaining > 0) {
    return {
      enabled: true,
      allowed: true,
      reached: false,
      unlimited: false,
      reason: 'monthly_free',
      consumesCredit: false,
      freeLimit,
      freeUsed: used,
      freeRemaining,
      matchCredits,
    };
  }
  if (matchCredits > 0) {
    return {
      enabled: true,
      allowed: true,
      reached: false,
      unlimited: false,
      reason: 'match_credit',
      consumesCredit: true,
      freeLimit,
      freeUsed: used,
      freeRemaining: 0,
      matchCredits,
    };
  }
  return {
    enabled: true,
    allowed: false,
    reached: true,
    unlimited: false,
    reason: 'limit_reached',
    consumesCredit: false,
    freeLimit,
    freeUsed: used,
    freeRemaining: 0,
    matchCredits: 0,
  };
}

/** Add exact calendar years, clamping Feb 29 safely to Feb 28 in non-leap years. */
export function addCalendarYears(startDate = new Date(), years = 1) {
  const base = new Date(startDate);
  const targetYear = base.getFullYear() + Math.round(Number(years) || 1);
  const targetMonth = base.getMonth();
  const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  return new Date(
    targetYear,
    targetMonth,
    Math.min(base.getDate(), lastDay),
    base.getHours(),
    base.getMinutes(),
    base.getSeconds(),
    base.getMilliseconds()
  );
}

/** Determine whether a user can create a tournament using (1) unlimited plan, (2) yearly free allowance (renews 1 calendar year after use), or (3) purchased tournament credits (₹50 / ₹500). Welcome free matches NEVER count for tournaments. */
export function evaluateTournamentQuota(sub, yearlyFreeTournamentsUsed = 0, features = {}, nextFreeTournamentAt = null) {
  const totalCreated = Math.max(0, Math.floor(Number(yearlyFreeTournamentsUsed) || 0));
  const tournamentCredits = Math.max(0, Math.floor(Number(sub?.tournamentCredits) || 0));
  const freeTrialLimit = Math.max(0, Math.floor(Number(features?.subscriptionFreeTournamentLimit ?? 1)));

  if (!sub?.systemEnabled) {
    return {
      enabled: false,
      allowed: true,
      reached: false,
      unlimited: true,
      reason: 'system_off',
      consumesCredit: false,
      freeLimit: null,
      totalCreated,
      freeRemaining: null,
      nextFreeTournamentAt: null,
      tournamentCredits,
    };
  }
  if (sub.unlimitedTournaments) {
    return {
      enabled: true,
      allowed: true,
      reached: false,
      unlimited: true,
      reason: 'unlimited_plan',
      consumesCredit: false,
      freeLimit: null,
      totalCreated,
      freeRemaining: null,
      nextFreeTournamentAt: null,
      tournamentCredits,
    };
  }
  if (sub.allowTournaments && freeTrialLimit > totalCreated) {
    return {
      enabled: true,
      allowed: true,
      reached: false,
      unlimited: false,
      reason: 'yearly_free',
      consumesCredit: false,
      freeLimit: freeTrialLimit,
      totalCreated,
      freeRemaining: freeTrialLimit - totalCreated,
      nextFreeTournamentAt: null,
      tournamentCredits,
    };
  }
  if (tournamentCredits > 0) {
    return {
      enabled: true,
      allowed: true,
      reached: false,
      unlimited: false,
      reason: 'tournament_credit',
      consumesCredit: true,
      freeLimit: freeTrialLimit,
      totalCreated,
      freeRemaining: 0,
      nextFreeTournamentAt: nextFreeTournamentAt || null,
      tournamentCredits,
    };
  }
  return {
    enabled: true,
    allowed: false,
    reached: true,
    unlimited: false,
    reason: 'limit_reached',
    consumesCredit: false,
    freeLimit: freeTrialLimit,
    totalCreated,
    freeRemaining: 0,
    nextFreeTournamentAt: nextFreeTournamentAt || null,
    tournamentCredits: 0,
  };
}

export const publicUser = (u, features = {}) => {
  const lastActive = u.lastActiveAt ? new Date(u.lastActiveAt) : null;
  // Consider user "online" if active within the last 5 minutes
  const isOnline = !!lastActive && (Date.now() - lastActive.getTime() < 5 * 60 * 1000);
  return {
    id: String(u._id),
    name: u.name,
    username: u.username || null,
    phone: u.phone || null,
    email: u.email || null,
    role: u.role,
    active: u.active,
    fixedXI: resolveEffectiveFixedXI(u, features),
    fixedXICustom: Boolean(u.fixedXICustom),
    fixedXIRaw: u.fixedXI === null || u.fixedXI === undefined ? null : Boolean(u.fixedXI),
    ...(() => {
      const tf = resolveUserTournamentFormats(u, features);
      return {
        allowedTournamentFormats: tf.allowed,
        tournamentFormatsCustom: tf.isCustom,
        tournamentFormatsRaw: tf.raw,
      };
    })(),
    viewTeam: u.viewTeam ? String(u.viewTeam) : null,
    tournamentId: u.tournamentId ? String(u.tournamentId) : null,
    helpGuideEnabled: Boolean(u.helpGuideEnabled),
    subscription: resolveUserSubscription(u, features),
    lastActiveAt: u.lastActiveAt || null,
    lastLoginAt: u.lastLoginAt || null,
    isOnline,
    createdAt: u.createdAt,
  };
};
