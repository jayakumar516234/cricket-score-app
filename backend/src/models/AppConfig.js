import mongoose from 'mongoose';

// Stores global app configuration, keyed by configKey (singleton per key)
const AppConfigSchema = new mongoose.Schema(
  {
    configKey: { type: String, required: true, unique: true, index: true },
    value: { type: mongoose.Schema.Types.Mixed, required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const AppConfig = mongoose.model('AppConfig', AppConfigSchema);

// Default menu visibility — which nav keys are visible per role
// Keys match the Layout.jsx nav `key` field
export const DEFAULT_MENU_VISIBILITY = {
  superadmin: ['home', 'teams', 'matches', 'tournaments', 'users', 'support', 'audit', 'settings'],
  admin:      ['home', 'teams', 'matches', 'tournaments', 'users', 'support', 'settings'],
  teamadmin:  ['home', 'teams', 'matches', 'tournaments', 'support', 'settings'],
  user:       ['home', 'teams', 'matches', 'tournaments', 'support', 'settings'],
  viewer:     ['home', 'teams', 'matches', 'tournaments', 'support', 'settings'],
};

export const ALL_MENU_KEYS = ['home', 'teams', 'matches', 'tournaments', 'users', 'support', 'audit', 'settings'];

export const DEFAULT_SUBSCRIPTION_PLANS = [
  {
    key: 'free',
    name: 'Free',
    price: 0,
    periodDays: 30,
    enabled: true,
    isDefault: true,
    isCustom: false,
    adFree: false,
    allowTournaments: true,
    unlimitedMatches: false,
    monthlyMatchLimit: 15,
    unlimitedTournaments: false,
    monthlyTournamentLimit: 1,
    description: '15 matches/month · 1 tournament/month · Standard ads',
  },
  {
    key: 'ad_free',
    name: 'Ad-Free',
    price: 29,
    periodDays: 30,
    enabled: false,
    isDefault: false,
    isCustom: false,
    adFree: true,
    allowTournaments: true,
    unlimitedMatches: false,
    monthlyMatchLimit: 15,
    unlimitedTournaments: false,
    monthlyTournamentLimit: 1,
    description: '100% Ad-Free · 15 matches/month · 1 tournament/month',
  },
  {
    key: 'tournament_pro',
    name: 'All Access',
    price: 50,
    periodDays: 30,
    enabled: false,
    isDefault: false,
    isCustom: false,
    adFree: true,
    allowTournaments: true,
    unlimitedMatches: true,
    monthlyMatchLimit: 0,
    unlimitedTournaments: true,
    monthlyTournamentLimit: 0,
    description: '100% Ad-Free · Unlimited matches & tournaments · All modules',
  },
];

const CORE_PLAN_KEYS = new Set(DEFAULT_SUBSCRIPTION_PLANS.map((p) => p.key));

function normalizePlanEntry(incoming = {}, def = {}, fallbackKey = 'custom_plan', isCustom = false) {
  const parsedPrice = Number(incoming.price);
  const parsedDays = Number(incoming.periodDays);
  const parsedMatchLimit = Number(incoming.monthlyMatchLimit);
  const parsedTrnLimit = Number(incoming.monthlyTournamentLimit);
  const unlimitedMatches = typeof incoming.unlimitedMatches === 'boolean' ? incoming.unlimitedMatches : Boolean(def.unlimitedMatches);
  const unlimitedTournaments = typeof incoming.unlimitedTournaments === 'boolean' ? incoming.unlimitedTournaments : Boolean(def.unlimitedTournaments);
  const key = def.key || fallbackKey;

  return {
    key,
    name: typeof incoming.name === 'string' && incoming.name.trim() ? incoming.name.trim().slice(0, 80) : (def.name || 'Custom Plan'),
    price: Number.isFinite(parsedPrice) && parsedPrice >= 0 ? Math.min(100000, Math.round(parsedPrice)) : (def.price ?? 0),
    periodDays: Number.isFinite(parsedDays) && parsedDays >= 1 ? Math.min(3650, Math.round(parsedDays)) : (def.periodDays ?? 30),
    enabled: typeof incoming.enabled === 'boolean' ? incoming.enabled : Boolean(def.enabled),
    isDefault: Boolean(incoming.isDefault ?? def.isDefault),
    isCustom: Boolean(isCustom),
    adFree: typeof incoming.adFree === 'boolean' ? incoming.adFree : Boolean(def.adFree),
    allowTournaments: typeof incoming.allowTournaments === 'boolean' ? incoming.allowTournaments : (def.allowTournaments !== false),
    unlimitedMatches,
    monthlyMatchLimit: unlimitedMatches
      ? 0
      : (Number.isFinite(parsedMatchLimit) && parsedMatchLimit >= 0 ? Math.min(1000, Math.round(parsedMatchLimit)) : (def.monthlyMatchLimit ?? 15)),
    unlimitedTournaments,
    monthlyTournamentLimit: unlimitedTournaments
      ? 0
      : (Number.isFinite(parsedTrnLimit) && parsedTrnLimit >= 0 ? Math.min(100, Math.round(parsedTrnLimit)) : (def.monthlyTournamentLimit ?? 1)),
    description: typeof incoming.description === 'string' && incoming.description.trim()
      ? incoming.description.trim().slice(0, 200)
      : (def.description || ''),
  };
}

export function normalizeSubscriptionPlans(rawPlans) {
  const incomingList = Array.isArray(rawPlans) ? rawPlans : [];
  const byKey = new Map(
    incomingList
      .filter((p) => p && typeof p.key === 'string')
      .map((p) => [p.key, p])
  );

  const normalizedCore = DEFAULT_SUBSCRIPTION_PLANS.map((def) =>
    normalizePlanEntry(byKey.get(def.key) || {}, def, def.key, false)
  );

  const seenKeys = new Set(CORE_PLAN_KEYS);
  const normalizedCustom = [];
  for (let i = 0; i < incomingList.length && normalizedCore.length + normalizedCustom.length < 15; i++) {
    const item = incomingList[i];
    if (!item || typeof item !== 'object') continue;
    const rawKey = typeof item.key === 'string' ? item.key.trim() : '';
    if (CORE_PLAN_KEYS.has(rawKey)) continue;

    let safeKey = rawKey
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
    if (!safeKey || seenKeys.has(safeKey)) {
      safeKey = `custom_${i + 1}`;
      let suffix = 1;
      while (seenKeys.has(safeKey)) {
        safeKey = `custom_${i + 1}_${suffix++}`;
      }
    }
    seenKeys.add(safeKey);
    normalizedCustom.push(
      normalizePlanEntry(
        item,
        {
          name: 'Custom Plan',
          price: 99,
          periodDays: 30,
          enabled: true,
          isDefault: false,
          adFree: true,
          allowTournaments: true,
          unlimitedMatches: false,
          monthlyMatchLimit: 30,
          unlimitedTournaments: false,
          monthlyTournamentLimit: 2,
          description: 'Custom subscription plan',
        },
        safeKey,
        true
      )
    );
  }

  const combined = [...normalizedCore, ...normalizedCustom];
  // Ensure exactly one default plan (prefer explicit incoming selection, fallback to 'free')
  const defaultIdx = combined.findIndex((p) => p.isDefault);
  const targetDefaultIdx = defaultIdx >= 0 ? defaultIdx : 0;
  return combined.map((p, idx) => ({
    ...p,
    isDefault: idx === targetDefaultIdx,
  }));
}

// Default global feature flags controlled by Super Admin
export const DEFAULT_FEATURE_FLAGS = {
  liveMatchEnabled: true,       // Master switch for live ball-by-ball score updates
  liveBallSyncInterval: 1,      // Sync DB every N balls (1..6, default 1) when live sync is active
  liveChatEnabled: true,        // Master switch for live match fan chat & reactions
  tournamentsEnabled: true,     // Master switch for Tournaments module
  allowAllUsersOnline: true,    // When offline mode is disabled, allow all users to score online
  offlineModeEnabled: false,    // Master switch: when false, offline mode is completely hidden from users
  languageSelectionEnabled: false, // Master switch: when false, language selection is hidden and defaults to English
  openSquadEnabled: true,       // Legacy flag kept for backwards compatibility
  allowUserPlayingXiSetting: false, // Master switch: when true, regular users see & change Playing XI Mode in Settings
  defaultPlayingXiMode: process.env.NODE_ENV === 'test' ? 'fixed' : 'any', // 'any' = Any Players (Open Squad) | 'fixed' = Fixed 11 Players
  subscriptionEnabled: false,   // Master switch: when false, ALL features are free for everyone
  subscriptionFreeTournamentLimit: 1, // When subscriptionEnabled is true: 0 = requires Tournament Pro, 1 = 1 free tournament allowed
  subscriptionMode: 'test',     // 'test' (in-app test activation) | 'admin_only' (Super Admin assigns)
  subscriptionPlans: DEFAULT_SUBSCRIPTION_PLANS,
  subscriptionTitle: 'Tournament Pro (All Access)',
  subscriptionPrice: '₹50 / month',
  subscriptionDescription: 'Ad-Free + Create & manage Tournaments + All Access',
  adBannerEnabled: false,       // Master switch: when true & adBannerImage set, banner ad shows in app
  adBannerImage: '',            // 1200x200 (6:1) banner data URL or https image URL
  adBannerLink: '',             // Optional sponsor click URL
  adBannerAlt: 'Sponsored Banner',
};

export function normalizeBallSyncInterval(val) {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(6, n);
}

export async function getFeatureFlags() {
  const doc = await AppConfig.findOne({ configKey: 'feature_flags' }).lean();
  const merged = { ...DEFAULT_FEATURE_FLAGS, ...(doc?.value || {}) };
  merged.liveBallSyncInterval = normalizeBallSyncInterval(merged.liveBallSyncInterval);
  merged.subscriptionPlans = normalizeSubscriptionPlans(doc?.value?.subscriptionPlans);
  return merged;
}

export function resolveEffectiveFixedXI(user, features = {}) {
  const defaultFixed = (features.defaultPlayingXiMode || DEFAULT_FEATURE_FLAGS.defaultPlayingXiMode) === 'fixed';
  if (!user) return defaultFixed;

  if (user.fixedXICustom) {
    if (
      user.role === 'superadmin' ||
      user.role === 'admin' ||
      features.allowUserPlayingXiSetting ||
      user.fixedXISetByAdmin
    ) {
      return user.fixedXI !== false;
    }
  }
  return defaultFixed;
}
