import test from 'node:test';
import assert from 'node:assert/strict';
import { canManageMatch, buildMatchListScope } from '../src/utils/permissions.js';
import { resolveUserSubscription, evaluateMatchQuota, evaluateTournamentQuota, computePlanExpiry, addCalendarYears, computeRewardCoinsEarned, roundCoins } from '../src/middleware/auth.js';
import { config as appConfig } from '../src/config.js';
import { isRazorpayReady, getRazorpayKeyMode, resolveSubscriptionMode, verifyCheckoutSignature, verifyWebhookSignature } from '../src/utils/razorpay.js';
import { DEFAULT_FEATURE_FLAGS, DEFAULT_SUBSCRIPTION_PLANS, DEFAULT_MATCH_CREDIT_PACKS, DEFAULT_TOURNAMENT_CREDIT_PACKS, normalizeBallSyncInterval, normalizeSubscriptionPlans, normalizeMatchCreditPacks, normalizeTournamentCreditPacks } from '../src/models/AppConfig.js';

const u1 = { _id: 'user1', role: 'user' };
const u2 = { _id: 'user2', role: 'user' };
const u3 = { _id: 'user3', role: 'user' };
const org = { _id: 'org1', role: 'user' };
const viewer = { _id: 'view1', role: 'viewer', viewTeam: 'team1' };
const admin = { _id: 'adm1', role: 'admin' };
const superAdmin = { _id: 'sup1', role: 'superadmin' };
const scorerT1 = { _id: 'scr1', role: 'scorer', tournamentId: 'trn1' };
const scorerT2 = { _id: 'scr2', role: 'scorer', tournamentId: 'trn2' };

const team1 = { _id: 'team1', createdBy: 'user1' };
const team2 = { _id: 'team2', createdBy: 'user2' };

test('normal match: Team 1, Team 2, creator and admins can manage; other users and viewers cannot', () => {
  const match = { _id: 'm1', homeTeam: 'team1', awayTeam: 'team2', createdBy: 'user1' };

  assert.equal(canManageMatch(u1, match, team1, team2), true);
  assert.equal(canManageMatch(u2, match, team1, team2), true);
  assert.equal(canManageMatch(u3, match, team1, team2), false);
  assert.equal(canManageMatch(org, match, team1, team2), false);
  assert.equal(canManageMatch(viewer, match, team1, team2), false);
  assert.equal(canManageMatch(scorerT1, match, team1, team2), false);
  assert.equal(canManageMatch(null, match, team1, team2), false);
  assert.equal(canManageMatch(admin, match, team1, team2), true);
  assert.equal(canManageMatch(superAdmin, match, team1, team2), true);
});

test('tournament match: Team 1 and Team 2 cannot manage; only tournament organizer, tournament scorer and admins can', () => {
  const match = { _id: 'm2', tournament: 'trn1', homeTeam: 'team1', awayTeam: 'team2', createdBy: 'org1' };
  const tournament = { _id: 'trn1', organizer: 'org1' };

  assert.equal(canManageMatch(u1, match, team1, team2, tournament), false);
  assert.equal(canManageMatch(u2, match, team1, team2, tournament), false);
  assert.equal(canManageMatch(u3, match, team1, team2, tournament), false);
  assert.equal(canManageMatch(viewer, match, team1, team2, tournament), false);
  assert.equal(canManageMatch(scorerT2, match, team1, team2, tournament), false);
  assert.equal(canManageMatch(null, match, team1, team2, tournament), false);

  assert.equal(canManageMatch(org, match, team1, team2, tournament), true);
  assert.equal(canManageMatch(scorerT1, match, team1, team2, tournament), true);
  assert.equal(canManageMatch(admin, match, team1, team2, tournament), true);
  assert.equal(canManageMatch(superAdmin, match, team1, team2, tournament), true);
});

test('match list scope: team users see only created/played/organized matches without global status bypass', () => {
  assert.equal(buildMatchListScope(superAdmin), null);
  assert.equal(buildMatchListScope(admin), null);

  const viewerScope = buildMatchListScope(viewer);
  assert.deepEqual(viewerScope, {
    $or: [{ homeTeam: 'team1' }, { awayTeam: 'team1' }],
    status: { $in: ['scheduled', 'live', 'completed', 'abandoned'] },
  });

  const scorerScope = buildMatchListScope(scorerT1);
  assert.deepEqual(scorerScope, { tournament: 'trn1' });

  const userScope = buildMatchListScope(u1, { myTeamIds: ['team1', 'guest1'], myTournamentIds: ['trn9'] });
  assert.deepEqual(userScope, {
    $or: [
      { createdBy: 'user1' },
      { homeTeam: { $in: ['team1', 'guest1'] } },
      { awayTeam: { $in: ['team1', 'guest1'] } },
      { tournament: { $in: ['trn9'] } },
    ],
  });

  // Ensure no catch-all non-pending status clause leaks unrelated teams' matches
  const hasGlobalStatusClause = userScope.$or.some((clause) => Object.prototype.hasOwnProperty.call(clause, 'status'));
  assert.equal(hasGlobalStatusClause, false);
});

test('subscription gating: everything is free when disabled; 3 tiers enforce adFree, monthly limits & tournament rights when enabled', () => {
  const plans = normalizeSubscriptionPlans(DEFAULT_SUBSCRIPTION_PLANS);
  assert.equal(plans.length, 3);
  assert.equal(plans[0].key, 'free');
  assert.equal(plans[0].enabled, true);
  assert.equal(plans[0].isDefault, true);
  assert.equal(plans[0].monthlyMatchLimit, 5);
  assert.equal(plans[0].monthlyTournamentLimit, 1);
  assert.equal(plans[1].price, 29);
  assert.equal(plans[1].enabled, false);
  assert.equal(plans[1].monthlyMatchLimit, 5);
  assert.equal(plans[2].price, 49);
  assert.equal(plans[2].enabled, false);
  assert.equal(plans[2].unlimitedMatches, true);
  assert.equal(plans[2].unlimitedTournaments, true);

  const disabledSub = resolveUserSubscription({ subscription: { status: 'free' } }, { subscriptionEnabled: false, subscriptionPlans: plans });
  assert.equal(disabledSub.systemEnabled, false);
  assert.equal(disabledSub.allowTournaments, true);
  assert.equal(disabledSub.unlimitedMatches, true);
  assert.equal(disabledSub.isProActive, false);

  const future = new Date(Date.now() + 86400000);
  const past = new Date(Date.now() - 86400000);

  const freeUser = resolveUserSubscription(
    { subscription: { status: 'free' } },
    { subscriptionEnabled: true, subscriptionPlans: plans }
  );
  assert.equal(freeUser.adFree, false);
  assert.equal(freeUser.unlimitedMatches, false);
  assert.equal(freeUser.monthlyMatchLimit, 5);
  assert.equal(freeUser.monthlyTournamentLimit, 1);

  const adFreeUser = resolveUserSubscription(
    { subscription: { status: 'active', planKey: 'ad_free', amount: 29, adFree: true, allowTournaments: true, expiresAt: future } },
    { subscriptionEnabled: true, subscriptionPlans: plans }
  );
  assert.equal(adFreeUser.isProActive, true);
  assert.equal(adFreeUser.adFree, true);
  assert.equal(adFreeUser.unlimitedMatches, false);
  assert.equal(adFreeUser.monthlyMatchLimit, 5);

  const proUser = resolveUserSubscription(
    { subscription: { status: 'active', planKey: 'tournament_pro', amount: 59, adFree: true, allowTournaments: true, expiresAt: future } },
    { subscriptionEnabled: true, subscriptionPlans: plans }
  );
  assert.equal(proUser.isProActive, true);
  assert.equal(proUser.adFree, true);
  assert.equal(proUser.unlimitedMatches, true);
  assert.equal(proUser.unlimitedTournaments, true);
  assert.equal(proUser.allowTournaments, true);

  const expiredUser = resolveUserSubscription(
    { subscription: { status: 'active', planKey: 'tournament_pro', amount: 59, adFree: true, allowTournaments: true, expiresAt: past } },
    { subscriptionEnabled: true, subscriptionPlans: plans }
  );
  assert.equal(expiredUser.status, 'expired');
  assert.equal(expiredUser.isProActive, false);
  assert.equal(expiredUser.adFree, false);
  assert.equal(expiredUser.unlimitedMatches, false);
  assert.equal(expiredUser.monthlyMatchLimit, 5);
});

test('match credit packs & quota evaluation: 5 monthly free first, then ₹5/match, ₹45/10 or ₹100/22 match credits', () => {
  const packs = normalizeMatchCreditPacks(DEFAULT_MATCH_CREDIT_PACKS);
  assert.equal(packs.length, 3);
  assert.equal(packs[0].key, 'pack_1');
  assert.equal(packs[0].matches, 1);
  assert.equal(packs[0].price, 5);
  assert.equal(packs[1].key, 'pack_10');
  assert.equal(packs[1].matches, 10);
  assert.equal(packs[1].price, 45);
  assert.equal(packs[1].originalPrice, 50);
  assert.equal(packs[2].key, 'pack_22');
  assert.equal(packs[2].matches, 22);
  assert.equal(packs[2].price, 100);

  const plans = normalizeSubscriptionPlans(DEFAULT_SUBSCRIPTION_PLANS);
  const features = { subscriptionEnabled: true, subscriptionPlans: plans, perMatchPrice: 5 };

  // User with 22 credits still uses monthly free matches (0..4) before touching credits
  const subWithCredits = resolveUserSubscription({ subscription: { status: 'free' }, matchCredits: 22 }, features);
  assert.equal(subWithCredits.matchCredits, 22);
  assert.equal(subWithCredits.welcomeBonusAvailable, true);
  const qFree = evaluateMatchQuota(subWithCredits, 3);
  assert.equal(qFree.allowed, true);
  assert.equal(qFree.reason, 'monthly_free');
  assert.equal(qFree.consumesCredit, false);
  assert.equal(qFree.freeRemaining, 2);

  // After all 5 monthly free matches are used, consumes purchased credit
  const qCredit = evaluateMatchQuota(subWithCredits, 5);
  assert.equal(qCredit.allowed, true);
  assert.equal(qCredit.reason, 'match_credit');
  assert.equal(qCredit.consumesCredit, true);
  assert.equal(qCredit.freeRemaining, 0);

  // When monthlyFreeMatchesEnabled is OFF, free monthly quota drops to 0 immediately
  const subMonthlyOff = resolveUserSubscription(
    { subscription: { status: 'free' }, matchCredits: 5 },
    { ...features, monthlyFreeMatchesEnabled: false }
  );
  assert.equal(subMonthlyOff.monthlyMatchLimit, 0);
  const qUseWelcome = evaluateMatchQuota(subMonthlyOff, 0);
  assert.equal(qUseWelcome.reason, 'match_credit');
  assert.equal(qUseWelcome.consumesCredit, true);

  // When all monthly free matches AND credits are exhausted -> blocked
  const subExhausted = resolveUserSubscription({ subscription: { status: 'free' }, matchCredits: 0 }, features);
  const qBlocked = evaluateMatchQuota(subExhausted, 5);
  assert.equal(qBlocked.allowed, false);
  assert.equal(qBlocked.reached, true);
  assert.equal(qBlocked.reason, 'limit_reached');

  // Next month 1st: monthlyMatchesUsed resets to 0 -> remaining is 5 (not 5 + 4 unused = 9)
  const qResetNextMonth = evaluateMatchQuota(subExhausted, 0);
  assert.equal(qResetNextMonth.allowed, true);
  assert.equal(qResetNextMonth.freeRemaining, 5);
  assert.equal(qResetNextMonth.reason, 'monthly_free');

  // Unlimited plan (₹59/mo) never consumes match credits
  const future = new Date(Date.now() + 86400000);
  const subUnlimited = resolveUserSubscription(
    { subscription: { status: 'active', planKey: 'tournament_pro', expiresAt: future }, matchCredits: 10 },
    features
  );
  const qUnlim = evaluateMatchQuota(subUnlimited, 12);
  assert.equal(qUnlim.allowed, true);
  assert.equal(qUnlim.unlimited, true);
  assert.equal(qUnlim.consumesCredit, false);
});

test('calendar date-to-date subscription expiry and tournament packs/welcome isolation', () => {
  // 4th of Jan -> 4th of Feb; 4th of Feb -> 4th of Mar; 31st Jan -> 28th Feb (non-leap year)
  const jan4 = new Date(2026, 0, 4, 15, 30, 0);
  const feb4 = computePlanExpiry(jan4, 30);
  assert.equal(feb4.getFullYear(), 2026);
  assert.equal(feb4.getMonth(), 1);
  assert.equal(feb4.getDate(), 4);

  const mar4 = computePlanExpiry(feb4, 30);
  assert.equal(mar4.getMonth(), 2);
  assert.equal(mar4.getDate(), 4);

  const jan31 = new Date(2026, 0, 31, 10, 0, 0);
  const febEnd = computePlanExpiry(jan31, 30);
  assert.equal(febEnd.getMonth(), 1);
  assert.equal(febEnd.getDate(), 28);

  const trnPacks = normalizeTournamentCreditPacks(DEFAULT_TOURNAMENT_CREDIT_PACKS);
  assert.equal(trnPacks.length, 2);
  assert.equal(trnPacks[0].tournaments, 1);
  assert.equal(trnPacks[0].price, 50);
  assert.equal(trnPacks[1].tournaments, 12);
  assert.equal(trnPacks[1].price, 500);
  assert.equal(trnPacks[1].originalPrice, 600);

  const plans = normalizeSubscriptionPlans(DEFAULT_SUBSCRIPTION_PLANS);
  const featuresPaidTrn = { subscriptionEnabled: true, subscriptionPlans: plans, subscriptionFreeTournamentLimit: 0 };
  // Welcome / match credits (matchCredits: 5) NEVER grant tournament access
  const userWithMatchCreditsOnly = resolveUserSubscription(
    { subscription: { status: 'free' }, matchCredits: 5, welcomeBonusClaimed: true, tournamentCredits: 0 },
    featuresPaidTrn
  );
  const tBlocked = evaluateTournamentQuota(userWithMatchCreditsOnly, 0, featuresPaidTrn);
  assert.equal(tBlocked.allowed, false);

  // User with 1 yearly free tournament enabled (limit=1) gets 1st free, 2nd in same year requires tournament credit or unlimited
  const featuresTrial = { ...featuresPaidTrn, subscriptionFreeTournamentLimit: 1 };
  const tTrial1 = evaluateTournamentQuota(userWithMatchCreditsOnly, 0, featuresTrial);
  assert.equal(tTrial1.allowed, true);
  assert.equal(tTrial1.reason, 'yearly_free');

  const janNext = addCalendarYears(new Date(2026, 0, 15), 1);
  assert.equal(janNext.getFullYear(), 2027);
  assert.equal(janNext.getMonth(), 0);
  assert.equal(janNext.getDate(), 15);
  const mayNext = addCalendarYears(new Date(2026, 4, 10), 1);
  assert.equal(mayNext.getFullYear(), 2027);
  assert.equal(mayNext.getMonth(), 4);
  assert.equal(mayNext.getDate(), 10);
  const leapNext = addCalendarYears(new Date(2024, 1, 29), 1);
  assert.equal(leapNext.getFullYear(), 2025);
  assert.equal(leapNext.getMonth(), 1);
  assert.equal(leapNext.getDate(), 28);

  const userWithTrnCredit = resolveUserSubscription(
    { subscription: { status: 'free' }, tournamentCredits: 12 },
    featuresTrial
  );
  const tCredit = evaluateTournamentQuota(userWithTrnCredit, 1, featuresTrial);
  assert.equal(tCredit.allowed, true);
  assert.equal(tCredit.consumesCredit, true);
});

test('subscription plans: all 3 can toggle ON/OFF, free OFF retains basic limits, and extra custom plans work', () => {
  const future = new Date(Date.now() + 86400000);
  const customized = normalizeSubscriptionPlans([
    { key: 'free', enabled: false },
    { key: 'ad_free', enabled: true },
    { key: 'tournament_pro', enabled: false },
    {
      key: 'vip_season',
      name: 'VIP Season',
      price: 149,
      periodDays: 90,
      enabled: true,
      adFree: true,
      allowTournaments: true,
      unlimitedMatches: false,
      monthlyMatchLimit: 40,
      unlimitedTournaments: false,
      monthlyTournamentLimit: 5,
    },
  ]);

  assert.equal(customized.length, 4);
  assert.equal(customized[0].enabled, false);
  assert.equal(customized[0].isDefault, true);
  assert.equal(customized[1].enabled, true);
  assert.equal(customized[2].enabled, false);
  assert.equal(customized[3].key, 'vip_season');
  assert.equal(customized[3].isCustom, true);
  assert.equal(customized[3].monthlyMatchLimit, 40);

  // When Free plan card is turned OFF, unsubscribed users still fall back to Free basic limits
  const fallbackUser = resolveUserSubscription(
    { subscription: { status: 'free' } },
    { subscriptionEnabled: true, subscriptionPlans: customized }
  );
  assert.equal(fallbackUser.monthlyMatchLimit, 5);
  assert.equal(fallbackUser.monthlyTournamentLimit, 1);

  // Subscribing to a custom extra plan enforces its configured perks and limits
  const customSub = resolveUserSubscription(
    { subscription: { status: 'active', planKey: 'vip_season', amount: 149, adFree: true, allowTournaments: true, expiresAt: future } },
    { subscriptionEnabled: true, subscriptionPlans: customized }
  );
  assert.equal(customSub.isProActive, true);
  assert.equal(customSub.planKey, 'vip_season');
  assert.equal(customSub.planName, 'VIP Season');
  assert.equal(customSub.monthlyMatchLimit, 40);
  assert.equal(customSub.monthlyTournamentLimit, 5);
});

test('liveBallSyncInterval defaults to 1 and clamps cleanly between 1 and 6', () => {
  assert.equal(DEFAULT_FEATURE_FLAGS.liveBallSyncInterval, 1);
  assert.equal(DEFAULT_FEATURE_FLAGS.liveMatchEnabled, true);
  assert.equal(normalizeBallSyncInterval(undefined), 1);
  assert.equal(normalizeBallSyncInterval(0), 1);
  assert.equal(normalizeBallSyncInterval(-3), 1);
  assert.equal(normalizeBallSyncInterval(2), 2);
  assert.equal(normalizeBallSyncInterval(3.4), 3);
  assert.equal(normalizeBallSyncInterval(10), 6);
});

test('delete permission helpers gate team user deletes while superadmin/admin stay allowed', async () => {
  const {
    canDeleteTeam,
    canDeleteMatch,
    canDeleteTournament,
  } = await import('../src/utils/permissions.js');

  const flagsOff = {
    allowUserDeleteTeams: false,
    allowUserDeleteMatches: false,
    allowUserDeleteTournaments: false,
  };
  const flagsOn = {
    allowUserDeleteTeams: true,
    allowUserDeleteMatches: true,
    allowUserDeleteTournaments: true,
  };

  const superUser = { _id: 'sa1', role: 'superadmin' };
  const adminUser = { _id: 'ad1', role: 'admin' };
  const teamOwner = { _id: 'u1', role: 'user' };
  const otherUser = { _id: 'u2', role: 'user' };
  const viewerUser = { _id: 'v1', role: 'viewer' };

  const team = { _id: 't1', createdBy: 'u1', isGuest: false };
  const match = { _id: 'm1', createdBy: 'u1', status: 'scheduled' };
  const homeTeam = { _id: 't1', createdBy: 'u1' };
  const awayTeam = { _id: 't2', createdBy: 'u2' };
  const tournament = { _id: 'tr1', organizer: 'u1' };

  // Defaults OFF: superadmin/admin can delete, team user & viewer cannot
  assert.equal(canDeleteTeam(superUser, team, flagsOff), true);
  assert.equal(canDeleteTeam(adminUser, team, flagsOff), true);
  assert.equal(canDeleteTeam(teamOwner, team, flagsOff), false);
  assert.equal(canDeleteTeam(viewerUser, team, flagsOff), false);

  assert.equal(canDeleteMatch(superUser, match, homeTeam, awayTeam, null, flagsOff), true);
  assert.equal(canDeleteMatch(adminUser, match, homeTeam, awayTeam, null, flagsOff), true);
  assert.equal(canDeleteMatch(teamOwner, match, homeTeam, awayTeam, null, flagsOff), false);

  assert.equal(canDeleteTournament(superUser, tournament, flagsOff), true);
  assert.equal(canDeleteTournament(adminUser, tournament, flagsOff), true);
  assert.equal(canDeleteTournament(teamOwner, tournament, flagsOff), false);

  // Flags ON: managers can delete their own items, unrelated users & viewers still blocked
  assert.equal(canDeleteTeam(teamOwner, team, flagsOn), true);
  assert.equal(canDeleteTeam(otherUser, team, flagsOn), false);
  assert.equal(canDeleteTeam(viewerUser, team, flagsOn), false);

  assert.equal(canDeleteMatch(teamOwner, match, homeTeam, awayTeam, null, flagsOn), true);
  assert.equal(canDeleteMatch(viewerUser, match, homeTeam, awayTeam, null, flagsOn), false);

  assert.equal(canDeleteTournament(teamOwner, tournament, flagsOn), true);
  assert.equal(canDeleteTournament(otherUser, tournament, flagsOn), false);
  assert.equal(canDeleteTournament(viewerUser, tournament, flagsOn), false);
});

test('Playing 11 defaults ON for Super Admin and Team Users and toggles cleanly', async () => {
  const { resolveEffectiveFixedXI } = await import('../src/models/AppConfig.js');
  assert.equal(DEFAULT_FEATURE_FLAGS.defaultPlayingXiMode, 'fixed');
  assert.equal(DEFAULT_FEATURE_FLAGS.allowUserPlayingXiSetting, true);

  const defaultTeamUser = { role: 'user', fixedXI: null, fixedXICustom: false };
  const optedOutUser = { role: 'user', fixedXI: false, fixedXICustom: true, fixedXISetByAdmin: false };
  const optedInUser = { role: 'user', fixedXI: true, fixedXICustom: true, fixedXISetByAdmin: false };

  // App default ON (fixed): team user plays with Playing 11 selected unless they turn it OFF
  assert.equal(resolveEffectiveFixedXI(defaultTeamUser, DEFAULT_FEATURE_FLAGS), true);
  assert.equal(resolveEffectiveFixedXI(optedOutUser, DEFAULT_FEATURE_FLAGS), false);
  assert.equal(resolveEffectiveFixedXI(optedInUser, DEFAULT_FEATURE_FLAGS), true);

  // When Super Admin disables user Playing 11 toggle, everyone follows Super Admin global default
  const lockedFeatures = { allowUserPlayingXiSetting: false, defaultPlayingXiMode: 'fixed' };
  assert.equal(resolveEffectiveFixedXI(optedOutUser, lockedFeatures), true);
});

test('live match delete allowed up to 25% of match capped at 5 overs (30 balls)', async () => {
  const { canDeleteMatch, isWithinLiveMatchDeleteWindow } = await import('../src/utils/permissions.js');

  const superUser = { _id: 'sa1', role: 'superadmin' };
  const adminUser = { _id: 'ad1', role: 'admin' };
  const teamOwner = { _id: 'u1', role: 'user' };
  const homeTeam = { _id: 't1', createdBy: 'u1' };
  const awayTeam = { _id: 't2', createdBy: 'u2' };
  const flagsOn = { allowUserDeleteMatches: true };

  // 20-over match: 25% = 5 overs (30 legal balls)
  const live20 = { _id: 'm20', createdBy: 'u1', status: 'live', overs: 20, currentInnings: 1 };
  assert.equal(isWithinLiveMatchDeleteWindow(live20, 0), true);
  assert.equal(isWithinLiveMatchDeleteWindow(live20, 30), true);
  assert.equal(isWithinLiveMatchDeleteWindow(live20, 31), false);
  assert.equal(canDeleteMatch(teamOwner, live20, homeTeam, awayTeam, null, flagsOn, 30), true);
  assert.equal(canDeleteMatch(teamOwner, live20, homeTeam, awayTeam, null, flagsOn, 31), false);
  assert.equal(canDeleteMatch(adminUser, live20, homeTeam, awayTeam, null, flagsOn, 31), false);
  assert.equal(canDeleteMatch(superUser, live20, homeTeam, awayTeam, null, flagsOn, 31), true);

  // 50-over match: capped at 5 overs (30 legal balls) even though 25% is 12.5 overs
  const live50 = { _id: 'm50', createdBy: 'u1', status: 'live', overs: 50, currentInnings: 1 };
  assert.equal(isWithinLiveMatchDeleteWindow(live50, 30), true);
  assert.equal(isWithinLiveMatchDeleteWindow(live50, 31), false);

  // 10-over match: 25% of full 20-over match = 5 overs (30 legal balls) during 1st innings
  const live10 = { _id: 'm10', createdBy: 'u1', status: 'live', overs: 10, currentInnings: 1 };
  assert.equal(isWithinLiveMatchDeleteWindow(live10, 30), true);
  assert.equal(isWithinLiveMatchDeleteWindow(live10, 31), false);

  // 6-over match: 25% of full 12-over match = 3 overs (18 legal balls)
  const live6 = { _id: 'm6', createdBy: 'u1', status: 'live', overs: 6, currentInnings: 1 };
  assert.equal(isWithinLiveMatchDeleteWindow(live6, 18), true);
  assert.equal(isWithinLiveMatchDeleteWindow(live6, 19), false);

  // 2nd innings started -> blocked regardless of ball count
  const inn2Match = { _id: 'm2i', createdBy: 'u1', status: 'live', overs: 20, currentInnings: 2 };
  assert.equal(canDeleteMatch(teamOwner, inn2Match, homeTeam, awayTeam, null, flagsOn, 5), false);
});

test('database backup sanitizer strips auth secrets and prunes expired archives', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const { sanitizeUserBackupDoc, pruneOldBackups } = await import('../src/utils/backup.js');

  const safe = sanitizeUserBackupDoc({
    _id: 'u1',
    name: 'Captain',
    username: 'cap1',
    passwordHash: 'secret-hash',
    sessionToken: 'secret-session',
    resetTokenHash: 'secret-reset',
    resetTokenExpiresAt: new Date(),
  });
  assert.equal(safe.name, 'Captain');
  assert.equal(safe.username, 'cap1');
  assert.equal('passwordHash' in safe, false);
  assert.equal('sessionToken' in safe, false);
  assert.equal('resetTokenHash' in safe, false);
  assert.equal('resetTokenExpiresAt' in safe, false);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cric-bak-'));
  try {
    const oldFile = path.join(tmpDir, 'cricket-backup-2026-01-01.json.gz');
    const newFile = path.join(tmpDir, 'cricket-backup-2026-12-28.json.gz');
    const unrelatedFile = path.join(tmpDir, 'keep-me.txt');
    fs.writeFileSync(oldFile, 'old');
    fs.writeFileSync(newFile, 'new');
    fs.writeFileSync(unrelatedFile, 'keep');

    const nowMs = Date.now();
    const twentyDaysAgo = new Date(nowMs - 20 * 24 * 60 * 60 * 1000);
    fs.utimesSync(oldFile, twentyDaysAgo, twentyDaysAgo);

    const removed = pruneOldBackups(tmpDir, 14, nowMs);
    assert.deepEqual(removed, ['cricket-backup-2026-01-01.json.gz']);
    assert.equal(fs.existsSync(oldFile), false);
    assert.equal(fs.existsSync(newFile), true);
    assert.equal(fs.existsSync(unrelatedFile), true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('razorpay crypto helpers validate checkout & webhook HMAC signatures and key mode', async () => {
  const crypto = (await import('crypto')).default;
  const prevId = appConfig.razorpayKeyId;
  const prevSecret = appConfig.razorpayKeySecret;
  const prevWh = appConfig.razorpayWebhookSecret;

  try {
    appConfig.razorpayKeyId = 'rzp_test_unit_key';
    appConfig.razorpayKeySecret = 'unit_secret_123';
    appConfig.razorpayWebhookSecret = 'wh_secret_123';

    assert.equal(isRazorpayReady(), true);
    assert.equal(getRazorpayKeyMode(), 'test');

    appConfig.razorpayKeyId = 'rzp_live_unit_key';
    assert.equal(getRazorpayKeyMode(), 'live');

    // Mode resolution: when Razorpay keys are configured, legacy 'test' upgrades to 'razorpay'
    assert.equal(resolveSubscriptionMode({ subscriptionMode: 'test' }), 'razorpay');
    assert.equal(resolveSubscriptionMode({ subscriptionMode: 'razorpay' }), 'razorpay');
    assert.equal(resolveSubscriptionMode({ subscriptionMode: 'mock' }), 'mock');
    assert.equal(resolveSubscriptionMode({ subscriptionMode: 'admin_only' }), 'admin_only');

    // Reward coins cashback math: default 5% -> ₹5 earns 0.25 coins, ₹1 earns 0.05 coins, ₹49 earns 2.45, ₹100 earns 5
    assert.equal(computeRewardCoinsEarned(5, { rewardCoinsEnabled: true, rewardCoinPercent: 5 }), 0.25);
    assert.equal(computeRewardCoinsEarned(1, { rewardCoinsEnabled: true, rewardCoinPercent: 5 }), 0.05);
    assert.equal(computeRewardCoinsEarned(49, { rewardCoinsEnabled: true, rewardCoinPercent: 5 }), 2.45);
    assert.equal(computeRewardCoinsEarned(100, { rewardCoinsEnabled: true, rewardCoinPercent: 5 }), 5);
    assert.equal(computeRewardCoinsEarned(100, { rewardCoinsEnabled: false, rewardCoinPercent: 5 }), 0);
    assert.equal(roundCoins(0.25 + 0.25 + 0.5), 1);

    const sig = crypto.createHmac('sha256', 'unit_secret_123').update('order_1|pay_1').digest('hex');
    assert.equal(verifyCheckoutSignature({ orderId: 'order_1', paymentId: 'pay_1', signature: sig }), true);
    assert.equal(verifyCheckoutSignature({ orderId: 'order_1', paymentId: 'pay_2', signature: sig }), false);
    assert.equal(verifyCheckoutSignature({ orderId: 'order_1', paymentId: 'pay_1', signature: 'bad' }), false);

    const raw = Buffer.from('{"event":"payment.captured"}');
    const whSig = crypto.createHmac('sha256', 'wh_secret_123').update(raw).digest('hex');
    assert.equal(verifyWebhookSignature({ rawBody: raw, signature: whSig }), true);
    assert.equal(verifyWebhookSignature({ rawBody: raw, signature: '0'.repeat(64) }), false);
  } finally {
    appConfig.razorpayKeyId = prevId;
    appConfig.razorpayKeySecret = prevSecret;
    appConfig.razorpayWebhookSecret = prevWh;
  }
});
