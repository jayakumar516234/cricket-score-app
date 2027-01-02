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
    monthlyMatchLimit: 5,
    unlimitedTournaments: false,
    monthlyTournamentLimit: 1,
    description: '5 free matches/month (resets 1st) · 1 free tournament/year',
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
    monthlyMatchLimit: 5,
    unlimitedTournaments: false,
    monthlyTournamentLimit: 1,
    description: '100% Ad-Free · 5 free matches/month · 1 free tournament/year',
  },
  {
    key: 'tournament_pro',
    name: 'Monthly Unlimited',
    price: 49,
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

export const DEFAULT_MATCH_CREDIT_PACKS = [
  {
    key: 'pack_1',
    name: 'Single Match Pass',
    matches: 1,
    price: 5,
    originalPrice: 0,
    enabled: true,
    isCustom: false,
    badge: '₹5 / Match',
    description: 'Play 1 extra match anytime after your monthly free quota',
  },
  {
    key: 'pack_10',
    name: '10 Matches Pack',
    matches: 10,
    price: 45,
    originalPrice: 50,
    enabled: true,
    isCustom: false,
    badge: '10% OFF',
    description: '10 matches for ₹45 (MRP ₹50) · Credits never expire',
  },
  {
    key: 'pack_22',
    name: '22 Matches Value Pack',
    matches: 22,
    price: 100,
    originalPrice: 110,
    enabled: true,
    isCustom: false,
    badge: 'Best Value · +2 Free',
    description: '22 matches for ₹100 (₹4.55/match) · Credits never expire',
  },
];

export const DEFAULT_TOURNAMENT_CREDIT_PACKS = [
  {
    key: 'trn_1',
    name: 'Single Tournament',
    tournaments: 1,
    price: 50,
    originalPrice: 0,
    enabled: true,
    isCustom: false,
    badge: '1 Tournament',
    description: 'Organize 1 full tournament (Knockout / League / Open)',
  },
  {
    key: 'trn_12',
    name: '12 Tournaments Pack',
    tournaments: 12,
    price: 500,
    originalPrice: 600,
    enabled: true,
    isCustom: false,
    badge: '17% OFF · 2 Free',
    description: '12 tournaments for ₹500 (MRP ₹600) · Credits never expire',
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
      : (Number.isFinite(parsedMatchLimit) && parsedMatchLimit >= 0 ? Math.min(1000, Math.round(parsedMatchLimit)) : (def.monthlyMatchLimit ?? 5)),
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

const CORE_PACK_KEYS = new Set(DEFAULT_MATCH_CREDIT_PACKS.map((p) => p.key));

function normalizePackEntry(incoming = {}, def = {}, fallbackKey = 'pack_custom', isCustom = false) {
  const parsedMatches = Number(incoming.matches);
  const parsedPrice = Number(incoming.price);
  const parsedOriginal = Number(incoming.originalPrice);
  const key = def.key || fallbackKey;
  return {
    key,
    name: typeof incoming.name === 'string' && incoming.name.trim() ? incoming.name.trim().slice(0, 80) : (def.name || 'Match Pack'),
    matches: Number.isFinite(parsedMatches) && parsedMatches >= 1 ? Math.min(1000, Math.round(parsedMatches)) : (def.matches ?? 1),
    price: Number.isFinite(parsedPrice) && parsedPrice >= 0 ? Math.min(100000, Math.round(parsedPrice)) : (def.price ?? 5),
    originalPrice: Number.isFinite(parsedOriginal) && parsedOriginal >= 0 ? Math.min(100000, Math.round(parsedOriginal)) : (def.originalPrice ?? 0),
    enabled: typeof incoming.enabled === 'boolean' ? incoming.enabled : Boolean(def.enabled),
    isCustom: Boolean(isCustom),
    badge: typeof incoming.badge === 'string' ? incoming.badge.trim().slice(0, 40) : (def.badge || ''),
    description: typeof incoming.description === 'string' && incoming.description.trim()
      ? incoming.description.trim().slice(0, 200)
      : (def.description || ''),
  };
}

const CORE_TRN_PACK_KEYS = new Set(DEFAULT_TOURNAMENT_CREDIT_PACKS.map((p) => p.key));

function normalizeTournamentPackEntry(incoming = {}, def = {}, fallbackKey = 'trn_custom', isCustom = false) {
  const parsedCount = Number(incoming.tournaments);
  const parsedPrice = Number(incoming.price);
  const parsedOriginal = Number(incoming.originalPrice);
  const key = def.key || fallbackKey;
  return {
    key,
    name: typeof incoming.name === 'string' && incoming.name.trim() ? incoming.name.trim().slice(0, 80) : (def.name || 'Tournament Pack'),
    tournaments: Number.isFinite(parsedCount) && parsedCount >= 1 ? Math.min(500, Math.round(parsedCount)) : (def.tournaments ?? 1),
    price: Number.isFinite(parsedPrice) && parsedPrice >= 0 ? Math.min(100000, Math.round(parsedPrice)) : (def.price ?? 50),
    originalPrice: Number.isFinite(parsedOriginal) && parsedOriginal >= 0 ? Math.min(100000, Math.round(parsedOriginal)) : (def.originalPrice ?? 0),
    enabled: typeof incoming.enabled === 'boolean' ? incoming.enabled : Boolean(def.enabled),
    isCustom: Boolean(isCustom),
    badge: typeof incoming.badge === 'string' ? incoming.badge.trim().slice(0, 40) : (def.badge || ''),
    description: typeof incoming.description === 'string' && incoming.description.trim()
      ? incoming.description.trim().slice(0, 200)
      : (def.description || ''),
  };
}

export function normalizeTournamentCreditPacks(rawPacks) {
  const incomingList = Array.isArray(rawPacks) ? rawPacks : [];
  const byKey = new Map(
    incomingList
      .filter((p) => p && typeof p.key === 'string')
      .map((p) => [p.key, p])
  );

  const normalizedCore = DEFAULT_TOURNAMENT_CREDIT_PACKS.map((def) =>
    normalizeTournamentPackEntry(byKey.get(def.key) || {}, def, def.key, false)
  );

  const seenKeys = new Set(CORE_TRN_PACK_KEYS);
  const normalizedCustom = [];
  for (let i = 0; i < incomingList.length && normalizedCore.length + normalizedCustom.length < 10; i++) {
    const item = incomingList[i];
    if (!item || typeof item !== 'object') continue;
    const rawKey = typeof item.key === 'string' ? item.key.trim() : '';
    if (CORE_TRN_PACK_KEYS.has(rawKey)) continue;

    let safeKey = rawKey
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
    if (!safeKey || seenKeys.has(safeKey)) {
      safeKey = `trn_custom_${i + 1}`;
      let suffix = 1;
      while (seenKeys.has(safeKey)) {
        safeKey = `trn_custom_${i + 1}_${suffix++}`;
      }
    }
    seenKeys.add(safeKey);
    normalizedCustom.push(
      normalizeTournamentPackEntry(
        item,
        {
          name: 'Custom Tournament Pack',
          tournaments: 5,
          price: 200,
          originalPrice: 250,
          enabled: true,
          badge: 'Offer',
          description: 'Tournament credit bundle',
        },
        safeKey,
        true
      )
    );
  }

  return [...normalizedCore, ...normalizedCustom];
}

export function normalizeMatchCreditPacks(rawPacks) {
  const incomingList = Array.isArray(rawPacks) ? rawPacks : [];
  const byKey = new Map(
    incomingList
      .filter((p) => p && typeof p.key === 'string')
      .map((p) => [p.key, p])
  );

  const normalizedCore = DEFAULT_MATCH_CREDIT_PACKS.map((def) =>
    normalizePackEntry(byKey.get(def.key) || {}, def, def.key, false)
  );

  const seenKeys = new Set(CORE_PACK_KEYS);
  const normalizedCustom = [];
  for (let i = 0; i < incomingList.length && normalizedCore.length + normalizedCustom.length < 10; i++) {
    const item = incomingList[i];
    if (!item || typeof item !== 'object') continue;
    const rawKey = typeof item.key === 'string' ? item.key.trim() : '';
    if (CORE_PACK_KEYS.has(rawKey)) continue;

    let safeKey = rawKey
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
    if (!safeKey || seenKeys.has(safeKey)) {
      safeKey = `pack_custom_${i + 1}`;
      let suffix = 1;
      while (seenKeys.has(safeKey)) {
        safeKey = `pack_custom_${i + 1}_${suffix++}`;
      }
    }
    seenKeys.add(safeKey);
    normalizedCustom.push(
      normalizePackEntry(
        item,
        {
          name: 'Custom Match Pack',
          matches: 10,
          price: 45,
          enabled: true,
          badge: '',
          description: 'Match credit bundle',
        },
        safeKey,
        true
      )
    );
  }

  return [...normalizedCore, ...normalizedCustom];
}

export const TOURNAMENT_FORMAT_KEYS = ['knockout', 'league', 'flexible'];

export const DEFAULT_TOURNAMENT_FORMATS = {
  knockout: true,
  league: true,
  flexible: true,
};

// Default global feature flags controlled by Super Admin
export const DEFAULT_FEATURE_FLAGS = {
  liveMatchEnabled: true,       // Master switch for live ball-by-ball score updates
  liveBallSyncInterval: 1,      // Sync DB every N balls (1..6, default 1) when live sync is active
  liveChatEnabled: true,        // Master switch for live match fan chat & reactions
  tournamentsEnabled: true,     // Master switch for Tournaments module
  allowPublicTournaments: false, // Master switch: when false (default), hide open/public tournaments from general list (Invited Only)
  tournamentFormats: { ...DEFAULT_TOURNAMENT_FORMATS }, // Super Admin controls which tournament formats are enabled globally
  allowUserDeleteTeams: false,  // Super Admin permission: allow team owners to delete teams
  allowUserDeleteMatches: false, // Super Admin permission: allow match managers to delete matches
  allowUserDeleteTournaments: false, // Super Admin permission: allow organizers to delete tournaments
  allowAllUsersOnline: true,    // When offline mode is disabled, allow all users to score online
  offlineModeEnabled: false,    // Master switch: when false, offline mode is completely hidden from users
  languageSelectionEnabled: true,  // Master switch: when true (default), users can choose English or Tamil; default on every login is English
  openSquadEnabled: true,       // Legacy flag kept for backwards compatibility
  allowUserPlayingXiSetting: true, // Master switch: when true, regular users see & change Playing XI Mode in Settings
  helpGuideEnabled: true,       // Master switch: when true, new users & Settings toggle get the Dashboard highlight guide
  homePageTemplate: 'template2', // 'template1' (Classic Super-Admin Style) | 'template2' (Modern Compact 2x2 Hub)
  defaultPlayingXiMode: 'fixed', // 'fixed' = Fixed 11 Players (choose 11) | 'any' = Any Players (Open Squad)
  subscriptionEnabled: false,   // Master switch: when false, ALL features are free for everyone
  subscriptionFreeTournamentLimit: 1, // When subscriptionEnabled is true: 0 = paid only, 1 = 1 free trial tournament per user
  subscriptionMode: 'test',     // 'test' (in-app test activation) | 'razorpay' | 'mock' | 'admin_only'
  monthlyFreeMatchesEnabled: true, // Super Admin toggle: whether users get monthly free matches (resets 1st, no carryover)
  monthlyFreeMatchLimit: 5,     // Super Admin configurable monthly free matches per user (default 5, resets 1st, no carryover)
  monthlyPlansEnabled: true,    // Super Admin toggle: show/allow recurring monthly plans (₹29 Ad-Free, ₹49 Monthly Unlimited)
  matchCreditsEnabled: true,    // Super Admin toggle: show/allow Pay-Per-Match credit packs (₹5/match, ₹45/10, ₹100/22)
  tournamentPacksEnabled: true, // Super Admin toggle: show/allow Tournament credit packs (₹50/1, ₹500/12)
  welcomeFreeMatchesEnabled: true, // Super Admin toggle: 1st-time user claimable welcome free matches (not valid for tournaments)
  welcomeFreeMatchesCount: 5,   // Number of welcome bonus matches granted on one-time first claim
  subscriptionOfferBannerEnabled: true, // Super Admin toggle: show promotional offer banner on upgrade modal
  subscriptionOfferBannerText: '🎉 Limited Offer: 10% OFF on 10 Match Pack · 17% OFF on 12 Tournament Pack!',
  rewardCoinsEnabled: true,     // Super Admin toggle: grant cashback reward coins on paid plans/packs
  rewardCoinPercent: 5,         // Default 5% (0.05 coin per ₹1 = 0.25 coins on ₹5; 1 Coin = ₹1)
  perMatchPrice: 5,             // Default ₹5 per match after monthly free quota
  subscriptionMatchPacks: DEFAULT_MATCH_CREDIT_PACKS,
  subscriptionTournamentPacks: DEFAULT_TOURNAMENT_CREDIT_PACKS,
  subscriptionPlans: DEFAULT_SUBSCRIPTION_PLANS,
  subscriptionTitle: 'Monthly Unlimited (All Access)',
  subscriptionPrice: '₹49 / month',
  subscriptionDescription: 'Ad-Free + Unlimited matches & tournaments + All Access',
  adBannerEnabled: false,       // Master switch: when true & adBannerImage set, banner ad shows in app
  adBannerImage: '',            // 1200x200 (6:1) banner data URL or https image URL
  adBannerLink: '',             // Optional sponsor click URL
  adBannerAlt: 'Sponsored Banner',
  supportWhatsApp: '9363639612', // Support / Admin 10-digit WhatsApp number for Forgot Password & Help requests
};

export function normalizeBallSyncInterval(val) {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(6, n);
}

export function normalizeHomePageTemplate(val) {
  return val === 'template1' ? 'template1' : 'template2';
}

export function normalizeTournamentFormatsConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const next = {
    knockout: typeof src.knockout === 'boolean' ? src.knockout : DEFAULT_TOURNAMENT_FORMATS.knockout,
    league: typeof src.league === 'boolean' ? src.league : DEFAULT_TOURNAMENT_FORMATS.league,
    flexible: typeof src.flexible === 'boolean' ? src.flexible : DEFAULT_TOURNAMENT_FORMATS.flexible,
  };
  if (!next.knockout && !next.league && !next.flexible) {
    next.knockout = true;
  }
  return next;
}

export function normalizeUserTournamentFormats(raw) {
  if (!Array.isArray(raw)) return null;
  const filtered = Array.from(new Set(raw.filter((k) => TOURNAMENT_FORMAT_KEYS.includes(k))));
  return filtered.length > 0 ? filtered : null;
}

export function resolveUserTournamentFormats(user, features = {}) {
  const globalMap = normalizeTournamentFormatsConfig(features?.tournamentFormats);
  const globalAllowed = TOURNAMENT_FORMAT_KEYS.filter((k) => globalMap[k]);
  if (!user) {
    return { isCustom: false, raw: null, allowed: globalAllowed };
  }
  if (user.role === 'superadmin' || user.role === 'admin') {
    return { isCustom: false, raw: null, allowed: [...TOURNAMENT_FORMAT_KEYS] };
  }
  const customList = normalizeUserTournamentFormats(user.tournamentFormats);
  if (customList) {
    return { isCustom: true, raw: customList, allowed: customList };
  }
  return { isCustom: false, raw: null, allowed: globalAllowed };
}

export async function getFeatureFlags() {
  const doc = await AppConfig.findOne({ configKey: 'feature_flags' }).lean();
  const merged = { ...DEFAULT_FEATURE_FLAGS, ...(doc?.value || {}) };
  merged.liveBallSyncInterval = normalizeBallSyncInterval(merged.liveBallSyncInterval);
  const parsedPerMatch = Number(doc?.value?.perMatchPrice);
  merged.perMatchPrice = Number.isFinite(parsedPerMatch) && parsedPerMatch >= 0
    ? Math.min(10000, Math.round(parsedPerMatch))
    : DEFAULT_FEATURE_FLAGS.perMatchPrice;
  const parsedWelcomeCount = Number(doc?.value?.welcomeFreeMatchesCount);
  merged.welcomeFreeMatchesCount = Number.isFinite(parsedWelcomeCount) && parsedWelcomeCount >= 0
    ? Math.min(50, Math.round(parsedWelcomeCount))
    : DEFAULT_FEATURE_FLAGS.welcomeFreeMatchesCount;
  merged.monthlyFreeMatchesEnabled = typeof doc?.value?.monthlyFreeMatchesEnabled === 'boolean'
    ? doc.value.monthlyFreeMatchesEnabled
    : DEFAULT_FEATURE_FLAGS.monthlyFreeMatchesEnabled;
  const parsedMonthlyFreeLimit = Number(doc?.value?.monthlyFreeMatchLimit);
  const hasExplicitMonthlyFreeLimit =
    doc?.value?.monthlyFreeMatchLimit !== undefined &&
    Number.isFinite(parsedMonthlyFreeLimit) &&
    parsedMonthlyFreeLimit >= 0;
  merged.monthlyFreeMatchLimit = hasExplicitMonthlyFreeLimit
    ? Math.min(1000, Math.round(parsedMonthlyFreeLimit))
    : DEFAULT_FEATURE_FLAGS.monthlyFreeMatchLimit;
  merged.monthlyPlansEnabled = typeof doc?.value?.monthlyPlansEnabled === 'boolean'
    ? doc.value.monthlyPlansEnabled
    : DEFAULT_FEATURE_FLAGS.monthlyPlansEnabled;
  merged.matchCreditsEnabled = typeof doc?.value?.matchCreditsEnabled === 'boolean'
    ? doc.value.matchCreditsEnabled
    : DEFAULT_FEATURE_FLAGS.matchCreditsEnabled;
  merged.tournamentPacksEnabled = typeof doc?.value?.tournamentPacksEnabled === 'boolean'
    ? doc.value.tournamentPacksEnabled
    : DEFAULT_FEATURE_FLAGS.tournamentPacksEnabled;
  merged.welcomeFreeMatchesEnabled = typeof doc?.value?.welcomeFreeMatchesEnabled === 'boolean'
    ? doc.value.welcomeFreeMatchesEnabled
    : DEFAULT_FEATURE_FLAGS.welcomeFreeMatchesEnabled;
  merged.helpGuideEnabled = typeof doc?.value?.helpGuideEnabled === 'boolean'
    ? doc.value.helpGuideEnabled
    : DEFAULT_FEATURE_FLAGS.helpGuideEnabled;
  merged.homePageTemplate = normalizeHomePageTemplate(doc?.value?.homePageTemplate);
  const rawWa = String(doc?.value?.supportWhatsApp || DEFAULT_FEATURE_FLAGS.supportWhatsApp).replace(/\D/g, '');
  merged.supportWhatsApp = rawWa.length >= 10 ? rawWa.slice(-10) : DEFAULT_FEATURE_FLAGS.supportWhatsApp;
  merged.subscriptionOfferBannerEnabled = typeof doc?.value?.subscriptionOfferBannerEnabled === 'boolean'
    ? doc.value.subscriptionOfferBannerEnabled
    : DEFAULT_FEATURE_FLAGS.subscriptionOfferBannerEnabled;
  merged.rewardCoinsEnabled = typeof doc?.value?.rewardCoinsEnabled === 'boolean'
    ? doc.value.rewardCoinsEnabled
    : DEFAULT_FEATURE_FLAGS.rewardCoinsEnabled;
  const parsedRewardPct = Number(doc?.value?.rewardCoinPercent);
  merged.rewardCoinPercent = Number.isFinite(parsedRewardPct) && parsedRewardPct >= 0
    ? Math.min(50, Math.round(parsedRewardPct * 100) / 100)
    : DEFAULT_FEATURE_FLAGS.rewardCoinPercent;
  merged.subscriptionPlans = normalizeSubscriptionPlans(doc?.value?.subscriptionPlans);
  // Migrate legacy 15-match default on Free/Ad-Free plans down to configurable monthlyFreeMatchLimit (5) unless explicitly saved
  if (!hasExplicitMonthlyFreeLimit) {
    merged.subscriptionPlans = merged.subscriptionPlans.map((p) =>
      !p.unlimitedMatches && (p.key === 'free' || p.key === 'ad_free') && p.monthlyMatchLimit === 15
        ? {
            ...p,
            monthlyMatchLimit: merged.monthlyFreeMatchLimit,
            description:
              p.key === 'free'
                ? `${merged.monthlyFreeMatchLimit} free matches/month (resets 1st) · 1 free tournament/year`
                : `100% Ad-Free · ${merged.monthlyFreeMatchLimit} free matches/month · 1 free tournament/year`,
          }
        : p
    );
  }
  merged.subscriptionMatchPacks = normalizeMatchCreditPacks(doc?.value?.subscriptionMatchPacks);
  merged.subscriptionTournamentPacks = normalizeTournamentCreditPacks(doc?.value?.subscriptionTournamentPacks);
  merged.tournamentFormats = normalizeTournamentFormatsConfig(doc?.value?.tournamentFormats);
  merged.allowPublicTournaments = typeof doc?.value?.allowPublicTournaments === 'boolean'
    ? doc.value.allowPublicTournaments
    : DEFAULT_FEATURE_FLAGS.allowPublicTournaments;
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
