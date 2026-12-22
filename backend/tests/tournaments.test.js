import test from 'node:test';
import assert from 'node:assert/strict';
import { computePointsTable, isPlayoffRound } from '../src/utils/standings.js';
import {
  normalizeTournamentFormatsConfig,
  normalizeUserTournamentFormats,
  resolveUserTournamentFormats,
} from '../src/models/AppConfig.js';

test('tournament format flags: guarantees at least one format enabled globally and supports per-team overrides', () => {
  // Never leaves all 3 formats disabled
  assert.deepEqual(
    normalizeTournamentFormatsConfig({ knockout: false, league: false, flexible: false }),
    { knockout: true, league: false, flexible: false }
  );

  // Super Admin enables only 1 or 2 formats globally
  const onlyPoints = normalizeTournamentFormatsConfig({ knockout: false, league: true, flexible: false });
  assert.deepEqual(onlyPoints, { knockout: false, league: true, flexible: false });

  const regularUser = { _id: 'u1', role: 'user', tournamentFormats: null };
  const teamCustomLeague = { _id: 'u2', role: 'user', tournamentFormats: ['league', 'knockout'] };
  const adminUser = { _id: 'a1', role: 'superadmin', tournamentFormats: null };

  // Global ON -> all team users get what is globally enabled
  assert.deepEqual(
    resolveUserTournamentFormats(regularUser, { tournamentFormats: onlyPoints }).allowed,
    ['league']
  );

  // Global Points Table OFF -> regular team sees only Knockout, while specific team gets Points Table too
  const globalOnlyKnockout = { tournamentFormats: { knockout: true, league: false, flexible: false } };
  assert.deepEqual(resolveUserTournamentFormats(regularUser, globalOnlyKnockout).allowed, ['knockout']);
  assert.deepEqual(resolveUserTournamentFormats(teamCustomLeague, globalOnlyKnockout).allowed, ['league', 'knockout']);
  assert.equal(resolveUserTournamentFormats(teamCustomLeague, globalOnlyKnockout).isCustom, true);

  // Invalid or empty custom formats fall back to null (App Default)
  assert.equal(normalizeUserTournamentFormats([]), null);
  assert.equal(normalizeUserTournamentFormats(['bogus']), null);

  // Super Admin / Admin always have access to all 3 formats
  assert.deepEqual(resolveUserTournamentFormats(adminUser, globalOnlyKnockout).allowed, ['knockout', 'league', 'flexible']);
});

test('computePointsTable: computes IPL-style Points, NRR (with all-out full overs), and excludes playoffs', () => {
  const tournament = {
    _id: 'trn1',
    defaultOvers: 10,
    format: 'league',
    pointsConfig: {
      winPoints: 2,
      tiePoints: 1,
      lossPoints: 0,
      qualifiersCount: 2,
      adjustments: [{ team: 'tC', points: 1, reason: 'Fair play bonus' }],
    },
    teams: [
      { team: 'tA', name: 'Chennai Kings', status: 'approved' },
      { team: 'tB', name: 'Madurai Lions', status: 'approved' },
      { team: 'tC', name: 'Trichy Titans', status: 'approved' },
      { team: 'tD', name: 'Invited Team', status: 'pending' }, // excluded
    ],
  };

  const matches = [
    // Match 1: tA (120/4 in 10.0 ov) beats tB (80/10 all out in 8.0 ov -> counts as 10.0 ov)
    {
      _id: 'm1',
      homeTeam: 'tA',
      awayTeam: 'tB',
      overs: 10,
      status: 'completed',
      tournamentRound: 'League Stage',
      result: { winner: 'tA' },
      createdAt: '2026-12-01T10:00:00Z',
    },
    // Match 2: tB (95/3 in 10.0 ov) ties with tC (95/6 in 10.0 ov)
    {
      _id: 'm2',
      homeTeam: 'tB',
      awayTeam: 'tC',
      overs: 10,
      status: 'completed',
      tournamentRound: 'League Stage',
      result: { winner: null, tie: true },
      createdAt: '2026-12-02T10:00:00Z',
    },
    // Match 3: Qualifier 1 (Playoff -> must be EXCLUDED from league points table)
    {
      _id: 'm3',
      homeTeam: 'tA',
      awayTeam: 'tC',
      overs: 10,
      status: 'completed',
      tournamentRound: 'Qualifier 1',
      result: { winner: 'tC' },
      createdAt: '2026-12-03T10:00:00Z',
    },
  ];

  const innings = [
    { match: 'm1', battingTeam: 'tA', bowlingTeam: 'tB', summary: { runs: 120, wickets: 4, legalBalls: 60 } },
    { match: 'm1', battingTeam: 'tB', bowlingTeam: 'tA', summary: { runs: 80, wickets: 10, legalBalls: 48 } },
    { match: 'm2', battingTeam: 'tB', bowlingTeam: 'tC', summary: { runs: 95, wickets: 3, legalBalls: 60 } },
    { match: 'm2', battingTeam: 'tC', bowlingTeam: 'tB', summary: { runs: 95, wickets: 6, legalBalls: 60 } },
    { match: 'm3', battingTeam: 'tA', bowlingTeam: 'tC', summary: { runs: 50, wickets: 10, legalBalls: 30 } },
    { match: 'm3', battingTeam: 'tC', bowlingTeam: 'tA', summary: { runs: 52, wickets: 1, legalBalls: 20 } },
  ];

  assert.equal(isPlayoffRound('Qualifier 1'), true);
  assert.equal(isPlayoffRound('League Stage'), false);

  const table = computePointsTable({ tournament, matches, innings });
  assert.equal(table.length, 3); // Pending tD excluded

  // Rank 1: tA — 1W, 0L, 2 Pts, NRR = (120/10) - (80/10) = +4.000
  assert.equal(table[0].teamId, 'tA');
  assert.equal(table[0].played, 1);
  assert.equal(table[0].won, 1);
  assert.equal(table[0].points, 2);
  assert.equal(table[0].nrr, 4);
  assert.equal(table[0].nrrDisplay, '+4.000');
  assert.equal(table[0].qualifies, true);

  // Rank 2: tC — 1T + 1 bonus adjustment = 2 Pts, 0 wins -> behind tA on wins, ahead of tB on Pts
  assert.equal(table[1].teamId, 'tC');
  assert.equal(table[1].played, 1);
  assert.equal(table[1].tied, 1);
  assert.equal(table[1].points, 2);
  assert.equal(table[1].adjustment, 1);
  assert.equal(table[1].qualifies, true);

  // Rank 3: tB — 0W, 1L, 1T = 1 Pt, NRR = (175/20) - (215/20) = 8.75 - 10.75 = -2.000
  assert.equal(table[2].teamId, 'tB');
  assert.equal(table[2].played, 2);
  assert.equal(table[2].lost, 1);
  assert.equal(table[2].tied, 1);
  assert.equal(table[2].points, 1);
  assert.equal(table[2].nrr, -2);
  assert.equal(table[2].qualifies, false);
});
