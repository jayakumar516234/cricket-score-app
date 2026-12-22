export const TOURNAMENT_FORMAT_KEYS = ['knockout', 'league', 'flexible'];

export const PLAYOFF_ROUNDS = new Set([
  'quarter-final',
  'semi-final',
  'final',
  'qualifier 1',
  'qualifier 2',
  'eliminator',
  'playoff',
  'super over',
]);

const sid = (v) => String(v?._id ?? v ?? '');

function round3(n) {
  return Math.round(n * 1000) / 1000;
}

/**
 * Checks whether a tournament match round belongs to knockout/playoff finals
 * rather than league/group standings play.
 */
export function isPlayoffRound(roundName) {
  return PLAYOFF_ROUNDS.has(String(roundName || '').trim().toLowerCase());
}

/**
 * Computes an IPL-style Points Table (Played, Won, Lost, Tied/NR, Points, NRR, Form)
 * from league-stage completed/abandoned matches and tournament pointsConfig.
 */
export function computePointsTable({ tournament, matches = [], innings = [] }) {
  if (!tournament) return [];
  const cfg = tournament.pointsConfig || {};
  const winPts = Number.isFinite(Number(cfg.winPoints)) ? Number(cfg.winPoints) : 2;
  const tiePts = Number.isFinite(Number(cfg.tiePoints)) ? Number(cfg.tiePoints) : 1;
  const lossPts = Number.isFinite(Number(cfg.lossPoints)) ? Number(cfg.lossPoints) : 0;
  const qualifiersCount = Math.max(1, Number(cfg.qualifiersCount) || 4);

  const adjustmentsMap = new Map();
  for (const adj of cfg.adjustments || []) {
    const id = sid(adj.team);
    if (id) {
      adjustmentsMap.set(id, {
        points: Number(adj.points) || 0,
        reason: adj.reason || '',
      });
    }
  }

  const inningsByMatch = new Map();
  for (const inn of innings) {
    const mid = sid(inn.match);
    if (!inningsByMatch.has(mid)) inningsByMatch.set(mid, []);
    inningsByMatch.get(mid).push(inn);
  }

  const rows = new Map();
  for (const entry of tournament.teams || []) {
    if (entry.status === 'pending') continue;
    const id = sid(entry.team?._id || entry.team);
    if (!id) continue;
    const adj = adjustmentsMap.get(id);
    rows.set(id, {
      teamId: id,
      name: entry.name || entry.team?.name || 'Team',
      logo: entry.team?.logo || '',
      teamStatus: entry.status || 'approved',
      played: 0,
      won: 0,
      lost: 0,
      tied: 0,
      nr: 0,
      points: adj ? adj.points : 0,
      adjustment: adj ? adj.points : 0,
      adjustmentReason: adj ? adj.reason : '',
      runsFor: 0,
      ballsFor: 0,
      runsAgainst: 0,
      ballsAgainst: 0,
      nrr: 0,
      recentForm: [],
      qualifies: false,
    });
  }

  const orderedMatches = [...matches].sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));

  for (const m of orderedMatches) {
    if (m.isBye) continue;
    if (m.status !== 'completed' && m.status !== 'abandoned') continue;
    if (isPlayoffRound(m.tournamentRound)) continue;

    const homeId = sid(m.homeTeam?._id || m.homeTeam);
    const awayId = sid(m.awayTeam?._id || m.awayTeam);
    const homeRow = rows.get(homeId);
    const awayRow = rows.get(awayId);
    if (!homeRow || !awayRow) continue;

    homeRow.played += 1;
    awayRow.played += 1;

    const winnerId = sid(m.result?.winner);
    const isTie = Boolean(m.result?.tie && !winnerId);

    if (m.status === 'abandoned' && !winnerId) {
      homeRow.nr += 1;
      awayRow.nr += 1;
      homeRow.points += tiePts;
      awayRow.points += tiePts;
      homeRow.recentForm.push('NR');
      awayRow.recentForm.push('NR');
    } else if (isTie || !winnerId) {
      homeRow.tied += 1;
      awayRow.tied += 1;
      homeRow.points += tiePts;
      awayRow.points += tiePts;
      homeRow.recentForm.push('T');
      awayRow.recentForm.push('T');
    } else if (winnerId === homeId) {
      homeRow.won += 1;
      awayRow.lost += 1;
      homeRow.points += winPts;
      awayRow.points += lossPts;
      homeRow.recentForm.push('W');
      awayRow.recentForm.push('L');
    } else if (winnerId === awayId) {
      awayRow.won += 1;
      homeRow.lost += 1;
      awayRow.points += winPts;
      homeRow.points += lossPts;
      awayRow.recentForm.push('W');
      homeRow.recentForm.push('L');
    }

    // Net Run Rate accumulators:
    // Standard cricket rule: if batting team is all out (wickets >= maxWickets),
    // overs faced equals full match quota (match.overs * 6 balls).
    const mInnings = inningsByMatch.get(sid(m._id)) || [];
    const maxOversBalls = Math.max(6, (Number(m.overs) || Number(tournament.defaultOvers) || 8) * 6);
    const homeXiMaxW = Math.max(1, ((m.xi?.home?.length ? Math.min(m.xi.home.length, 11) : 11) - 1));
    const awayXiMaxW = Math.max(1, ((m.xi?.away?.length ? Math.min(m.xi.away.length, 11) : 11) - 1));

    for (const inn of mInnings) {
      const batId = sid(inn.battingTeam);
      const bowlId = sid(inn.bowlingTeam);
      const batRow = rows.get(batId);
      const bowlRow = rows.get(bowlId);
      if (!batRow || !bowlRow) continue;

      const runs = Number(inn.summary?.runs) || 0;
      const wickets = Number(inn.summary?.wickets) || 0;
      const legalBalls = Number(inn.summary?.legalBalls) || 0;
      const maxWickets = batId === homeId ? homeXiMaxW : awayXiMaxW;
      const effectiveBalls = wickets >= maxWickets ? Math.max(legalBalls, maxOversBalls) : legalBalls;

      batRow.runsFor += runs;
      batRow.ballsFor += effectiveBalls;
      bowlRow.runsAgainst += runs;
      bowlRow.ballsAgainst += effectiveBalls;
    }
  }

  const list = [...rows.values()].map((r) => {
    const rateFor = r.ballsFor > 0 ? r.runsFor / (r.ballsFor / 6) : 0;
    const rateAgainst = r.ballsAgainst > 0 ? r.runsAgainst / (r.ballsAgainst / 6) : 0;
    const nrr = (r.ballsFor > 0 || r.ballsAgainst > 0) ? round3(rateFor - rateAgainst) : 0;
    return {
      ...r,
      oversFor: `${Math.floor(r.ballsFor / 6)}.${r.ballsFor % 6}`,
      oversAgainst: `${Math.floor(r.ballsAgainst / 6)}.${r.ballsAgainst % 6}`,
      nrr,
      nrrDisplay: `${nrr >= 0 ? '+' : ''}${nrr.toFixed(3)}`,
      recentForm: r.recentForm.slice(-5),
    };
  });

  list.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.won !== a.won) return b.won - a.won;
    if (b.nrr !== a.nrr) return b.nrr - a.nrr;
    if (b.runsFor !== a.runsFor) return b.runsFor - a.runsFor;
    return a.name.localeCompare(b.name);
  });

  const maxQualifiers = Math.min(qualifiersCount, Math.max(1, list.length - 1));
  return list.map((r, i) => ({
    ...r,
    pos: i + 1,
    qualifies: list.length >= 2 && r.teamStatus !== 'eliminated' && (i + 1) <= maxQualifiers,
  }));
}
