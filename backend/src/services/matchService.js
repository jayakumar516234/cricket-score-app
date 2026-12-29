import { Innings } from '../models/Innings.js';
import { Delivery } from '../models/Delivery.js';
import { Team } from '../models/Team.js';
import { Player } from '../models/Player.js';
import { User } from '../models/User.js';
import { Tournament } from '../models/Tournament.js';
import { Scorecard } from '../models/Scorecard.js';
import { DEFAULT_FEATURE_FLAGS, getFeatureFlags, resolveEffectiveFixedXI } from '../models/AppConfig.js';
import { computeInnings } from '../engine/scoring.js';
import { canManageMatch, canManageTeam, canDeleteMatch } from '../utils/permissions.js';

const sid = (v) => String(v?._id ?? v);

export const teamKey = (match, teamId) => (sid(match.homeTeam) === sid(teamId) ? 'home' : 'away');
export const xiFor = (match, teamId, resolvedXI = null) => (resolvedXI || match.xi)[teamKey(match, teamId)] || [];
export const xiIds = (match, teamId, resolvedXI = null) => xiFor(match, teamId, resolvedXI).map((p) => sid(p.player));

/**
 * Resolves active rosters for both teams.
 * When match.fixedXI is false (Open Squad mode), merges match.xi with all current squad
 * players (up to 25+) so anyone in the team can bat or bowl even if added mid-match.
 */
export async function resolveMatchXI(match) {
  const baseHome = match.xi?.home || [];
  const baseAway = match.xi?.away || [];
  const isFinished = match.status === 'completed' || match.status === 'abandoned';
  if (match.fixedXI !== false && isFinished) {
    return { home: baseHome, away: baseAway };
  }

  const [homePlayers, awayPlayers] = await Promise.all([
    Player.find({ team: match.homeTeam }).sort({ createdAt: 1, _id: 1 }).lean(),
    Player.find({ team: match.awayTeam }).sort({ createdAt: 1, _id: 1 }).lean(),
  ]);

  if (match.fixedXI !== false) {
    const syncNames = (xiList, squadDocs) => {
      const byId = new Map(squadDocs.map((p) => [sid(p._id), p]));
      return xiList.map((p) => {
        const doc = byId.get(sid(p.player));
        return {
          player: p.player,
          name: doc ? doc.name : p.name,
          role: doc ? doc.role : p.role,
          jerseyNumber: doc ? (doc.jerseyNumber ?? undefined) : p.jerseyNumber,
          guest: !!p.guest,
        };
      });
    };
    return {
      home: syncNames(baseHome, homePlayers),
      away: syncNames(baseAway, awayPlayers),
    };
  }

  const mergeSide = (xiList, squadDocs) => {
    const byId = new Map();
    const out = [];
    for (const p of xiList) {
      const id = sid(p.player);
      const entry = {
        player: p.player,
        name: p.name,
        role: p.role,
        jerseyNumber: p.jerseyNumber,
        guest: !!p.guest,
      };
      if (!byId.has(id)) {
        byId.set(id, entry);
        out.push(entry);
      }
    }
    for (const p of squadDocs) {
      const id = sid(p._id);
      if (!byId.has(id)) {
        const entry = {
          player: p._id,
          name: p.name,
          role: p.role,
          jerseyNumber: p.jerseyNumber ?? undefined,
          guest: false,
        };
        byId.set(id, entry);
        out.push(entry);
      } else {
        const existing = byId.get(id);
        existing.name = p.name;
        existing.role = p.role;
        existing.jerseyNumber = p.jerseyNumber ?? undefined;
      }
    }
    return out;
  };

  return {
    home: mergeSide(baseHome, homePlayers),
    away: mergeSide(baseAway, awayPlayers),
  };
}

export function playerNames(match, resolvedXI = null) {
  const map = {};
  const src = resolvedXI || match.xi;
  [...(src.home || []), ...(src.away || [])].forEach((p) => { map[sid(p.player)] = p.name; });
  return map;
}

export function inningsConfig(match, innings, resolvedXI = null) {
  return {
    maxOvers: match.overs,
    battingXI: xiIds(match, innings.battingTeam, resolvedXI),
    bowlingXI: xiIds(match, innings.bowlingTeam, resolvedXI),
    target: innings.target ?? null,
  };
}

export async function loadState(match, innings, resolvedXI = null) {
  const xi = resolvedXI || (await resolveMatchXI(match));
  const cfg = inningsConfig(match, innings, xi);
  const deliveries = await Delivery.find({ innings: innings._id }).sort({ seq: 1 }).lean();
  const state = computeInnings(deliveries, cfg);
  return { cfg, deliveries, state };
}

/** Adds player names to a computed state so the client does not have to look them up. */
export function decorate(state, names) {
  const n = (id) => (id ? names[id] || 'Unknown' : null);
  const dismissalText = (b) => {
    if (!b.dismissal) return 'not out';
    const { type, bowler, fielder } = b.dismissal;
    switch (type) {
      case 'bowled': return `b ${n(bowler)}`;
      case 'lbw': return `lbw b ${n(bowler)}`;
      case 'caught': return `c ${fielder || 'fielder'} b ${n(bowler)}`;
      case 'stumped': return `st ${fielder || 'keeper'} b ${n(bowler)}`;
      case 'hitwicket': return `hit wicket b ${n(bowler)}`;
      case 'runout': return `run out${fielder ? ` (${fielder})` : ''}`;
      case 'retiredout': return 'retired out';
      default: return type;
    }
  };
  return {
    ...state,
    strikerName: n(state.striker),
    nonStrikerName: n(state.nonStriker),
    bowlerName: n(state.bowler),
    battingCard: state.battingCard.map((b) => ({ ...b, name: n(b.id), dismissalText: dismissalText(b) })),
    bowlingCard: state.bowlingCard.map((b) => ({ ...b, name: n(b.id) })),
    yetToBat: state.yetToBat.map((id) => ({ id, name: n(id) })),
    availableBatters: state.availableBatters.map((id) => ({ id, name: n(id) })),
    eligibleBowlers: state.eligibleBowlers.map((id) => ({ id, name: n(id) })),
    overSummary: state.overSummary.map((o) => ({ ...o, bowlerName: n(o.bowler) })),
    fow: state.fow.map((f) => ({ ...f, name: n(f.batter) })),
    commentary: [...state.balls].reverse().map((b) => ({
      seq: b.seq,
      over: b.overLabel,
      label: b.label,
      wicket: !!b.wicket,
      boundary: b.batRuns === 4 || b.batRuns === 6,
      text: commentaryText(b, n),
    })),
  };
}

function commentaryText(b, n) {
  const base = `${n(b.bowler)} to ${n(b.striker)}`;
  let what;
  if (b.extra === 'wide') what = `wide${b.runs ? ` plus ${b.runs} run${b.runs > 1 ? 's' : ''}` : ''}, ${b.teamRuns} run${b.teamRuns > 1 ? 's' : ''} added`;
  else if (b.extra === 'noball') what = `no ball${b.runs ? `, ${b.runs} off the bat` : ''}, ${b.teamRuns} run${b.teamRuns > 1 ? 's' : ''} added`;
  else if (b.extra === 'bye') what = `${b.runs} bye${b.runs === 1 ? '' : 's'}`;
  else if (b.extra === 'legbye') what = `${b.runs} leg bye${b.runs === 1 ? '' : 's'}`;
  else if (b.runs === 4) what = 'FOUR runs';
  else if (b.runs === 6) what = 'SIX runs';
  else if (b.runs === 0) what = 'no run';
  else what = `${b.runs} run${b.runs > 1 ? 's' : ''}`;
  let text = `${base}, ${what}`;
  if (b.wicket) {
    const w = b.wicket;
    const out = n(w.dismissed);
    const how = { bowled: 'bowled', caught: `caught${w.fielder ? ` by ${w.fielder}` : ''}`, lbw: 'lbw', runout: `run out${w.fielder ? ` (${w.fielder})` : ''}`, stumped: `stumped${w.fielder ? ` by ${w.fielder}` : ''}`, hitwicket: 'hit wicket', retiredout: 'retired out' }[w.type];
    text += `. WICKET! ${out} ${how}`;
  }
  return text;
}

const inningsView = (innings, state, names) => ({
  id: String(innings._id),
  number: innings.number,
  battingTeam: sid(innings.battingTeam),
  bowlingTeam: sid(innings.bowlingTeam),
  status: innings.status,
  target: innings.target,
  state: decorate(state, names),
});

export async function buildView(match, user) {
  const teams = await Team.find({ _id: { $in: [match.homeTeam, match.awayTeam] } }).select('name logo location ballType createdBy');
  const teamOut = (id) => {
    const t = teams.find((x) => sid(x._id) === sid(id));
    if (t) return { id: sid(t._id), name: t.name, logo: t.logo, location: t.location, ballType: t.ballType };
    const isAway = sid(id) === sid(match.awayTeam);
    const parsedName = isAway
      ? (match.name?.includes(' vs ') ? match.name.split(' vs ')[1]?.trim() : 'Guest Opponent')
      : (match.name?.includes(' vs ') ? match.name.split(' vs ')[0]?.trim() : 'Home Team');
    return { id: sid(id), name: parsedName || 'Opponent', logo: '', isGuest: isAway };
  };
  const [resolvedXI, features] = await Promise.all([
    resolveMatchXI(match),
    getFeatureFlags(),
  ]);
  let effectiveFixedXI;
  if (match.approvalStatus === 'pending' || match.approvalStatus === 'accepted') {
    effectiveFixedXI = true;
  } else if (match.status === 'scheduled' || match.status === 'pending') {
    if (user && String(match.createdBy) === String(user._id)) {
      effectiveFixedXI = resolveEffectiveFixedXI(user, features);
    } else if (match.createdBy) {
      const creator = await User.findById(match.createdBy).select('role fixedXI fixedXICustom fixedXISetByAdmin').lean();
      effectiveFixedXI = resolveEffectiveFixedXI(creator, features);
    } else {
      effectiveFixedXI = (features.defaultPlayingXiMode || DEFAULT_FEATURE_FLAGS.defaultPlayingXiMode) === 'fixed';
    }
  } else {
    effectiveFixedXI = match.fixedXI !== false;
  }

  const names = playerNames(match, resolvedXI);
  const innings = await Innings.find({ match: match._id }).sort({ number: 1 });
  const views = [];
  for (const inn of innings) {
    const { state } = await loadState(match, inn, resolvedXI);
    views.push(inningsView(inn, state, names));
  }
  const scorecard = (match.status === 'completed' || match.status === 'abandoned') ? await Scorecard.findOne({ match: match._id }).lean() : null;
  const tournamentDoc = match.tournament ? await Tournament.findById(match.tournament).select('name code format organizer').lean() : null;
  const plain = match.toObject();
  const xiOut = (list) => list.map((p) => ({ id: sid(p.player), name: p.name, role: p.role, jerseyNumber: p.jerseyNumber, guest: !!p.guest }));
  const teamDoc = (id) => teams.find((x) => sid(x._id) === sid(id));
  const awayTeamDoc = teamDoc(match.awayTeam);
  const canRespondApproval = Boolean(
    match.status === 'pending' &&
    user &&
    user.role !== 'viewer' &&
    (
      user.role === 'superadmin' ||
      user.role === 'admin' ||
      (awayTeamDoc?.createdBy && String(awayTeamDoc.createdBy) === String(user._id) && String(match.createdBy) !== String(user._id))
    )
  );
  const legalBallsBowled = views.reduce((sum, v) => sum + (v.state?.legalBalls || 0), 0);
  return {
    match: {
      id: sid(match._id),
      name: match.name,
      format: match.format,
      overs: match.overs,
      date: match.date,
      venue: match.venue,
      status: match.status,
      approvalStatus: match.approvalStatus || 'none',
      approvalRespondedAt: match.approvalRespondedAt || null,
      fixedXI: effectiveFixedXI,
      allowUserPlayingXiSetting: Boolean(features.allowUserPlayingXiSetting),
      openSquadEnabled: !effectiveFixedXI,
      tournament: match.tournament ? sid(match.tournament) : null,
      tournamentName: tournamentDoc?.name || null,
      tournamentCode: tournamentDoc?.code || null,
      tournamentRound: match.tournamentRound || null,
      ground: match.ground || null,
      currentInnings: match.currentInnings,
      tieBreaker: match.tieBreaker,
      homeTeam: teamOut(match.homeTeam),
      awayTeam: teamOut(match.awayTeam),
      toss: { winner: sid(match.toss.winner), decision: match.toss.decision },
      xi: { home: xiOut(resolvedXI.home), away: xiOut(resolvedXI.away) },
      result: (match.status === 'completed' || match.status === 'abandoned') ? { ...plain.result, winner: plain.result?.winner ? sid(plain.result.winner) : null } : null,
      playerOfMatch: match.status === 'completed' && plain.playerOfMatch ? { ...plain.playerOfMatch, team: sid(plain.playerOfMatch.team) } : null,
      completedAt: match.completedAt,
      createdAt: match.createdAt,
    },
    innings: views,
    scorecard: scorecard ? { innings: scorecard.innings, result: scorecard.result, playerOfMatch: scorecard.playerOfMatch } : null,
    canManage: canManageMatch(user, match, teamDoc(match.homeTeam), awayTeamDoc, tournamentDoc),
    canDelete: canDeleteMatch(user, match, teamDoc(match.homeTeam), awayTeamDoc, tournamentDoc, features, legalBallsBowled),
    canRespondApproval,
    // true when the signed-in user owns that team, so new players can be saved into it
    canEditTeams: { home: !!teamDoc(match.homeTeam) && canManageTeam(user, teamDoc(match.homeTeam)), away: !!teamDoc(match.awayTeam) && canManageTeam(user, teamDoc(match.awayTeam)) },
  };
}
