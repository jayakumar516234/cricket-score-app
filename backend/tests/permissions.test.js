import test from 'node:test';
import assert from 'node:assert/strict';
import { canManageMatch } from '../src/utils/permissions.js';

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
