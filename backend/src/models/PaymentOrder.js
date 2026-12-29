import mongoose from 'mongoose';

/**
 * Tracks Razorpay orders created server-side for tamper-proof pricing and webhook idempotency.
 */
const paymentOrderSchema = new mongoose.Schema(
  {
    orderId: { type: String, required: true, unique: true, index: true },
    paymentId: { type: String, default: '', index: true },
    receipt: { type: String, required: true, trim: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    team: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', default: null },
    purchaseKind: { type: String, enum: ['plan', 'credits', 'tournament_credits'], required: true },
    itemKey: { type: String, required: true, trim: true, maxlength: 60 },
    itemName: { type: String, required: true, trim: true, maxlength: 100 },
    originalAmount: { type: Number, default: 0, min: 0 },
    coinsUsed: { type: Number, default: 0, min: 0 },
    amount: { type: Number, required: true, min: 1 },
    amountPaise: { type: Number, required: true, min: 100 },
    currency: { type: String, default: 'INR', maxlength: 10 },
    creditsCount: { type: Number, default: 0, min: 0 },
    periodDays: { type: Number, default: 30, min: 0 },
    status: { type: String, enum: ['created', 'paid', 'failed'], default: 'created', index: true },
    subscriptionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subscription', default: null },
    paidVia: { type: String, enum: ['checkout', 'webhook', ''], default: '' },
    paidAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const PaymentOrder = mongoose.model('PaymentOrder', paymentOrderSchema);
