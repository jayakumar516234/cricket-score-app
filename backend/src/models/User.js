import mongoose from 'mongoose';

// Two roles only:
//  - superadmin: the app owner (sees every user, team and match; can correct completed matches)
//  - user:       anyone who signs up; manages only their own team(s) and matches
//  - viewer:     a read-only login for ONE team (created by that team's owner), can only look
const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    username: { type: String, lowercase: true, trim: true, unique: true, sparse: true },
    phone: { type: String, trim: true, unique: true, sparse: true }, // 10 digits, normalised
    email: { type: String, lowercase: true, trim: true, unique: true, sparse: true }, // used by the Super Admin
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['superadmin', 'admin', 'teamadmin', 'user', 'viewer', 'scorer'], default: 'user' },
    active: { type: Boolean, default: true },
    fixedXI: { type: Boolean, default: null }, // null = follow app default; true = Fixed 11; false = Any Players
    fixedXICustom: { type: Boolean, default: false },
    fixedXISetByAdmin: { type: Boolean, default: false },
    tournamentFormats: { type: [String], default: null }, // null = follow Super Admin global setting; non-empty array = custom formats for this team/user
    defaultTeamProvisioned: { type: Boolean, default: false },
    sessionToken: { type: String, default: '' }, // random token set on login; used to enforce single-session for non-viewer users
    viewTeam: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', index: true, sparse: true }, // viewers only: the one team they can see
    tournamentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tournament', index: true, sparse: true }, // tournament scorers
    subscription: {
      status: { type: String, enum: ['free', 'active', 'expired', 'cancelled'], default: 'free' },
      planKey: { type: String, trim: true, maxlength: 60, default: 'free' },
      planName: { type: String, default: 'Free Plan' },
      amount: { type: Number, default: 0 },
      currency: { type: String, default: 'INR' },
      adFree: { type: Boolean, default: false },
      allowTournaments: { type: Boolean, default: false },
      startedAt: { type: Date, default: null },
      expiresAt: { type: Date, default: null },
      lastSubscriptionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subscription', default: null },
      lastPaymentRef: { type: String, default: '' },
      source: { type: String, enum: ['test', 'razorpay', 'coins', 'admin', 'manual', 'free'], default: 'free' },
    },
    matchCredits: { type: Number, default: 0, min: 0 }, // Purchased/welcome match credits (₹5/match or packs); never expire monthly
    tournamentCredits: { type: Number, default: 0, min: 0 }, // Purchased tournament credits (₹50/1 or ₹500/12); never expire monthly
    rewardCoins: { type: Number, default: 0, min: 0 }, // Cashback reward coins (1 Coin = ₹1; default 5% -> ₹0.25 on ₹5)
    welcomeBonusClaimed: { type: Boolean, default: false }, // One-time first-login 5 free matches claim (not valid for tournaments)
    welcomeBonusClaimedAt: { type: Date, default: null },
    helpGuideEnabled: { type: Boolean, default: null }, // true = show 1-time Dashboard highlight guide, then auto-false
    resetTokenHash: { type: String, default: '', select: false },
    resetTokenExpiresAt: { type: Date, default: null, select: false },
    lastActiveAt: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const User = mongoose.model('User', userSchema);
