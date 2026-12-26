import test from 'node:test';
import assert from 'node:assert/strict';
import { canManageMatch, buildMatchListScope } from '../src/utils/permissions.js';
import { resolveUserSubscription } from '../src/middleware/auth.js';
import { DEFAULT_FEATURE_FLAGS, DEFAULT_SUBSCRIPTION_PLANS, normalizeBallSyncInterval, normalizeSubscriptionPlans } from '../src/models/AppConfig.js';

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
  assert.equal(plans[0].monthlyMatchLimit, 15);
  assert.equal(plans[0].monthlyTournamentLimit, 1);
  assert.equal(plans[1].price, 29);
  assert.equal(plans[1].enabled, false);
  assert.equal(plans[1].monthlyMatchLimit, 15);
  assert.equal(plans[2].price, 50);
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
  assert.equal(freeUser.monthlyMatchLimit, 15);
  assert.equal(freeUser.monthlyTournamentLimit, 1);

  const adFreeUser = resolveUserSubscription(
    { subscription: { status: 'active', planKey: 'ad_free', amount: 29, adFree: true, allowTournaments: true, expiresAt: future } },
    { subscriptionEnabled: true, subscriptionPlans: plans }
  );
  assert.equal(adFreeUser.isProActive, true);
  assert.equal(adFreeUser.adFree, true);
  assert.equal(adFreeUser.unlimitedMatches, false);
  assert.equal(adFreeUser.monthlyMatchLimit, 15);

  const proUser = resolveUserSubscription(
    { subscription: { status: 'active', planKey: 'tournament_pro', amount: 50, adFree: true, allowTournaments: true, expiresAt: future } },
    { subscriptionEnabled: true, subscriptionPlans: plans }
  );
  assert.equal(proUser.isProActive, true);
  assert.equal(proUser.adFree, true);
  assert.equal(proUser.unlimitedMatches, true);
  assert.equal(proUser.unlimitedTournaments, true);
  assert.equal(proUser.allowTournaments, true);

  const expiredUser = resolveUserSubscription(
    { subscription: { status: 'active', planKey: 'tournament_pro', amount: 50, adFree: true, allowTournaments: true, expiresAt: past } },
    { subscriptionEnabled: true, subscriptionPlans: plans }
  );
  assert.equal(expiredUser.status, 'expired');
  assert.equal(expiredUser.isProActive, false);
  assert.equal(expiredUser.adFree, false);
  assert.equal(expiredUser.unlimitedMatches, false);
  assert.equal(expiredUser.monthlyMatchLimit, 15);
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
  assert.equal(fallbackUser.monthlyMatchLimit, 15);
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
