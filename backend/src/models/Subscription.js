import mongoose from 'mongoose';

const subscriptionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    team: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', default: null, index: true },
    teamName: { type: String, trim: true, default: '' },
    teamCode: { type: String, trim: true, default: '' },
    userName: { type: String, trim: true, default: '' },
    username: { type: String, trim: true, default: '' },
    planKey: { type: String, required: true, trim: true, maxlength: 60, index: true },
    planName: { type: String, required: true, trim: true, maxlength: 80 },
    purchaseType: { type: String, enum: ['plan', 'credits', 'tournament_credits', 'welcome'], default: 'plan', index: true },
    creditsAdded: { type: Number, default: 0, min: 0 },
    originalAmount: { type: Number, default: null, min: 0 },
    amount: { type: Number, required: true, min: 0 },
    coinsEarned: { type: Number, default: 0, min: 0 },
    coinsUsed: { type: Number, default: 0, min: 0 },
    currency: { type: String, default: 'INR', maxlength: 10 },
    status: { type: String, enum: ['active', 'expired', 'cancelled'], default: 'active', index: true },
    source: { type: String, enum: ['test', 'razorpay', 'coins', 'admin', 'manual'], default: 'test' },
    paymentRef: { type: String, required: true, trim: true },
    razorpayOrderId: { type: String, trim: true, default: '', index: true },
    razorpayPaymentId: { type: String, trim: true, default: '', index: true },
    periodDays: { type: Number, default: 30, min: 0 },
    subscribedAt: { type: Date, default: Date.now, index: true },
    expiresAt: { type: Date, default: null },
    notes: { type: String, trim: true, maxlength: 300, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

export const Subscription = mongoose.model('Subscription', subscriptionSchema);
