process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';

import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { config } from '../src/config.js';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { Subscription } from '../src/models/Subscription.js';
import { PaymentOrder } from '../src/models/PaymentOrder.js';
import {
  isRazorpayReady,
  getRazorpayKeyMode,
  verifyCheckoutSignature,
  verifyWebhookSignature,
} from '../src/utils/razorpay.js';

const app = createApp();
const api = () => request(app);
const auth = (t) => ({ Authorization: `Bearer ${t}` });

let tokSuper;
let tokUser;
let userId;
let origFetch;
let origKeyId;
let origKeySecret;
let origWebhookSecret;
let orderSeq = 1;

before(async () => {
  origFetch = globalThis.fetch;
  origKeyId = config.razorpayKeyId;
  origKeySecret = config.razorpayKeySecret;
  origWebhookSecret = config.razorpayWebhookSecret;

  config.razorpayKeyId = 'rzp_test_unit123456';
  config.razorpayKeySecret = 'unit_secret_987654321';
  config.razorpayWebhookSecret = 'unit_webhook_secret_123';

  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith('https://api.razorpay.com/v1/orders')) {
      const parsed = JSON.parse(init?.body || '{}');
      return new Response(
        JSON.stringify({
          id: `order_unit_${orderSeq++}`,
          entity: 'order',
          amount: parsed.amount,
          currency: parsed.currency || 'INR',
          receipt: parsed.receipt,
          status: 'created',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return origFetch(url, init);
  };

  await mongoose.connect(config.mongoUriTest, { serverSelectionTimeoutMS: 2000 });
  await mongoose.connection.dropDatabase();
  await User.syncIndexes();
  await PaymentOrder.syncIndexes();

  await User.create({
    name: 'Super Admin',
    email: 'superadmin@gmail.com',
    passwordHash: await bcrypt.hash('1', 4),
    role: 'superadmin',
  });
  const superRes = await api().post('/api/auth/login').send({ identifier: 'superadmin@gmail.com', password: '1' });
  tokSuper = superRes.body.token;

  const regRes = await api().post('/api/auth/register').send({
    name: 'Test Team Owner',
    username: 'rzp_tester',
    phone: '9876501234',
    password: 'secret1',
  });
  tokUser = regRes.body.token;
  userId = regRes.body.user.id;
});

after(async () => {
  globalThis.fetch = origFetch;
  config.razorpayKeyId = origKeyId;
  config.razorpayKeySecret = origKeySecret;
  config.razorpayWebhookSecret = origWebhookSecret;
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test('razorpay crypto helpers validate signatures strictly and detect key mode', () => {
  assert.equal(isRazorpayReady(), true);
  assert.equal(getRazorpayKeyMode(), 'test');

  const sig = crypto
    .createHmac('sha256', config.razorpayKeySecret)
    .update('order_abc|pay_xyz')
    .digest('hex');

  assert.equal(
    verifyCheckoutSignature({ orderId: 'order_abc', paymentId: 'pay_xyz', signature: sig }),
    true
  );
  assert.equal(
    verifyCheckoutSignature({ orderId: 'order_abc', paymentId: 'pay_tampered', signature: sig }),
    false
  );
  assert.equal(
    verifyCheckoutSignature({ orderId: 'order_abc', paymentId: 'pay_xyz', signature: 'not-hex' }),
    false
  );

  const payload = Buffer.from(JSON.stringify({ event: 'payment.captured' }));
  const whSig = crypto.createHmac('sha256', config.razorpayWebhookSecret).update(payload).digest('hex');
  assert.equal(verifyWebhookSignature({ rawBody: payload, signature: whSig }), true);
  assert.equal(verifyWebhookSignature({ rawBody: payload, signature: '0'.repeat(64) }), false);
});

test('razorpay full flow: mode guard, create-order pricing, verify signature, and webhook idempotency', async () => {
  // Enable subscription system in Razorpay mode
  const cfgRes = await api()
    .put('/api/config/features')
    .set(auth(tokSuper))
    .send({ subscriptionEnabled: true, subscriptionMode: 'razorpay' });
  assert.equal(cfgRes.status, 200);
  assert.equal(cfgRes.body.features.subscriptionMode, 'razorpay');
  assert.equal(cfgRes.body.features.razorpayConfigured, true);

  // Paid direct test endpoints must reject when mode is razorpay
  const blockedPlan = await api()
    .post('/api/subscriptions/subscribe')
    .set(auth(tokUser))
    .send({ planKey: 'tournament_pro' });
  assert.equal(blockedPlan.status, 400);

  const blockedPack = await api()
    .post('/api/subscriptions/buy-credits')
    .set(auth(tokUser))
    .send({ packKey: 'pack_22' });
  assert.equal(blockedPack.status, 400);

  // Create order for ₹100 / 22 matches pack
  const orderRes = await api()
    .post('/api/subscriptions/razorpay/create-order')
    .set(auth(tokUser))
    .send({ purchaseKind: 'credits', itemKey: 'pack_22' });
  assert.equal(orderRes.status, 201);
  assert.equal(orderRes.body.amount, 100);
  assert.equal(orderRes.body.amountPaise, 10000);
  assert.equal(orderRes.body.keyId, 'rzp_test_unit123456');
  const orderId1 = orderRes.body.orderId;
  const paymentId1 = 'pay_unit_11111';

  // Tampered signature must fail with 400
  const badVerify = await api()
    .post('/api/subscriptions/razorpay/verify')
    .set(auth(tokUser))
    .send({
      razorpay_order_id: orderId1,
      razorpay_payment_id: paymentId1,
      razorpay_signature: 'a'.repeat(64),
    });
  assert.equal(badVerify.status, 400);

  // Valid signature credits 22 match credits
  const validSig1 = crypto
    .createHmac('sha256', config.razorpayKeySecret)
    .update(`${orderId1}|${paymentId1}`)
    .digest('hex');
  const okVerify = await api()
    .post('/api/subscriptions/razorpay/verify')
    .set(auth(tokUser))
    .send({
      razorpay_order_id: orderId1,
      razorpay_payment_id: paymentId1,
      razorpay_signature: validSig1,
    });
  assert.equal(okVerify.status, 201);
  assert.equal(okVerify.body.user.matchCredits, 22);
  assert.equal(okVerify.body.subscription.source, 'razorpay');

  // Calling verify again (idempotency) must NOT double-credit
  const dupVerify = await api()
    .post('/api/subscriptions/razorpay/verify')
    .set(auth(tokUser))
    .send({
      razorpay_order_id: orderId1,
      razorpay_payment_id: paymentId1,
      razorpay_signature: validSig1,
    });
  assert.equal(dupVerify.status, 200);
  assert.equal(dupVerify.body.alreadyProcessed, true);
  assert.equal(dupVerify.body.user.matchCredits, 22);

  // Create order for ₹59 Monthly Unlimited plan and fulfill exclusively via webhook
  const planOrderRes = await api()
    .post('/api/subscriptions/razorpay/create-order')
    .set(auth(tokUser))
    .send({ purchaseKind: 'plan', itemKey: 'tournament_pro' });
  assert.equal(planOrderRes.status, 201);
  assert.equal(planOrderRes.body.amountPaise, 5900);
  const orderId2 = planOrderRes.body.orderId;
  const paymentId2 = 'pay_unit_22222';

  const webhookBody = {
    event: 'payment.captured',
    payload: {
      payment: {
        entity: {
          id: paymentId2,
          order_id: orderId2,
          status: 'captured',
        },
      },
    },
  };
  const rawJson = JSON.stringify(webhookBody);

  // Bad webhook signature rejected
  const badWh = await api()
    .post('/api/subscriptions/razorpay/webhook')
    .set('Content-Type', 'application/json')
    .set('x-razorpay-signature', 'b'.repeat(64))
    .send(rawJson);
  assert.equal(badWh.status, 400);

  // Valid webhook activates Monthly Unlimited plan
  const validWhSig = crypto
    .createHmac('sha256', config.razorpayWebhookSecret)
    .update(rawJson)
    .digest('hex');
  const okWh = await api()
    .post('/api/subscriptions/razorpay/webhook')
    .set('Content-Type', 'application/json')
    .set('x-razorpay-signature', validWhSig)
    .send(rawJson);
  assert.equal(okWh.status, 200);

  const refreshedUser = await User.findById(userId).lean();
  assert.equal(refreshedUser.subscription.status, 'active');
  assert.equal(refreshedUser.subscription.planKey, 'tournament_pro');
  assert.equal(refreshedUser.subscription.source, 'razorpay');

  const subDocs = await Subscription.find({ user: userId }).lean();
  assert.equal(subDocs.length, 2);
});
