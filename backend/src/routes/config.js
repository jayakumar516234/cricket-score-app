import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { wrap } from '../utils/http.js';
import { AppConfig, DEFAULT_MENU_VISIBILITY, ALL_MENU_KEYS, getFeatureFlags, normalizeSubscriptionPlans, normalizeMatchCreditPacks, normalizeTournamentCreditPacks, normalizeBallSyncInterval, normalizeTournamentFormatsConfig, normalizeHomePageTemplate } from '../models/AppConfig.js';
import { audit } from '../utils/audit.js';
import { buildDatabaseSnapshot } from '../utils/backup.js';
import { isRazorpayReady, getRazorpayKeyMode, resolveSubscriptionMode } from '../utils/razorpay.js';

function withGatewayMeta(features) {
  return {
    ...features,
    subscriptionMode: resolveSubscriptionMode(features),
    razorpayConfigured: isRazorpayReady(),
    razorpayKeyMode: getRazorpayKeyMode(),
  };
}

const router = Router();

// All roles that can be configured
const ROLES = ['superadmin', 'admin', 'teamadmin', 'user', 'viewer'];

// GET /api/config/menu-visibility  — superadmin only
router.get('/menu-visibility', requireAuth, requireRole('superadmin'), wrap(async (req, res) => {
  const doc = await AppConfig.findOne({ configKey: 'menu_visibility' }).lean();
  const visibility = doc?.value ?? DEFAULT_MENU_VISIBILITY;
  res.json({ visibility, allKeys: ALL_MENU_KEYS, roles: ROLES });
}));

// PUT /api/config/menu-visibility  — superadmin only
router.put('/menu-visibility', requireAuth, requireRole('superadmin'), wrap(async (req, res) => {
  const { visibility } = req.body;
  if (!visibility || typeof visibility !== 'object') {
    return res.status(400).json({ error: 'visibility object is required' });
  }

  // Validate: each role key must have an array of valid menu keys
  for (const role of ROLES) {
    if (!Array.isArray(visibility[role])) {
      return res.status(400).json({ error: `Missing or invalid visibility for role: ${role}` });
    }
    // Filter to only valid keys (ignore unknown)
    visibility[role] = visibility[role].filter((k) => ALL_MENU_KEYS.includes(k));
  }

  // Superadmin always sees everything — enforce this
  visibility['superadmin'] = [...ALL_MENU_KEYS];

  await AppConfig.findOneAndUpdate(
    { configKey: 'menu_visibility' },
    { $set: { value: visibility, updatedBy: req.user._id } },
    { upsert: true, new: true }
  );

  await audit(req.user, 'config.menu_visibility.update', 'AppConfig', null, { visibility });
  res.json({ ok: true, visibility });
}));

// GET /api/config/menu-visibility/public  — any authenticated user (to load their own visible keys)
router.get('/menu-visibility/public', requireAuth, wrap(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const role = req.user.role;
  if (role === 'superadmin') {
    const superDefaults = DEFAULT_MENU_VISIBILITY.superadmin || ALL_MENU_KEYS;
    const visibleKeys = Array.from(new Set([...ALL_MENU_KEYS, ...superDefaults, 'subscriptions']));
    return res.json({ visibleKeys });
  }
  const doc = await AppConfig.findOne({ configKey: 'menu_visibility' }).lean();
  const all = doc?.value ?? DEFAULT_MENU_VISIBILITY;
  // Map scorer → viewer for menu purposes
  const effectiveRole = role === 'scorer' ? 'viewer' : role;
  const roleDefaults = DEFAULT_MENU_VISIBILITY[effectiveRole] ?? DEFAULT_MENU_VISIBILITY.user ?? ALL_MENU_KEYS;
  const savedKeys = Array.isArray(all[effectiveRole]) ? all[effectiveRole] : roleDefaults;
  // Preserve newly introduced module keys (tournaments, support) if DB doc predates them
  const knownKeys = Array.isArray(all._knownKeys) ? all._knownKeys : [];
  const NEW_DEFAULT_KEYS = ['tournaments', 'support'];
  const missingNewDefaults = roleDefaults.filter(
    (k) => NEW_DEFAULT_KEYS.includes(k) && !knownKeys.includes(k) && !savedKeys.includes(k)
  );
  const visibleKeys = Array.from(new Set([...savedKeys, ...missingNewDefaults]));
  res.json({ visibleKeys });
}));

// GET /api/config/features — get feature flags (Super Admin)
router.get('/features', requireAuth, requireRole('superadmin'), wrap(async (req, res) => {
  const features = await getFeatureFlags();
  res.json({ features: withGatewayMeta(features) });
}));

// PUT /api/config/features — update feature flags (Super Admin only)
router.put('/features', requireAuth, requireRole('superadmin'), wrap(async (req, res) => {
  const {
    liveMatchEnabled,
    liveBallSyncInterval,
    liveChatEnabled,
    tournamentsEnabled,
    allowPublicTournaments,
    tournamentFormats,
    allowUserDeleteTeams,
    allowUserDeleteMatches,
    allowUserDeleteTournaments,
    allowAllUsersOnline,
    offlineModeEnabled,
    languageSelectionEnabled,
    openSquadEnabled,
    allowUserPlayingXiSetting,
    helpGuideEnabled,
    homePageTemplate,
    defaultPlayingXiMode,
    subscriptionEnabled,
    subscriptionFreeTournamentLimit,
    subscriptionMode,
    monthlyFreeMatchesEnabled,
    monthlyFreeMatchLimit,
    monthlyPlansEnabled,
    matchCreditsEnabled,
    tournamentPacksEnabled,
    welcomeFreeMatchesEnabled,
    welcomeFreeMatchesCount,
    subscriptionOfferBannerEnabled,
    subscriptionOfferBannerText,
    rewardCoinsEnabled,
    rewardCoinPercent,
    perMatchPrice,
    subscriptionMatchPacks,
    subscriptionTournamentPacks,
    subscriptionPlans,
    subscriptionTitle,
    subscriptionPrice,
    subscriptionDescription,
    adBannerEnabled,
    adBannerImage,
    adBannerLink,
    adBannerAlt,
    supportWhatsApp,
  } = req.body;
  const current = await getFeatureFlags();
  const nextDefaultMode = defaultPlayingXiMode === 'fixed' || defaultPlayingXiMode === 'any'
    ? defaultPlayingXiMode
    : current.defaultPlayingXiMode;

  let nextBannerImage = current.adBannerImage || '';
  if (adBannerImage !== undefined) {
    const rawImg = String(adBannerImage || '').trim();
    if (!rawImg) {
      nextBannerImage = '';
    } else if (/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(rawImg) || /^https?:\/\//i.test(rawImg)) {
      if (rawImg.length > 500000) {
        return res.status(400).json({ error: 'Ad banner image is too large (max ~350KB)' });
      }
      nextBannerImage = rawImg;
    } else {
      return res.status(400).json({ error: 'Invalid ad banner image format' });
    }
  }

  let nextBannerLink = current.adBannerLink || '';
  if (adBannerLink !== undefined) {
    const rawLink = String(adBannerLink || '').trim();
    if (!rawLink) {
      nextBannerLink = '';
    } else if (/^https?:\/\/\S+$/i.test(rawLink)) {
      nextBannerLink = rawLink.slice(0, 300);
    } else {
      return res.status(400).json({ error: 'Ad banner link must start with http:// or https://' });
    }
  }

  const nextPlans = subscriptionPlans !== undefined
    ? normalizeSubscriptionPlans(subscriptionPlans)
    : normalizeSubscriptionPlans(current.subscriptionPlans);
  const nextMatchPacks = subscriptionMatchPacks !== undefined
    ? normalizeMatchCreditPacks(subscriptionMatchPacks)
    : normalizeMatchCreditPacks(current.subscriptionMatchPacks);
  const nextTournamentPacks = subscriptionTournamentPacks !== undefined
    ? normalizeTournamentCreditPacks(subscriptionTournamentPacks)
    : normalizeTournamentCreditPacks(current.subscriptionTournamentPacks);
  const parsedPerMatch = Number(perMatchPrice);
  const nextPerMatchPrice = perMatchPrice !== undefined && Number.isFinite(parsedPerMatch) && parsedPerMatch >= 0
    ? Math.min(10000, Math.round(parsedPerMatch))
    : Number(current.perMatchPrice ?? 5);
  const parsedWelcomeCount = Number(welcomeFreeMatchesCount);
  const nextWelcomeCount = welcomeFreeMatchesCount !== undefined && Number.isFinite(parsedWelcomeCount) && parsedWelcomeCount >= 0
    ? Math.min(50, Math.round(parsedWelcomeCount))
    : Number(current.welcomeFreeMatchesCount ?? 5);
  const parsedRewardPct = Number(rewardCoinPercent);
  const nextRewardCoinPercent =
    rewardCoinPercent !== undefined && Number.isFinite(parsedRewardPct) && parsedRewardPct >= 0
      ? Math.min(50, Math.round(parsedRewardPct * 100) / 100)
      : Number(current.rewardCoinPercent ?? 5);
  const primaryPaidPlan = nextPlans.find((p) => p.enabled && p.key !== 'free') || nextPlans.find((p) => p.key === 'tournament_pro') || nextPlans[2] || nextPlans[1];
  const parsedFreeLimit = Number(subscriptionFreeTournamentLimit);
  const nextFreeLimit = Number.isFinite(parsedFreeLimit) && parsedFreeLimit >= 0
    ? Math.min(10, Math.round(parsedFreeLimit))
    : Number(current.subscriptionFreeTournamentLimit ?? 1);
  const parsedMonthlyFreeLimit = Number(monthlyFreeMatchLimit);
  const nextMonthlyFreeLimit =
    monthlyFreeMatchLimit !== undefined && Number.isFinite(parsedMonthlyFreeLimit) && parsedMonthlyFreeLimit >= 0
      ? Math.min(1000, Math.round(parsedMonthlyFreeLimit))
      : Number(current.monthlyFreeMatchLimit ?? 5);
  const syncedPlans =
    monthlyFreeMatchLimit !== undefined
      ? nextPlans.map((p) =>
          !p.unlimitedMatches && (p.key === 'free' || p.key === 'ad_free') && subscriptionPlans === undefined
            ? { ...p, monthlyMatchLimit: nextMonthlyFreeLimit }
            : p
        )
      : nextPlans;
  const resolvedMonthlyFreeLimit =
    subscriptionPlans !== undefined && monthlyFreeMatchLimit === undefined
      ? Number(syncedPlans.find((p) => p.key === 'free')?.monthlyMatchLimit ?? nextMonthlyFreeLimit)
      : nextMonthlyFreeLimit;

  const updated = {
    liveMatchEnabled: typeof liveMatchEnabled === 'boolean' ? liveMatchEnabled : current.liveMatchEnabled,
    liveBallSyncInterval: liveBallSyncInterval !== undefined
      ? normalizeBallSyncInterval(liveBallSyncInterval)
      : normalizeBallSyncInterval(current.liveBallSyncInterval),
    liveChatEnabled: typeof liveChatEnabled === 'boolean' ? liveChatEnabled : current.liveChatEnabled,
    tournamentsEnabled: typeof tournamentsEnabled === 'boolean' ? tournamentsEnabled : (current.tournamentsEnabled ?? true),
    allowPublicTournaments: typeof allowPublicTournaments === 'boolean' ? allowPublicTournaments : Boolean(current.allowPublicTournaments),
    tournamentFormats: tournamentFormats !== undefined
      ? normalizeTournamentFormatsConfig(tournamentFormats)
      : normalizeTournamentFormatsConfig(current.tournamentFormats),
    allowUserDeleteTeams: typeof allowUserDeleteTeams === 'boolean' ? allowUserDeleteTeams : Boolean(current.allowUserDeleteTeams),
    allowUserDeleteMatches: typeof allowUserDeleteMatches === 'boolean' ? allowUserDeleteMatches : Boolean(current.allowUserDeleteMatches),
    allowUserDeleteTournaments: typeof allowUserDeleteTournaments === 'boolean' ? allowUserDeleteTournaments : Boolean(current.allowUserDeleteTournaments),
    allowAllUsersOnline: typeof allowAllUsersOnline === 'boolean' ? allowAllUsersOnline : (current.allowAllUsersOnline ?? false),
    offlineModeEnabled: typeof offlineModeEnabled === 'boolean' ? offlineModeEnabled : (current.offlineModeEnabled ?? false),
    languageSelectionEnabled: typeof languageSelectionEnabled === 'boolean' ? languageSelectionEnabled : (current.languageSelectionEnabled ?? false),
    openSquadEnabled: typeof openSquadEnabled === 'boolean' ? openSquadEnabled : (current.openSquadEnabled ?? true),
    allowUserPlayingXiSetting: typeof allowUserPlayingXiSetting === 'boolean' ? allowUserPlayingXiSetting : (current.allowUserPlayingXiSetting ?? true),
    helpGuideEnabled: typeof helpGuideEnabled === 'boolean' ? helpGuideEnabled : (current.helpGuideEnabled ?? true),
    homePageTemplate: homePageTemplate !== undefined
      ? normalizeHomePageTemplate(homePageTemplate)
      : normalizeHomePageTemplate(current.homePageTemplate),
    defaultPlayingXiMode: nextDefaultMode,
    subscriptionEnabled: typeof subscriptionEnabled === 'boolean' ? subscriptionEnabled : (current.subscriptionEnabled ?? false),
    subscriptionFreeTournamentLimit: nextFreeLimit,
    subscriptionMode: ['admin_only', 'razorpay', 'mock', 'test'].includes(subscriptionMode)
      ? subscriptionMode
      : (current.subscriptionMode || 'test'),
    monthlyFreeMatchesEnabled: typeof monthlyFreeMatchesEnabled === 'boolean' ? monthlyFreeMatchesEnabled : (current.monthlyFreeMatchesEnabled ?? true),
    monthlyFreeMatchLimit: resolvedMonthlyFreeLimit,
    monthlyPlansEnabled: typeof monthlyPlansEnabled === 'boolean' ? monthlyPlansEnabled : (current.monthlyPlansEnabled ?? true),
    matchCreditsEnabled: typeof matchCreditsEnabled === 'boolean' ? matchCreditsEnabled : (current.matchCreditsEnabled ?? true),
    tournamentPacksEnabled: typeof tournamentPacksEnabled === 'boolean' ? tournamentPacksEnabled : (current.tournamentPacksEnabled ?? true),
    welcomeFreeMatchesEnabled: typeof welcomeFreeMatchesEnabled === 'boolean' ? welcomeFreeMatchesEnabled : (current.welcomeFreeMatchesEnabled ?? true),
    welcomeFreeMatchesCount: nextWelcomeCount,
    subscriptionOfferBannerEnabled: typeof subscriptionOfferBannerEnabled === 'boolean' ? subscriptionOfferBannerEnabled : (current.subscriptionOfferBannerEnabled ?? true),
    subscriptionOfferBannerText: subscriptionOfferBannerText !== undefined
      ? String(subscriptionOfferBannerText).trim().slice(0, 200)
      : (current.subscriptionOfferBannerText || ''),
    rewardCoinsEnabled: typeof rewardCoinsEnabled === 'boolean' ? rewardCoinsEnabled : (current.rewardCoinsEnabled ?? true),
    rewardCoinPercent: nextRewardCoinPercent,
    perMatchPrice: nextPerMatchPrice,
    subscriptionMatchPacks: nextMatchPacks,
    subscriptionTournamentPacks: nextTournamentPacks,
    subscriptionPlans: syncedPlans,
    subscriptionTitle: subscriptionTitle !== undefined
      ? String(subscriptionTitle).trim().slice(0, 80)
      : (primaryPaidPlan?.name || current.subscriptionTitle || 'Monthly Unlimited (All Access)'),
    subscriptionPrice: subscriptionPrice !== undefined
      ? String(subscriptionPrice).trim().slice(0, 40)
      : (`₹${primaryPaidPlan?.price ?? 49} / month`),
    subscriptionDescription: subscriptionDescription !== undefined
      ? String(subscriptionDescription).trim().slice(0, 200)
      : (primaryPaidPlan?.description || current.subscriptionDescription || ''),
    adBannerEnabled: typeof adBannerEnabled === 'boolean' ? adBannerEnabled : (current.adBannerEnabled ?? false),
    adBannerImage: nextBannerImage,
    adBannerLink: nextBannerLink,
    adBannerAlt: adBannerAlt !== undefined ? String(adBannerAlt).trim().slice(0, 80) : (current.adBannerAlt || 'Sponsored Banner'),
    supportWhatsApp: supportWhatsApp !== undefined
      ? (String(supportWhatsApp).replace(/\D/g, '').slice(-10) || current.supportWhatsApp || '9363639612')
      : (current.supportWhatsApp || '9363639612'),
  };
  await AppConfig.findOneAndUpdate(
    { configKey: 'feature_flags' },
    { $set: { value: updated, updatedBy: req.user._id } },
    { upsert: true, new: true }
  );
  await audit(req.user, 'config.features.update', 'AppConfig', null, { features: updated });
  res.json({ ok: true, features: withGatewayMeta(updated) });
}));

// GET /api/config/backup — download full JSON database snapshot (Super Admin only; auth secrets stripped)
router.get('/backup', requireAuth, requireRole('superadmin'), wrap(async (req, res) => {
  const snapshot = await buildDatabaseSnapshot({ safeForDownload: true });
  const dateTag = new Date().toISOString().slice(0, 10);
  await audit(req.user, 'config.backup.download', 'Database', null, { counts: snapshot.meta.counts });
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="cricket-db-backup-${dateTag}.json"`);
  res.send(JSON.stringify(snapshot, null, 2));
}));

// GET /api/config/features/public — any user or spectator (no login required)
router.get('/features/public', wrap(async (req, res) => {
  const features = await getFeatureFlags();
  res.json({ features: withGatewayMeta(features) });
}));

export default router;
