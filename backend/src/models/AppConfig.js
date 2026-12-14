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
  subscriptionEnabled: false,   // Master switch: when true, Subscription plan section is shown to users
  subscriptionTitle: 'Pro & Tournament Plan',
  subscriptionPrice: '₹99 / month',
  subscriptionDescription: 'Ad-free experience & unlimited tournaments',
  adBannerEnabled: false,       // Master switch: when true & adBannerImage set, banner ad shows in app
  adBannerImage: '',            // 1200x200 (6:1) banner data URL or https image URL
  adBannerLink: '',             // Optional sponsor click URL
  adBannerAlt: 'Sponsored Banner',
};

export async function getFeatureFlags() {
  const doc = await AppConfig.findOne({ configKey: 'feature_flags' }).lean();
  return { ...DEFAULT_FEATURE_FLAGS, ...(doc?.value || {}) };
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
