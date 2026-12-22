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

export function resolveUserSubscription(u, features = {}) {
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
  const isPaidActive = raw.status === 'active' && raw.planKey && raw.planKey !== 'free' && notExpired;
  const effectiveStatus = raw.status === 'active' && !notExpired ? 'expired' : (raw.status || 'free');
  const activeKey = isPaidActive ? raw.planKey : fallbackKey;

  const planCfg = plans.find((p) => p.key === activeKey) || defaultPlanCfg;

  const unlimitedMatches = planCfg ? Boolean(planCfg.unlimitedMatches) : activeKey === 'tournament_pro';
  const monthlyMatchLimit = unlimitedMatches ? null : Number(planCfg?.monthlyMatchLimit ?? 15);
  const allowTournaments = planCfg ? Boolean(planCfg.allowTournaments) : true;
  const unlimitedTournaments = allowTournaments && (planCfg ? Boolean(planCfg.unlimitedTournaments) : activeKey === 'tournament_pro');
  const monthlyTournamentLimit = !allowTournaments
    ? 0
    : unlimitedTournaments
    ? null
    : Number(planCfg?.monthlyTournamentLimit ?? 1);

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
    startedAt: raw.startedAt || null,
    expiresAt: raw.expiresAt || null,
    lastPaymentRef: raw.lastPaymentRef || '',
    source: raw.source || 'free',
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
    subscription: resolveUserSubscription(u, features),
    lastActiveAt: u.lastActiveAt || null,
    lastLoginAt: u.lastLoginAt || null,
    isOnline,
    createdAt: u.createdAt,
  };
};
