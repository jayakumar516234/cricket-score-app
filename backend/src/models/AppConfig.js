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
    enabled: true,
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
    enabled: true,
    adFree: true,
    allowTournaments: true,
    unlimitedMatches: true,
    monthlyMatchLimit: 0,
    unlimitedTournaments: true,
    monthlyTournamentLimit: 0,
    description: '100% Ad-Free · Unlimited matches & tournaments · All modules',
  },
];

export function normalizeSubscriptionPlans(rawPlans) {
  const byKey = new Map(
    (Array.isArray(rawPlans) ? rawPlans : [])
      .filter((p) => p && typeof p.key === 'string')
      .map((p) => [p.key, p])
  );
  return DEFAULT_SUBSCRIPTION_PLANS.map((def) => {
    const incoming = byKey.get(def.key) || {};
    const parsedPrice = Number(incoming.price);
    const parsedDays = Number(incoming.periodDays);
    const parsedMatchLimit = Number(incoming.monthlyMatchLimit);
    const parsedTrnLimit = Number(incoming.monthlyTournamentLimit);
    const unlimitedMatches = typeof incoming.unlimitedMatches === 'boolean' ? incoming.unlimitedMatches : def.unlimitedMatches;
    const unlimitedTournaments = typeof incoming.unlimitedTournaments === 'boolean' ? incoming.unlimitedTournaments : def.unlimitedTournaments;
    return {
      key: def.key,
      name: typeof incoming.name === 'string' && incoming.name.trim() ? incoming.name.trim().slice(0, 80) : def.name,
      price: Number.isFinite(parsedPrice) && parsedPrice >= 0 ? Math.min(100000, Math.round(parsedPrice)) : def.price,
      periodDays: Number.isFinite(parsedDays) && parsedDays >= 1 ? Math.min(3650, Math.round(parsedDays)) : def.periodDays,
      enabled: typeof incoming.enabled === 'boolean' ? incoming.enabled : def.enabled,
      adFree: def.key === 'free' ? (typeof incoming.adFree === 'boolean' ? incoming.adFree : false) : (typeof incoming.adFree === 'boolean' ? incoming.adFree : def.adFree),
      allowTournaments: typeof incoming.allowTournaments === 'boolean' ? incoming.allowTournaments : def.allowTournaments,
      unlimitedMatches,
      monthlyMatchLimit: unlimitedMatches
        ? 0
        : (Number.isFinite(parsedMatchLimit) && parsedMatchLimit >= 0 ? Math.min(1000, Math.round(parsedMatchLimit)) : def.monthlyMatchLimit),
      unlimitedTournaments,
      monthlyTournamentLimit: unlimitedTournaments
        ? 0
        : (Number.isFinite(parsedTrnLimit) && parsedTrnLimit >= 0 ? Math.min(100, Math.round(parsedTrnLimit)) : def.monthlyTournamentLimit),
      description: typeof incoming.description === 'string' && incoming.description.trim()
        ? incoming.description.trim().slice(0, 200)
        : def.description,
    };
  });
}

// Default global feature flags controlled by Super Admin
export const DEFAULT_FEATURE_FLAGS = {
  liveMatchEnabled: true,       // Master switch for live score broadcasting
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

export async function getFeatureFlags() {
  const doc = await AppConfig.findOne({ configKey: 'feature_flags' }).lean();
  const merged = { ...DEFAULT_FEATURE_FLAGS, ...(doc?.value || {}) };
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
