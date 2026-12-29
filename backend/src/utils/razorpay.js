import crypto from 'crypto';
import { config } from '../config.js';

/**
 * Returns true when both Razorpay Key ID and Key Secret are configured.
 */
export function isRazorpayReady() {
  return Boolean(config.razorpayKeyId && config.razorpayKeySecret);
}

/**
 * Returns 'live', 'test', or 'unconfigured' based on configured Key ID prefix.
 */
export function getRazorpayKeyMode() {
  if (!isRazorpayReady()) return 'unconfigured';
  return config.razorpayKeyId.startsWith('rzp_live_') ? 'live' : 'test';
}

/**
 * Resolves effective checkout mode:
 * - 'admin_only': Super Admin assigns plans/credits manually
 * - 'mock': explicit 1-click no-payment simulation
 * - 'razorpay': whenever explicitly selected OR Razorpay keys are configured in .env (upgrading legacy 'test' default)
 * - 'test': fallback 1-click mode only when Razorpay keys are not configured
 */
export function resolveSubscriptionMode(features = {}) {
  const configuredMode = features?.subscriptionMode || 'test';
  if (configuredMode === 'admin_only') return 'admin_only';
  if (configuredMode === 'mock') return 'mock';
  if (isRazorpayReady() || configuredMode === 'razorpay') return 'razorpay';
  return 'test';
}

function safeHexCompare(expectedHex, providedHex) {
  if (typeof expectedHex !== 'string' || typeof providedHex !== 'string') return false;
  const normalizedProvided = providedHex.trim().toLowerCase();
  if (!/^[0-9a-f]+$/.test(normalizedProvided) || normalizedProvided.length !== expectedHex.length) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(expectedHex, 'hex'), Buffer.from(normalizedProvided, 'hex'));
}

/**
 * Verifies Razorpay Checkout signature: HMAC-SHA256(orderId + "|" + paymentId, keySecret).
 */
export function verifyCheckoutSignature({ orderId, paymentId, signature, keySecret = config.razorpayKeySecret }) {
  if (!orderId || !paymentId || !signature || !keySecret) return false;
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return safeHexCompare(expected, signature);
}

/**
 * Verifies Razorpay Webhook signature: HMAC-SHA256(rawBody, webhookSecret).
 */
export function verifyWebhookSignature({ rawBody, signature, webhookSecret = config.razorpayWebhookSecret }) {
  if (!rawBody || !signature || !webhookSecret) return false;
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');
  return safeHexCompare(expected, signature);
}

/**
 * Calls Razorpay Orders REST API v1 to create an order cleanly using native fetch.
 */
export async function createRazorpayOrder({ amountPaise, currency = 'INR', receipt, notes = {} }) {
  if (!isRazorpayReady()) {
    throw new Error('Razorpay API keys are not configured on the server');
  }
  const authHeader = Buffer.from(`${config.razorpayKeyId}:${config.razorpayKeySecret}`).toString('base64');
  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authHeader}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: Math.round(Number(amountPaise)),
      currency,
      receipt: String(receipt || '').slice(0, 40),
      notes,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.id) {
    const desc = data?.error?.description || data?.error?.reason || `Razorpay order creation failed (HTTP ${res.status})`;
    const err = new Error(desc);
    err.status = res.status >= 400 && res.status < 500 ? 400 : 502;
    throw err;
  }
  return data;
}
