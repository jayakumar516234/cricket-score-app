import express from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { Tournament } from '../models/Tournament.js';
import { Match } from '../models/Match.js';
import { Team, generateTeamCode } from '../models/Team.js';
import { User } from '../models/User.js';
import { Innings } from '../models/Innings.js';
import { Delivery } from '../models/Delivery.js';
import { Scorecard } from '../models/Scorecard.js';
import { Player, PLAYER_ROLES } from '../models/Player.js';
import { requireAuth, optionalAuth, publicUser, signToken, resolveUserSubscription, evaluateTournamentQuota } from '../middleware/auth.js';
import { getFeatureFlags, resolveUserTournamentFormats } from '../models/AppConfig.js';
import { HttpError, wrap, parse, sid, escapeRegex } from '../utils/http.js';
import { canManageMatch, canDeleteTournament } from '../utils/permissions.js';
import { computePointsTable } from '../utils/standings.js';
import { syncActiveMatchesPlayerNames } from './teams.js';
import { getMonthlyUsage } from './subscriptions.js';

const router = express.Router();

const oid = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid ID');

function assertValidOid(id, message = 'Resource not found') {
  if (!mongoose.Types.ObjectId.isValid(id)) throw new HttpError(404, message);
}

const createTournamentSchema = z.object({
  name: z.string().trim().min(3, 'Tournament name must have at least 3 characters').max(120),
  description: z.string().trim().max(500).optional().default(''),
  venue: z.string().trim().max(100).optional().default(''),
  grounds: z.array(z.string().trim().min(1)).optional().default(['Ground 1', 'Ground 2']),
  format: z.enum(['knockout', 'league', 'flexible']).optional(),
  pointsConfig: z.object({
    winPoints: z.coerce.number().int().min(1).max(10).optional(),
    tiePoints: z.coerce.number().int().min(0).max(5).optional(),
    lossPoints: z.coerce.number().int().min(0).max(5).optional(),
    qualifiersCount: z.coerce.number().int().min(1).max(16).optional(),
  }).optional(),
  teamMode: z.enum(['fixed', 'open']).optional().default('fixed'),
  maxTeams: z.coerce.number().int().min(2).max(128).optional().default(16),
  defaultOvers: z.coerce.number().int().min(1).max(50).optional().default(8),
  visibility: z.enum(['public', 'invited']).optional().default('public'),
  startDate: z.string().nullable().optional().refine((v) => !v || !Number.isNaN(Date.parse(v)), 'Invalid start date'),
  endDate: z.string().nullable().optional().refine((v) => !v || !Number.isNaN(Date.parse(v)), 'Invalid end date'),
  rules: z.string().trim().max(1000).optional().default(''),
});

const updateTeamStatusSchema = z.object({
  status: z.enum(['approved', 'eliminated', 'winner', 'pending']),
});

const addTeamSchema = z.object({
  teamId: oid.optional(),
  teamCode: z.string().trim().optional(),
  isGuest: z.boolean().optional(),
  name: z.string().trim().min(2).max(60).optional(),
  location: z.string().trim().max(80).optional(),
  contact: z.string().trim().max(100).optional(),
  players: z.array(z.object({
    name: z.string().trim().max(60).optional().default(''),
    role: z.string().optional().default('Batsman'),
  })).optional(),
});

const joinTournamentSchema = z.object({
  tournamentCode: z.string().trim().min(3, 'Tournament code is required'),
});

const awardByeSchema = z.object({
  teamId: oid,
  round: z.string().trim().optional().default('Round 1'),
  reason: z.string().trim().max(120).optional().default('Bye advancement to next round'),
});

const createMatchSchema = z.object({
  homeTeam: oid,
  awayTeam: oid,
  round: z.string().trim().optional().default('Round 1'),
  ground: z.string().trim().optional().default('Ground 1'),
  overs: z.coerce.number().int().min(1).max(50).optional(),
  date: z.string().optional().refine((v) => !v || !Number.isNaN(Date.parse(v)), 'Invalid date'),
  venue: z.string().trim().max(100).optional().default(''),
});

const addScorerSchema = z.object({
  name: z.string().trim().min(2, 'Scorer name is required'),
  pin: z.string().trim().min(4, 'PIN must be 4 digits').max(6),
  ground: z.string().trim().optional().default('Ground 1'),
});

const scorerLoginSchema = z.object({
  tournamentCode: z.string().trim().min(3, 'Tournament code is required'),
  pin: z.string().trim().min(4, 'PIN is required'),
});

const TOURNAMENT_SQUAD_SIZE = 15;

function normalizePlayerRole(role, idx) {
  const map = {
    batsman: 'Batsman',
    bowler: 'Bowler',
    allrounder: 'All-rounder',
    'all-rounder': 'All-rounder',
    wicketkeeper: 'Wicket Keeper',
    'wicket keeper': 'Wicket Keeper',
  };
  if (role) {
    const mapped = map[String(role).trim().toLowerCase()];
    if (mapped) return mapped;
    if (PLAYER_ROLES.includes(role)) return role;
  }
  if (idx < 6) return 'Batsman';
  if (idx === 6) return 'Wicket Keeper';
  if (idx < 10) return 'All-rounder';
  return 'Bowler';
}

async function buildUniqueTournamentTeamName(baseName, tournamentCode, excludeId = null) {
  const queryFor = (candidate) => {
    const q = { name: candidate };
    if (excludeId) q._id = { $ne: excludeId };
    return Team.findOne(q).collation({ locale: 'en', strength: 2 }).select('_id');
  };
  if (!(await queryFor(baseName))) return baseName;
  const codeCandidate = `${baseName.slice(0, 48)} (${tournamentCode})`;
  if (!(await queryFor(codeCandidate))) return codeCandidate;
  let suffix = 2;
  while (true) {
    const candidate = `${baseName.slice(0, 44)} (${tournamentCode}-${suffix++})`;
    if (!(await queryFor(candidate))) return candidate;
  }
}

// Helper to check tournament organizer permissions (works with both populated and unpopulated organizer)
function canManageTournament(user, tournament) {
  if (!user) return false;
  if (user.role === 'superadmin' || user.role === 'admin') return true;
  const orgId = tournament?.organizer?._id || tournament?.organizer;
  return Boolean(orgId && String(orgId) === String(user._id));
}

// ========================
// 1. List Tournaments
// ========================
router.get('/', optionalAuth, wrap(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.search) {
    const rx = new RegExp(escapeRegex(String(req.query.search)), 'i');
    filter.$or = [{ name: rx }, { code: rx }, { venue: rx }];
  }

  const tournaments = await Tournament.find(filter)
    .populate('organizer', 'name username role')
    .sort({ createdAt: -1 })
    .limit(100);

  let myInvitations = [];
  let myTeamIds = [];
  let myTournamentCount = 0;
  let myMonthlyTournamentCount = 0;
  let maxTournaments = 2;
  let unlimitedTournaments = false;
  let requiresTournamentPlan = false;
  let tournamentQuota = null;
  let subscriptionEnabled = false;
  const features = await getFeatureFlags();
  subscriptionEnabled = Boolean(features.subscriptionEnabled);
  if (req.user) {
    myTournamentCount = await Tournament.countDocuments({ organizer: req.user._id });
    if (subscriptionEnabled && req.user.role !== 'superadmin' && req.user.role !== 'admin') {
      const [sub, usage] = [resolveUserSubscription(req.user, features), await getMonthlyUsage(req.user._id)];
      myMonthlyTournamentCount = usage.yearlyFreeTournamentsUsed;
      tournamentQuota = evaluateTournamentQuota(sub, usage.yearlyFreeTournamentsUsed, features, usage.nextFreeTournamentAt);
      maxTournaments = tournamentQuota.freeLimit;
      unlimitedTournaments = tournamentQuota.unlimited;
      requiresTournamentPlan = !tournamentQuota.allowed;
    }
    const myTeams = await Team.find({ createdBy: req.user._id }).select('_id name code');
    myTeamIds = myTeams.map((t) => String(t._id));
    if (myTeamIds.length > 0) {
      const invitedTournaments = await Tournament.find({
        'teams.team': { $in: myTeamIds },
        'teams.status': 'pending',
      }).populate('organizer', 'name username');

      for (const t of invitedTournaments) {
        const pendingEntries = t.teams.filter(
          (tm) => myTeamIds.some((id) => String(id) === String(tm.team)) && tm.status === 'pending'
        );
        for (const entry of pendingEntries) {
          const tmDoc = myTeams.find((tm) => String(tm._id) === String(entry.team));
          myInvitations.push({
            tournamentId: sid(t._id),
            tournamentName: t.name,
            tournamentCode: t.code,
            venue: t.venue,
            defaultOvers: t.defaultOvers,
            organizerName: t.organizer?.name || 'Tournament Admin',
            teamId: sid(entry.team),
            teamName: tmDoc ? tmDoc.name : entry.name,
            joinedAt: entry.joinedAt,
          });
        }
      }
    }
  }

  const isSuperOrAdmin = Boolean(req.user && (req.user.role === 'superadmin' || req.user.role === 'admin'));
  const allowPublicTournaments = Boolean(features.allowPublicTournaments);

  // Filter visibility: when Open/Public tournaments are OFF in Super Admin (or for 'invited' tournaments),
  // only show tournaments organized by or involving the user's teams.
  const visibleTournaments = tournaments.filter((t) => {
    if (isSuperOrAdmin) return true;
    const isInvitedOnly = t.visibility === 'invited' || !allowPublicTournaments;
    if (isInvitedOnly) {
      if (!req.user) return false;
      const isOrganizer = String(t.organizer?._id || t.organizer) === String(req.user._id);
      if (isOrganizer) return true;
      const hasTeam = t.teams.some((entry) => myTeamIds.includes(String(entry.team)));
      return hasTeam;
    }
    return true; // public when allowPublicTournaments is enabled
  });

  // Sort user's own created tournaments at the top
  if (req.user) {
    const uid = String(req.user._id);
    visibleTournaments.sort((a, b) => {
      const aOwn = String(a.organizer?._id || a.organizer) === uid ? 1 : 0;
      const bOwn = String(b.organizer?._id || b.organizer) === uid ? 1 : 0;
      if (aOwn !== bOwn) return bOwn - aOwn;
      return new Date(b.createdAt) - new Date(a.createdAt);
    });
  }

  res.json({
    tournaments: visibleTournaments.map((t) => ({
      id: sid(t._id),
      name: t.name,
      code: t.code,
      venue: t.venue,
      grounds: t.grounds,
      format: t.format,
      teamMode: t.teamMode || 'fixed',
      maxTeams: t.maxTeams,
      teamCount: t.teams.length,
      defaultOvers: t.defaultOvers,
      visibility: t.visibility || 'public',
      startDate: t.startDate,
      endDate: t.endDate,
      status: t.status,
      winningTeam: t.winningTeam ? sid(t.winningTeam) : null,
      winningTeamName: t.winningTeamName || t.teams.find((tm) => tm.status === 'winner')?.name || '',
      organizerName: t.organizer?.name || 'Tournament Admin',
      isOrganizer: Boolean(req.user && String(t.organizer?._id || t.organizer) === String(req.user._id)),
      canDelete: req.user ? canDeleteTournament(req.user, t, features) : false,
      createdAt: t.createdAt,
    })),
    myInvitations,
    myTournamentCount,
    myMonthlyTournamentCount,
    maxTournaments,
    unlimitedTournaments,
    subscriptionEnabled,
    requiresTournamentPlan,
    tournamentQuota,
    tournamentCredits: Number(req.user?.tournamentCredits || 0),
    canCreateTournament: Boolean(
      req.user &&
      req.user.role !== 'viewer' &&
      (isSuperOrAdmin ||
        (subscriptionEnabled
          ? !requiresTournamentPlan
          : myTournamentCount < maxTournaments))
    ),
    allowedTournamentFormats: resolveUserTournamentFormats(req.user, features).allowed,
  });
}));

// ========================
// 2. Create Tournament
// ========================
router.post('/', requireAuth, wrap(async (req, res) => {
  if (req.user?.role === 'viewer') throw new HttpError(403, 'Viewers cannot create tournaments');
  const isSuperOrAdmin = req.user.role === 'superadmin' || req.user.role === 'admin';
  const features = await getFeatureFlags();
  let shouldConsumeTournamentCredit = false;
  if (!isSuperOrAdmin) {
    if (features.subscriptionEnabled) {
      const [usage, sub] = [await getMonthlyUsage(req.user._id), resolveUserSubscription(req.user, features)];
      const quota = evaluateTournamentQuota(sub, usage.yearlyFreeTournamentsUsed, features, usage.nextFreeTournamentAt);
      if (!quota.allowed) {
        throw new HttpError(
          403,
          `Your yearly free tournament is already used. Buy a Single Tournament (₹50) or 12 Tournaments Pack (₹500), or subscribe to Monthly Unlimited!`
        );
      }
      shouldConsumeTournamentCredit = quota.consumesCredit;
    } else {
      const existingCount = await Tournament.countDocuments({ organizer: req.user._id });
      if (existingCount >= 2) {
        throw new HttpError(403, 'Maximum 2 tournaments allowed per account');
      }
    }
  }
  const d = parse(createTournamentSchema, req.body);
  const { allowed: allowedFormats } = resolveUserTournamentFormats(req.user, features);
  const chosenFormat = d.format || allowedFormats[0] || 'knockout';
  if (!allowedFormats.includes(chosenFormat)) {
    throw new HttpError(403, 'Selected tournament format is not enabled for your account');
  }
  const code = await Tournament.generateCode();

  if (shouldConsumeTournamentCredit) {
    const deducted = await User.findOneAndUpdate(
      { _id: req.user._id, tournamentCredits: { $gte: 1 } },
      { $inc: { tournamentCredits: -1 } },
      { new: true }
    );
    if (!deducted) {
      throw new HttpError(403, 'No tournament credits remaining. Please purchase a tournament pack or upgrade.');
    }
  }

  let tournament;
  try {
    tournament = await Tournament.create({
      name: d.name,
      code,
      description: d.description,
      venue: d.venue,
      grounds: d.grounds && d.grounds.length > 0 ? d.grounds : ['Ground 1', 'Ground 2'],
      format: chosenFormat,
      ...(d.pointsConfig ? {
        pointsConfig: {
          winPoints: d.pointsConfig.winPoints ?? 2,
          tiePoints: d.pointsConfig.tiePoints ?? 1,
          lossPoints: d.pointsConfig.lossPoints ?? 0,
          qualifiersCount: d.pointsConfig.qualifiersCount ?? 4,
        },
      } : {}),
      teamMode: d.teamMode || 'fixed',
      maxTeams: d.teamMode === 'open' ? 128 : d.maxTeams,
      defaultOvers: d.defaultOvers,
      visibility: !isSuperOrAdmin && !features.allowPublicTournaments ? 'invited' : (d.visibility || 'invited'),
      usedCredit: Boolean(shouldConsumeTournamentCredit),
      startDate: d.startDate && !Number.isNaN(Date.parse(d.startDate)) ? new Date(d.startDate) : undefined,
      endDate: d.endDate && !Number.isNaN(Date.parse(d.endDate)) ? new Date(d.endDate) : undefined,
      rules: d.rules,
      organizer: req.user._id,
      scorers: [
        { name: 'Ground 1 Scorer', pin: '1111', ground: 'Ground 1' },
        { name: 'Ground 2 Scorer', pin: '2222', ground: 'Ground 2' },
      ],
    });
  } catch (err) {
    if (shouldConsumeTournamentCredit) {
      await User.findByIdAndUpdate(req.user._id, { $inc: { tournamentCredits: 1 } }).catch(() => {});
    }
    throw err;
  }

  res.status(201).json({
    message: 'Tournament created successfully',
    tournament: {
      id: sid(tournament._id),
      name: tournament.name,
      code: tournament.code,
      format: tournament.format,
      teamMode: tournament.teamMode || 'fixed',
      maxTeams: tournament.maxTeams,
      defaultOvers: tournament.defaultOvers,
      grounds: tournament.grounds,
      status: tournament.status,
    },
  });
}));

// ========================
// 3. Quick Scorer Login
// ========================
router.post('/scorer-login', wrap(async (req, res) => {
  const { tournamentCode, pin } = parse(scorerLoginSchema, req.body);
  const tournament = await Tournament.findOne({ code: tournamentCode.toUpperCase() });
  if (!tournament) throw new HttpError(404, 'Tournament not found with this code');

  const scorer = tournament.scorers.find((s) => s.pin === pin);
  if (!scorer) throw new HttpError(401, 'Invalid Scorer PIN for this tournament');

  // Find or create a lightweight user for this scorer
  const username = `scorer_${tournament.code.toLowerCase()}_${pin}`.replace(/[^a-z0-9_]/g, '');
  let user = await User.findOne({ username });
  if (!user) {
    const passwordHash = await bcrypt.hash(crypto.randomBytes(16).toString('hex'), 10);
    user = await User.create({
      name: `${scorer.name} (${tournament.name})`,
      username,
      passwordHash,
      role: 'scorer',
      tournamentId: tournament._id,
      active: true,
    });
  } else {
    user.tournamentId = tournament._id;
    await user.save();
  }

  const token = signToken(user, null);
  res.json({
    token,
    user: publicUser(user),
    tournament: {
      id: sid(tournament._id),
      name: tournament.name,
      code: tournament.code,
      ground: scorer.ground,
    },
    message: `Signed in as ${scorer.name} for ${tournament.name}`,
  });
}));

// ========================
// 3.5 Direct Join via Tournament Code is disabled (Organizer sends invite using Team Code)
// ========================
router.post('/join', requireAuth, wrap(async () => {
  throw new HttpError(403, 'Direct join via tournament code is disabled. Ask the tournament organizer to invite your team using your Team Code.');
}));

// ========================
// 3.6 Get pending tournament invitations count (for Navbar badge)
// ========================
router.get('/pending-join-count', requireAuth, wrap(async (req, res) => {
  let count = 0;

  // Count tournament invitations for teams owned by req.user where spot confirmation is pending
  const myTeams = await Team.find({ createdBy: req.user._id }).select('_id');
  const myTeamIds = myTeams.map((t) => t._id);
  if (myTeamIds.length > 0) {
    const invitedTournaments = await Tournament.find({
      'teams.team': { $in: myTeamIds },
      'teams.status': 'pending',
    }).select('teams');
    for (const t of invitedTournaments) {
      count += t.teams.filter((tm) => myTeamIds.some((id) => String(id) === String(tm.team)) && tm.status === 'pending').length;
    }
  }

  res.json({ count });
}));

// ========================
// 4. Get Tournament By Code
// ========================
router.get('/code/:code', wrap(async (req, res) => {
  const tournament = await Tournament.findOne({ code: req.params.code.toUpperCase() })
    .populate('organizer', 'name username');
  if (!tournament) throw new HttpError(404, 'Tournament not found');
  res.json({
    id: sid(tournament._id),
    name: tournament.name,
    code: tournament.code,
    venue: tournament.venue,
    format: tournament.format,
    maxTeams: tournament.maxTeams,
    teamCount: tournament.teams.length,
    defaultOvers: tournament.defaultOvers,
    status: tournament.status,
  });
}));

// ========================
// 4.5 Public Read-Only Tournament Scores View (no login required, for shared links & tournament code)
// ========================
router.get('/public/:codeOrId', wrap(async (req, res) => {
  const raw = String(req.params.codeOrId || '').trim();
  if (!raw) throw new HttpError(404, 'Tournament not found');

  const or = [{ code: raw.toUpperCase() }];
  if (mongoose.Types.ObjectId.isValid(raw)) {
    or.push({ _id: raw });
  }

  const tournament = await Tournament.findOne({ $or: or })
    .populate('organizer', 'name')
    .populate('teams.team', 'name logo');
  if (!tournament) throw new HttpError(404, 'Tournament not found');

  const matches = await Match.find({ tournament: tournament._id })
    .populate('homeTeam', 'name logo')
    .populate('awayTeam', 'name logo')
    .sort({ createdAt: 1 });

  const matchIds = matches.map((m) => m._id);
  const innings = matchIds.length
    ? await Innings.find({ match: { $in: matchIds } }).sort({ number: 1 })
    : [];

  const formattedMatches = matches.map((m) => {
    const inn = innings.filter((i) => String(i.match) === String(m._id));
    return {
      id: sid(m._id),
      name: m.name,
      format: m.format,
      overs: m.overs,
      ground: m.ground || 'Ground 1',
      round: m.tournamentRound || 'Round 1',
      date: m.date,
      status: m.status,
      homeTeam: { id: sid(m.homeTeam?._id), name: m.homeTeam?.name || 'Team 1', logo: m.homeTeam?.logo },
      awayTeam: { id: sid(m.awayTeam?._id), name: m.awayTeam?.name || 'Team 2', logo: m.awayTeam?.logo },
      scores: inn.map((i) => ({
        team: sid(i.battingTeam),
        runs: i.summary.runs,
        wickets: i.summary.wickets,
        overs: `${Math.floor(i.summary.legalBalls / 6)}.${i.summary.legalBalls % 6}`,
      })),
      resultSummary: m.status === 'completed' ? m.result?.summary : null,
      isBye: m.isBye || false,
    };
  });

  const winnerEntry = tournament.teams.find((t) => t.status === 'winner');
  const wtId = tournament.winningTeam || winnerEntry?.team?._id || winnerEntry?.team;
  const wtName = tournament.winningTeamName || winnerEntry?.name || winnerEntry?.team?.name;
  const standings = tournament.format === 'league' ? computePointsTable({ tournament, matches, innings }) : [];

  res.json({
    tournament: {
      id: sid(tournament._id),
      name: tournament.name,
      code: tournament.code,
      venue: tournament.venue,
      grounds: tournament.grounds,
      format: tournament.format,
      pointsConfig: tournament.pointsConfig || { winPoints: 2, tiePoints: 1, lossPoints: 0, qualifiersCount: 4, adjustments: [] },
      teamMode: tournament.teamMode || 'fixed',
      defaultOvers: tournament.defaultOvers,
      status: tournament.status,
      organizerName: tournament.organizer?.name || 'Organizer',
      winningTeam: wtId ? { id: sid(wtId), name: wtName || 'Winner' } : null,
      teamCount: tournament.teams.filter((t) => t.status !== 'pending').length,
      teams: tournament.teams
        .filter((t) => t.status !== 'pending')
        .map((t) => ({
          id: sid(t.team?._id || t.team),
          name: t.name || t.team?.name,
          logo: t.team?.logo,
          status: t.status,
        })),
    },
    standings,
    matches: formattedMatches,
    liveMatches: formattedMatches.filter((m) => m.status === 'live'),
    upcomingMatches: formattedMatches.filter((m) => m.status === 'scheduled'),
    completedMatches: formattedMatches.filter((m) => m.status === 'completed'),
  });
}));

// ========================
// 5. Get Tournament Detail
// ========================
router.get('/:id', optionalAuth, wrap(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) throw new HttpError(404, 'Tournament not found');
  const tournament = await Tournament.findById(req.params.id)
    .populate('organizer', 'name username role')
    .populate('teams.team', 'name logo code city location isGuest description');
  if (!tournament) throw new HttpError(404, 'Tournament not found');

  const isOrganizer = req.user ? canManageTournament(req.user, tournament) : false;
  if (tournament.visibility === 'invited' && !isOrganizer) {
    let hasTeam = false;
    if (req.user) {
      const myOwned = await Team.find({ createdBy: req.user._id }).select('_id').lean();
      const myIds = new Set(myOwned.map((t) => String(t._id)));
      hasTeam = tournament.teams.some((t) => myIds.has(String(t.team?._id || t.team)));
    }
    if (!hasTeam) throw new HttpError(403, 'This is an invited-only tournament');
  }

  // Fetch all matches for this tournament
  const matches = await Match.find({ tournament: tournament._id })
    .populate('homeTeam', 'name logo')
    .populate('awayTeam', 'name logo')
    .sort({ createdAt: 1 });

  // Innings for these matches
  const matchIds = matches.map((m) => m._id);
  const innings = await Innings.find({ match: { $in: matchIds } }).sort({ number: 1 });

  const formattedMatches = matches.map((m) => {
    const inn = innings.filter((i) => String(i.match) === String(m._id));
    return {
      id: sid(m._id),
      name: m.name,
      format: m.format,
      overs: m.overs,
      ground: m.ground || 'Ground 1',
      round: m.tournamentRound || 'Round 1',
      date: m.date,
      status: m.status,
      homeTeam: { id: sid(m.homeTeam?._id), name: m.homeTeam?.name || 'Team 1', logo: m.homeTeam?.logo },
      awayTeam: { id: sid(m.awayTeam?._id), name: m.awayTeam?.name || 'Team 2', logo: m.awayTeam?.logo },
      scores: inn.map((i) => ({
        team: sid(i.battingTeam),
        runs: i.summary.runs,
        wickets: i.summary.wickets,
        overs: `${Math.floor(i.summary.legalBalls / 6)}.${i.summary.legalBalls % 6}`,
      })),
      resultSummary: m.status === 'completed' ? m.result?.summary : null,
      winnerId: m.status === 'completed' && m.result?.winner ? sid(m.result.winner) : null,
      isBye: m.isBye || false,
      canManage: req.user ? canManageMatch(req.user, m, null, null, tournament) : false,
    };
  });

  const liveMatches = formattedMatches.filter((m) => m.status === 'live');
  const upcomingMatches = formattedMatches.filter((m) => m.status === 'scheduled');
  const completedMatches = formattedMatches.filter((m) => m.status === 'completed');
  const standings = tournament.format === 'league' ? computePointsTable({ tournament, matches, innings }) : [];
  const features = req.user ? await getFeatureFlags() : null;
  const allowedTournamentFormats = req.user ? resolveUserTournamentFormats(req.user, features).allowed : ['knockout', 'league', 'flexible'];

  // Check if req.user owns any team in this tournament
  let myTeamsInTournament = [];
  let myOwnTeams = []; // organizer's own teams NOT yet in tournament
  if (req.user) {
    const myOwnedTeams = await Team.find({ createdBy: req.user._id, isGuest: { $ne: true } })
      .select('_id name code logo location')
      .sort({ createdAt: -1 });
    const myOwnedIds = myOwnedTeams.map((t) => String(t._id));
    const tournamentTeamIds = new Set(tournament.teams.map((t) => String(t.team?._id || t.team)));

    myTeamsInTournament = tournament.teams
      .filter((t) => myOwnedIds.includes(String(t.team?._id || t.team)))
      .map((t) => ({
        id: sid(t.team?._id || t.team),
        name: t.name || t.team?.name,
        status: t.status,
        canConfirmSpot: t.status === 'pending',
      }));

    // For organizer: return their own teams not yet added to this tournament
    if (canManageTournament(req.user, tournament)) {
      myOwnTeams = myOwnedTeams
        .filter((t) => !tournamentTeamIds.has(String(t._id)))
        .map((t) => ({
          id: sid(t._id),
          name: t.name,
          code: t.code,
          logo: t.logo,
          location: t.location || '',
        }));
    }
  }

  res.json({
    tournament: {
      id: sid(tournament._id),
      name: tournament.name,
      code: tournament.code,
      description: tournament.description,
      venue: tournament.venue,
      grounds: tournament.grounds,
      format: tournament.format,
      pointsConfig: {
        winPoints: tournament.pointsConfig?.winPoints ?? 2,
        tiePoints: tournament.pointsConfig?.tiePoints ?? 1,
        lossPoints: tournament.pointsConfig?.lossPoints ?? 0,
        qualifiersCount: tournament.pointsConfig?.qualifiersCount ?? 4,
        adjustments: (tournament.pointsConfig?.adjustments || []).map((a) => ({
          teamId: sid(a.team),
          points: Number(a.points) || 0,
          reason: a.reason || '',
        })),
      },
      teamMode: tournament.teamMode || 'fixed',
      maxTeams: tournament.maxTeams,
      defaultOvers: tournament.defaultOvers,
      visibility: tournament.visibility || 'public',
      startDate: tournament.startDate,
      endDate: tournament.endDate,
      status: tournament.status,
      rules: tournament.rules,
      winningTeam: (() => {
        const winnerEntry = tournament.teams.find((t) => t.status === 'winner');
        const wtId = tournament.winningTeam || winnerEntry?.team?._id || winnerEntry?.team;
        const wtName = tournament.winningTeamName || winnerEntry?.name || winnerEntry?.team?.name;
        return wtId ? { id: sid(wtId), name: wtName || 'Winner' } : null;
      })(),
      organizer: {
        id: sid(tournament.organizer?._id),
        name: tournament.organizer?.name || 'Organizer',
      },
      teams: tournament.teams.map((t) => ({
        id: sid(t.team?._id),
        name: t.name || t.team?.name,
        logo: t.team?.logo,
        code: t.team?.code,
        status: t.status,
        seed: t.seed,
        location: t.team?.location || t.team?.city || '',
        isGuest: Boolean(t.team?.isGuest),
        contact: t.team?.description || '',
      })),
      byes: tournament.byes.map((b) => ({
        teamId: sid(b.team),
        teamName: b.teamName,
        round: b.round,
        reason: b.reason,
      })),
      scorers: isOrganizer
        ? tournament.scorers.map((s) => ({
            name: s.name,
            pin: s.pin,
            ground: s.ground,
          }))
        : [],
    },
    matches: formattedMatches,
    standings,
    liveMatches,
    upcomingMatches,
    completedMatches,
    isOrganizer,
    canDelete: req.user ? canDeleteTournament(req.user, tournament, features) : false,
    allowedTournamentFormats,
    myTeamsInTournament,
    myOwnTeams, // Organizer's own teams not yet in tournament (for quick-add)
  });
}));

// ========================
// 6. Add Team to Tournament (Registered Team Code OR Guest Team)
// ========================
router.post('/:id/teams', requireAuth, wrap(async (req, res) => {
  assertValidOid(req.params.id, 'Tournament not found');
  const tournament = await Tournament.findById(req.params.id);
  if (!tournament) throw new HttpError(404, 'Tournament not found');
  if (!canManageTournament(req.user, tournament)) {
    throw new HttpError(403, 'Only tournament organizer can add or invite teams');
  }

  const isOpenMode = (tournament.teamMode || 'fixed') === 'open';
  const effectiveMax = isOpenMode ? 128 : tournament.maxTeams;
  if (tournament.teams.length >= effectiveMax) {
    throw new HttpError(400, isOpenMode
      ? 'Maximum 128 teams reached for this tournament.'
      : `Tournament is full (Maximum ${tournament.maxTeams} teams allowed). Please increase team limit or switch to Open mode.`);
  }

  const { teamId, teamCode, isGuest, name, location, contact, players } = parse(addTeamSchema, req.body);
  let team;
  let displayName = null;
  if (teamId) {
    team = await Team.findById(teamId);
  } else if (teamCode) {
    team = await Team.findOne({ code: teamCode.toUpperCase() });
  } else if (isGuest || name) {
    const baseName = (name || '').trim().replace(/\s+/g, ' ');
    if (baseName.length < 2) {
      throw new HttpError(400, 'Custom team name must have at least 2 characters');
    }

    const nameInThisTournament = tournament.teams.some(
      (t) => String(t.name || '').trim().toLowerCase() === baseName.toLowerCase()
    );
    if (nameInThisTournament) {
      throw new HttpError(400, `${baseName} is already registered in this tournament`);
    }

    const uniqueDbName = await buildUniqueTournamentTeamName(baseName, tournament.code);
    let code = generateTeamCode(true);
    while (await Team.findOne({ code })) {
      code = generateTeamCode(true);
    }

    team = await Team.create({
      name: uniqueDbName,
      code,
      location: location?.trim() || tournament.venue || '',
      description: contact ? `Contact: ${contact.trim()}` : 'Tournament Custom Team',
      createdBy: req.user._id,
      tournamentId: tournament._id,
      isGuest: true,
    });
    displayName = baseName;

    const inputPlayers = Array.isArray(players) ? players.slice(0, TOURNAMENT_SQUAD_SIZE) : [];
    const playerDocs = Array.from({ length: TOURNAMENT_SQUAD_SIZE }, (_, i) => {
      const p = inputPlayers[i];
      return {
        name: (p?.name || '').trim() || `Player ${i + 1}`,
        role: normalizePlayerRole(p?.role, i),
        team: team._id,
        jerseyNumber: i + 1,
      };
    });
    await Player.insertMany(playerDocs);
  }

  if (!team) throw new HttpError(404, 'Team not found. Please provide a valid Team Code or Custom Team Name.');

  // Ensure guest/custom teams always have 15 valid players ready
  if (team.isGuest) {
    const pCount = await Player.countDocuments({ team: team._id });
    if (pCount === 0) {
      const inputPlayers = Array.isArray(players) ? players.slice(0, TOURNAMENT_SQUAD_SIZE) : [];
      const playerDocs = Array.from({ length: TOURNAMENT_SQUAD_SIZE }, (_, i) => {
        const p = inputPlayers[i];
        return {
          name: (p?.name || '').trim() || `Player ${i + 1}`,
          role: normalizePlayerRole(p?.role, i),
          team: team._id,
          jerseyNumber: i + 1,
        };
      });
      await Player.insertMany(playerDocs);
    }
  }

  const alreadyJoined = tournament.teams.some((t) => String(t.team) === String(team._id));
  if (alreadyJoined) throw new HttpError(400, `${team.name} is already registered in this tournament`);

  const finalTeamName = displayName || team.name;
  const isOrganizerOwnTeam = String(team.createdBy) === String(req.user._id);
  // If registered team added via teamCode/teamId by organizer and NOT organizer's own team:
  // Set to 'pending' so team admin receives notification to confirm their spot!
  const initialStatus = (team.isGuest || isOrganizerOwnTeam) ? 'approved' : 'pending';

  tournament.teams.push({
    team: team._id,
    name: finalTeamName,
    seed: tournament.teams.length + 1,
    status: initialStatus,
  });

  await tournament.save();
  res.json({
    message: initialStatus === 'pending'
      ? `${finalTeamName} added! Notification sent to team admin to confirm spot.`
      : `${finalTeamName} ${team.isGuest ? '(Custom Team) ' : ''}added to tournament`,
    teamCount: tournament.teams.length,
    status: initialStatus,
    team: {
      id: sid(team._id),
      name: finalTeamName,
      code: team.code,
      location: team.location,
      status: initialStatus,
      isGuest: Boolean(team.isGuest),
    },
  });
}));

// ========================
// 6.1 Edit Team / Guest Team Details & Custom Squad in Tournament
// ========================
router.get('/:id/teams/:teamId/players', requireAuth, wrap(async (req, res) => {
  assertValidOid(req.params.id, 'Tournament not found');
  assertValidOid(req.params.teamId, 'Team not found');
  const tournament = await Tournament.findById(req.params.id);
  if (!tournament) throw new HttpError(404, 'Tournament not found');
  if (!canManageTournament(req.user, tournament)) {
    throw new HttpError(403, 'Only organizer can view tournament squad for editing');
  }

  const teamEntry = tournament.teams.find((t) => String(t.team) === String(req.params.teamId));
  if (!teamEntry) throw new HttpError(404, 'Team not part of this tournament');

  const teamDoc = await Team.findById(req.params.teamId).lean();
  const isCustomTeam = Boolean(teamDoc?.isGuest && String(teamDoc.tournamentId) === String(tournament._id));
  const players = await Player.find({ team: req.params.teamId }).sort({ createdAt: 1, _id: 1 }).lean();

  res.json({
    isGuest: isCustomTeam,
    players: players.map((p, idx) => ({
      id: sid(p._id),
      name: p.name,
      role: p.role || normalizePlayerRole('', idx),
    })),
  });
}));

router.put('/:id/teams/:teamId', requireAuth, wrap(async (req, res) => {
  assertValidOid(req.params.id, 'Tournament not found');
  assertValidOid(req.params.teamId, 'Team not found');
  const tournament = await Tournament.findById(req.params.id);
  if (!tournament) throw new HttpError(404, 'Tournament not found');
  if (!canManageTournament(req.user, tournament)) throw new HttpError(403, 'Only organizer can edit team details');

  const { name, location, contact, players } = req.body;
  const teamEntry = tournament.teams.find((t) => String(t.team) === String(req.params.teamId));
  if (!teamEntry) throw new HttpError(404, 'Team not part of this tournament');

  if (name && String(name).trim()) {
    teamEntry.name = String(name).trim();
  }

  const teamDoc = await Team.findById(req.params.teamId);
  if (teamDoc) {
    if (name && String(name).trim()) {
      teamDoc.name = await buildUniqueTournamentTeamName(String(name).trim(), tournament.code, teamDoc._id);
    }
    if (location !== undefined) teamDoc.location = String(location).trim();
    if (contact !== undefined) teamDoc.description = `Contact: ${String(contact).trim()}`;
    await teamDoc.save();
  }

  if (Array.isArray(players)) {
    const isCustomTeam = Boolean(teamDoc?.isGuest && String(teamDoc.tournamentId) === String(tournament._id));
    if (!isCustomTeam) {
      throw new HttpError(403, 'Only custom tournament teams can have their players edited here');
    }

    const cleaned = players.slice(0, TOURNAMENT_SQUAD_SIZE).map((p, i) => ({
      id: p?.id ? String(p.id) : null,
      name: String(p?.name || '').trim().replace(/\s+/g, ' '),
      role: normalizePlayerRole(p?.role, i),
    }));

    const seen = new Set();
    for (let i = 0; i < cleaned.length; i++) {
      if (!cleaned[i].name) {
        throw new HttpError(400, `Player ${i + 1} name cannot be empty`);
      }
      const key = cleaned[i].name.toLowerCase();
      if (seen.has(key)) {
        throw new HttpError(400, `Duplicate player name: "${cleaned[i].name}"`);
      }
      seen.add(key);
    }

    const existingPlayers = await Player.find({ team: teamDoc._id }).sort({ createdAt: 1, _id: 1 });
    const byId = new Map(existingPlayers.map((p) => [String(p._id), p]));

    for (let i = 0; i < cleaned.length; i++) {
      const entry = cleaned[i];
      const targetDoc = (entry.id && byId.get(entry.id)) || existingPlayers[i] || null;
      if (targetDoc) {
        targetDoc.name = entry.name;
        targetDoc.role = entry.role;
        targetDoc.jerseyNumber = i + 1;
        await targetDoc.save();
      } else {
        await Player.create({
          name: entry.name,
          role: entry.role,
          team: teamDoc._id,
          jerseyNumber: i + 1,
        });
      }
    }

    await syncActiveMatchesPlayerNames(teamDoc._id);
  }

  await tournament.save();
  res.json({
    message: 'Team details updated successfully',
    team: {
      id: sid(teamEntry.team),
      name: teamEntry.name,
      location: teamDoc?.location || '',
      isGuest: Boolean(teamDoc?.isGuest),
    },
  });
}));

// ========================
// 6.2 Confirm Tournament Spot (Team Admin)
// ========================
router.post('/:id/teams/:teamId/confirm-spot', requireAuth, wrap(async (req, res) => {
  assertValidOid(req.params.id, 'Tournament not found');
  assertValidOid(req.params.teamId, 'Team not found');
  const tournament = await Tournament.findById(req.params.id);
  if (!tournament) throw new HttpError(404, 'Tournament not found');

  const team = await Team.findById(req.params.teamId);
  if (!team) throw new HttpError(404, 'Team not found');

  const isOwner = String(team.createdBy) === String(req.user._id) || req.user.role === 'superadmin';
  if (!isOwner) throw new HttpError(403, 'Only the team admin can confirm this spot');

  const teamEntry = tournament.teams.find((t) => String(t.team) === String(team._id));
  if (!teamEntry) throw new HttpError(404, 'Team is not part of this tournament');

  if (teamEntry.status === 'approved') {
    return res.json({ message: 'Team spot is already confirmed!', status: 'approved' });
  }

  teamEntry.status = 'approved';
  await tournament.save();

  res.json({
    message: `Spot confirmed! ${team.name} is now officially registered in ${tournament.name}.`,
    status: 'approved',
    tournamentId: sid(tournament._id),
    teamId: sid(team._id),
  });
}));

// ========================
// 6.3 Decline Tournament Spot (Team Admin)
// ========================
router.post('/:id/teams/:teamId/decline-spot', requireAuth, wrap(async (req, res) => {
  assertValidOid(req.params.id, 'Tournament not found');
  assertValidOid(req.params.teamId, 'Team not found');
  const tournament = await Tournament.findById(req.params.id);
  if (!tournament) throw new HttpError(404, 'Tournament not found');

  const team = await Team.findById(req.params.teamId);
  if (!team) throw new HttpError(404, 'Team not found');

  const isOwner = String(team.createdBy) === String(req.user._id) || req.user.role === 'superadmin';
  if (!isOwner) throw new HttpError(403, 'Only the team admin can decline this spot');

  tournament.teams = tournament.teams.filter((t) => String(t.team) !== String(team._id));
  tournament.byes = tournament.byes.filter((b) => String(b.team) !== String(team._id));
  await tournament.save();

  res.json({
    message: `Tournament invitation for ${team.name} has been declined.`,
    tournamentId: sid(tournament._id),
  });
}));

// ========================
// 7. Remove Team from Tournament
// ========================
router.delete('/:id/teams/:teamId', requireAuth, wrap(async (req, res) => {
  assertValidOid(req.params.id, 'Tournament not found');
  assertValidOid(req.params.teamId, 'Team not found');
  const tournament = await Tournament.findById(req.params.id);
  if (!tournament) throw new HttpError(404, 'Tournament not found');
  if (!canManageTournament(req.user, tournament)) throw new HttpError(403, 'Only organizer can remove teams');

  tournament.teams = tournament.teams.filter((t) => String(t.team) !== String(req.params.teamId));
  tournament.byes = tournament.byes.filter((b) => String(b.team) !== String(req.params.teamId));
  await tournament.save();

  const teamDoc = await Team.findById(req.params.teamId);
  if (teamDoc && String(teamDoc.tournamentId) === String(tournament._id)) {
    const hasMatch = await Match.exists({ $or: [{ homeTeam: teamDoc._id }, { awayTeam: teamDoc._id }] });
    if (!hasMatch) {
      await Player.deleteMany({ team: teamDoc._id });
      await Team.deleteOne({ _id: teamDoc._id });
    }
  }

  res.json({ message: 'Team removed from tournament' });
}));

// ========================
// 7.1 Update Team Status (Eliminate / Reactivate / Mark Winner)
// ========================
const handleUpdateTeamStatus = wrap(async (req, res) => {
  assertValidOid(req.params.id, 'Tournament not found');
  assertValidOid(req.params.teamId, 'Team not found');
  const tournament = await Tournament.findById(req.params.id);
  if (!tournament) throw new HttpError(404, 'Tournament not found');
  if (!canManageTournament(req.user, tournament)) throw new HttpError(403, 'Only organizer can update team status');

  const { status } = parse(updateTeamStatusSchema, req.body);
  const teamEntry = tournament.teams.find((t) => String(t.team) === String(req.params.teamId));
  if (!teamEntry) throw new HttpError(404, 'Team not part of this tournament');

  if (status === 'winner') {
    throw new HttpError(400, 'Please mark the tournament status as Completed and select the Winning Team from Edit Tournament');
  }

  if (
    teamEntry.status === 'pending' &&
    status === 'approved' &&
    req.user.role !== 'superadmin' &&
    req.user.role !== 'admin'
  ) {
    throw new HttpError(400, 'Invited team must accept the tournament invitation first');
  }

  teamEntry.status = status;
  await tournament.save();

  res.json({
    message: `Team status updated to ${status}`,
    team: {
      id: sid(teamEntry.team),
      name: teamEntry.name,
      status: teamEntry.status,
    },
  });
});

router.patch('/:id/teams/:teamId/status', requireAuth, handleUpdateTeamStatus);
router.put('/:id/teams/:teamId/status', requireAuth, handleUpdateTeamStatus);

// ========================
// 8. Award / Remove Bye
// ========================
router.post('/:id/byes', requireAuth, wrap(async (req, res) => {
  assertValidOid(req.params.id, 'Tournament not found');
  const tournament = await Tournament.findById(req.params.id);
  if (!tournament) throw new HttpError(404, 'Tournament not found');
  if (!canManageTournament(req.user, tournament)) throw new HttpError(403, 'Only organizer can award Byes');

  const { teamId, round, reason } = parse(awardByeSchema, req.body);
  const teamInTrn = tournament.teams.find((t) => String(t.team) === String(teamId));
  if (!teamInTrn) throw new HttpError(404, 'Team not part of this tournament');

  // Check if bye already awarded
  const existing = tournament.byes.find((b) => String(b.team) === String(teamId) && b.round === round);
  if (existing) throw new HttpError(400, `Team already has a Bye for ${round}`);

  tournament.byes.push({
    team: teamInTrn.team,
    teamName: teamInTrn.name,
    round,
    reason,
  });

  await tournament.save();
  res.json({ message: `Bye awarded to ${teamInTrn.name} for ${round}`, byes: tournament.byes });
}));

router.delete('/:id/byes/:teamId', requireAuth, wrap(async (req, res) => {
  assertValidOid(req.params.id, 'Tournament not found');
  assertValidOid(req.params.teamId, 'Team not found');
  const tournament = await Tournament.findById(req.params.id);
  if (!tournament) throw new HttpError(404, 'Tournament not found');
  if (!canManageTournament(req.user, tournament)) throw new HttpError(403, 'Only organizer can remove Byes');

  tournament.byes = tournament.byes.filter((b) => String(b.team) !== String(req.params.teamId));
  await tournament.save();
  res.json({ message: 'Bye removed' });
}));

// ========================
// 9. Auto-Generate Knockout or Round-Robin League Fixtures
// ========================
router.post('/:id/generate-fixtures', requireAuth, wrap(async (req, res) => {
  assertValidOid(req.params.id, 'Tournament not found');
  const tournament = await Tournament.findById(req.params.id);
  if (!tournament) throw new HttpError(404, 'Tournament not found');
  if (!canManageTournament(req.user, tournament)) throw new HttpError(403, 'Only organizer can generate fixtures');

  const teams = tournament.teams.filter((t) => t.status !== 'pending' && t.status !== 'eliminated');
  if (teams.length < 2) throw new HttpError(400, 'At least 2 accepted active teams required to generate fixtures');

  const grounds = tournament.grounds.length > 0 ? tournament.grounds : ['Ground 1', 'Ground 2'];
  const createdMatches = [];
  const mode = req.body?.mode || (tournament.format === 'league' ? 'round_robin' : 'knockout');

  if (mode === 'round_robin') {
    for (let i = 0; i < teams.length; i++) {
      for (let j = i + 1; j < teams.length; j++) {
        const homeTeam = teams[i];
        const awayTeam = teams[j];
        const ground = grounds[createdMatches.length % grounds.length];
        const match = await Match.create({
          name: `${homeTeam.name} vs ${awayTeam.name}`,
          format: 'Custom',
          overs: tournament.defaultOvers || 8,
          homeTeam: homeTeam.team,
          awayTeam: awayTeam.team,
          toss: { winner: homeTeam.team, decision: 'bat' },
          status: 'scheduled',
          tournament: tournament._id,
          tournamentRound: 'League Stage',
          ground,
          venue: tournament.venue || ground,
          createdBy: req.user._id,
        });
        createdMatches.push(match);
      }
    }
    tournament.status = 'live';
    await tournament.save();

    return res.json({
      message: `Generated ${createdMatches.length} Round-Robin league fixtures`,
      matchesCount: createdMatches.length,
      byesCount: tournament.byes.length,
    });
  }

  // Teams with Round 1 Byes skip Round 1
  const round1ByeIds = new Set(tournament.byes.filter((b) => b.round === 'Round 1').map((b) => String(b.team)));
  const playingTeams = teams.filter((t) => !round1ByeIds.has(String(t.team)));

  // Pair up playing teams for Round 1
  for (let i = 0; i < playingTeams.length - 1; i += 2) {
    const homeTeam = playingTeams[i];
    const awayTeam = playingTeams[i + 1];
    const ground = grounds[Math.floor(i / 2) % grounds.length];

    const match = await Match.create({
      name: `${homeTeam.name} vs ${awayTeam.name}`,
      format: 'Custom',
      overs: tournament.defaultOvers || 8,
      homeTeam: homeTeam.team,
      awayTeam: awayTeam.team,
      toss: { winner: homeTeam.team, decision: 'bat' },
      status: 'scheduled',
      tournament: tournament._id,
      tournamentRound: 'Round 1',
      ground,
      venue: tournament.venue || ground,
      createdBy: req.user._id,
    });
    createdMatches.push(match);
  }

  // If odd team without bye, grant automatic Bye
  if (playingTeams.length % 2 === 1) {
    const oddTeam = playingTeams[playingTeams.length - 1];
    tournament.byes.push({
      team: oddTeam.team,
      teamName: oddTeam.name,
      round: 'Round 1',
      reason: 'Automatic Bye (Odd team count in Round 1)',
    });
    await tournament.save();
  }

  tournament.status = 'live';
  await tournament.save();

  res.json({
    message: `Generated ${createdMatches.length} Round 1 fixtures`,
    matchesCount: createdMatches.length,
    byesCount: tournament.byes.length,
  });
}));

// ========================
// 10. Schedule Custom Match Inside Tournament
// ========================
router.post('/:id/matches', requireAuth, wrap(async (req, res) => {
  assertValidOid(req.params.id, 'Tournament not found');
  const tournament = await Tournament.findById(req.params.id);
  if (!tournament) throw new HttpError(404, 'Tournament not found');
  if (!canManageTournament(req.user, tournament)) throw new HttpError(403, 'Only organizer can schedule matches');

  const d = parse(createMatchSchema, req.body);
  const home = await Team.findById(d.homeTeam);
  const away = await Team.findById(d.awayTeam);
  if (!home || !away) throw new HttpError(404, 'One or both teams not found');

  const homeEntry = tournament.teams.find((t) => String(t.team) === String(home._id));
  const awayEntry = tournament.teams.find((t) => String(t.team) === String(away._id));
  if (!homeEntry || !awayEntry) {
    throw new HttpError(400, 'Both teams must be added to this tournament before scheduling a match');
  }
  if (homeEntry.status === 'pending' || awayEntry.status === 'pending') {
    throw new HttpError(400, 'Invited team must accept the tournament request before scheduling a match');
  }

  const match = await Match.create({
    name: `${home.name} vs ${away.name}`,
    format: 'Custom',
    overs: d.overs || tournament.defaultOvers || 8,
    homeTeam: home._id,
    awayTeam: away._id,
    toss: { winner: home._id, decision: 'bat' },
    status: 'scheduled',
    tournament: tournament._id,
    tournamentRound: d.round || 'Round 1',
    ground: d.ground || 'Ground 1',
    venue: d.venue || tournament.venue || d.ground || 'Ground 1',
    date: d.date ? new Date(d.date) : undefined,
    createdBy: req.user._id,
  });

  if (tournament.status === 'upcoming') {
    tournament.status = 'live';
    await tournament.save();
  }

  res.status(201).json({ message: 'Tournament match scheduled successfully', matchId: sid(match._id) });
}));

// ========================
// 10.1 Remove Unstarted Scheduled Match Inside Tournament
// ========================
router.delete('/:id/matches/:matchId', requireAuth, wrap(async (req, res) => {
  assertValidOid(req.params.id, 'Tournament not found');
  assertValidOid(req.params.matchId, 'Match not found');
  const tournament = await Tournament.findById(req.params.id);
  if (!tournament) throw new HttpError(404, 'Tournament not found');
  if (!canManageTournament(req.user, tournament)) {
    throw new HttpError(403, 'Only organizer can remove scheduled tournament matches');
  }

  const match = await Match.findOne({ _id: req.params.matchId, tournament: tournament._id });
  if (!match) throw new HttpError(404, 'Tournament match not found');
  if (match.status !== 'scheduled') {
    throw new HttpError(400, 'Only unstarted scheduled matches can be removed here');
  }
  const hasDeliveries = await Delivery.exists({ match: match._id });
  if (hasDeliveries) {
    throw new HttpError(400, 'Cannot remove a match that already has balls recorded');
  }

  await Promise.all([
    Innings.deleteMany({ match: match._id }),
    Scorecard.deleteMany({ match: match._id }),
    match.deleteOne(),
  ]);

  res.json({ ok: true, message: 'Scheduled match removed from tournament' });
}));

// ========================
// 11. Add / Remove Scorer PIN
// ========================
router.post('/:id/scorers', requireAuth, wrap(async (req, res) => {
  assertValidOid(req.params.id, 'Tournament not found');
  const tournament = await Tournament.findById(req.params.id);
  if (!tournament) throw new HttpError(404, 'Tournament not found');
  if (!canManageTournament(req.user, tournament)) throw new HttpError(403, 'Only organizer can manage scorers');

  const { name, pin, ground } = parse(addScorerSchema, req.body);
  const pinExists = tournament.scorers.some((s) => s.pin === pin);
  if (pinExists) throw new HttpError(400, 'This PIN is already assigned to another scorer');

  tournament.scorers.push({ name, pin, ground });
  await tournament.save();
  res.json({ message: `Scorer ${name} added with PIN ${pin}`, scorers: tournament.scorers });
}));

router.delete('/:id/scorers/:pin', requireAuth, wrap(async (req, res) => {
  assertValidOid(req.params.id, 'Tournament not found');
  const tournament = await Tournament.findById(req.params.id);
  if (!tournament) throw new HttpError(404, 'Tournament not found');
  if (!canManageTournament(req.user, tournament)) throw new HttpError(403, 'Only organizer can manage scorers');

  tournament.scorers = tournament.scorers.filter((s) => s.pin !== req.params.pin);
  await tournament.save();
  res.json({ message: 'Scorer removed' });
}));

// ========================
// 12. Update Tournament
// ========================
router.put('/:id', requireAuth, wrap(async (req, res) => {
  assertValidOid(req.params.id, 'Tournament not found');
  const tournament = await Tournament.findById(req.params.id);
  if (!tournament) throw new HttpError(404, 'Tournament not found');
  if (!canManageTournament(req.user, tournament)) throw new HttpError(403, 'Only organizer can update tournament');

  const { name, description, venue, grounds, status, defaultOvers, maxTeams, teamMode, format, pointsConfig, rules, winningTeamId } = req.body;
  if (name && String(name).trim()) tournament.name = String(name).trim();
  if (description !== undefined) tournament.description = description;
  if (venue !== undefined) tournament.venue = venue;
  if (grounds && Array.isArray(grounds)) tournament.grounds = grounds;
  if (status && ['upcoming', 'live', 'completed'].includes(status)) tournament.status = status;
  if (format && ['knockout', 'league', 'flexible'].includes(format) && format !== tournament.format) {
    const features = await getFeatureFlags();
    const { allowed: allowedFormats } = resolveUserTournamentFormats(req.user, features);
    if (!allowedFormats.includes(format)) {
      throw new HttpError(403, 'Selected tournament format is not enabled for your account');
    }
    tournament.format = format;
  }
  if (pointsConfig && typeof pointsConfig === 'object') {
    const cur = tournament.pointsConfig?.toObject ? tournament.pointsConfig.toObject() : (tournament.pointsConfig || {});
    const winPts = Number(pointsConfig.winPoints);
    const tiePts = Number(pointsConfig.tiePoints);
    const lossPts = Number(pointsConfig.lossPoints);
    const qualCnt = Number(pointsConfig.qualifiersCount);
    tournament.pointsConfig = {
      winPoints: Number.isFinite(winPts) && winPts >= 1 && winPts <= 10 ? Math.round(winPts) : (cur.winPoints ?? 2),
      tiePoints: Number.isFinite(tiePts) && tiePts >= 0 && tiePts <= 5 ? Math.round(tiePts) : (cur.tiePoints ?? 1),
      lossPoints: Number.isFinite(lossPts) && lossPts >= 0 && lossPts <= 5 ? Math.round(lossPts) : (cur.lossPoints ?? 0),
      qualifiersCount: Number.isFinite(qualCnt) && qualCnt >= 1 && qualCnt <= 16 ? Math.round(qualCnt) : (cur.qualifiersCount ?? 4),
      adjustments: Array.isArray(cur.adjustments) ? cur.adjustments : [],
    };
  }
  if (teamMode && ['fixed', 'open'].includes(teamMode)) {
    tournament.teamMode = teamMode;
    if (teamMode === 'open' && !maxTeams) tournament.maxTeams = 128;
  }
  if (defaultOvers) tournament.defaultOvers = Number(defaultOvers);
  if (maxTeams) tournament.maxTeams = Number(maxTeams);
  if (rules !== undefined) tournament.rules = rules;

  if (winningTeamId !== undefined) {
    if (!winningTeamId) {
      tournament.winningTeam = null;
      tournament.winningTeamName = '';
      tournament.teams.forEach((t) => {
        if (t.status === 'winner') t.status = 'approved';
      });
    } else {
      if (tournament.status !== 'completed') {
        throw new HttpError(400, 'Please set tournament status to Completed before selecting a Winning Team');
      }
      const chosen = tournament.teams.find((t) => String(t.team) === String(winningTeamId));
      if (!chosen) throw new HttpError(404, 'Selected winning team is not part of this tournament');
      if (chosen.status === 'pending') {
        throw new HttpError(400, 'Pending invited team cannot be selected as Winning Team');
      }
      tournament.teams.forEach((t) => {
        if (String(t.team) === String(chosen.team)) {
          t.status = 'winner';
        } else if (t.status === 'winner') {
          t.status = 'approved';
        }
      });
      tournament.winningTeam = chosen.team;
      tournament.winningTeamName = chosen.name;
    }
  } else if (status && status !== 'completed') {
    // Clear winner if tournament is moved back from completed
    tournament.winningTeam = null;
    tournament.winningTeamName = '';
    tournament.teams.forEach((t) => {
      if (t.status === 'winner') t.status = 'approved';
    });
  }

  await tournament.save();
  res.json({ message: 'Tournament updated successfully', tournament });
}));

// ========================
// 13. Manual Points Table Bonus / Penalty Adjustment
// ========================
router.put('/:id/points-adjustment', requireAuth, wrap(async (req, res) => {
  assertValidOid(req.params.id, 'Tournament not found');
  const tournament = await Tournament.findById(req.params.id);
  if (!tournament) throw new HttpError(404, 'Tournament not found');
  if (!canManageTournament(req.user, tournament)) throw new HttpError(403, 'Only organizer can edit points table');

  const { teamId, points, reason = '' } = req.body || {};
  assertValidOid(teamId, 'Invalid team ID');
  const existsInTrn = tournament.teams.some((t) => String(t.team) === String(teamId));
  if (!existsInTrn) throw new HttpError(404, 'Team not in tournament');

  const parsedPts = Number(points);
  if (!Number.isFinite(parsedPts) || parsedPts < -20 || parsedPts > 20) {
    throw new HttpError(400, 'Points adjustment must be between -20 and +20');
  }

  const cur = tournament.pointsConfig?.toObject ? tournament.pointsConfig.toObject() : (tournament.pointsConfig || {});
  const filtered = (cur.adjustments || []).filter((a) => String(a.team) !== String(teamId));
  if (parsedPts !== 0) {
    filtered.push({
      team: teamId,
      points: Math.round(parsedPts),
      reason: String(reason || '').trim().slice(0, 120),
    });
  }
  tournament.pointsConfig = {
    winPoints: cur.winPoints ?? 2,
    tiePoints: cur.tiePoints ?? 1,
    lossPoints: cur.lossPoints ?? 0,
    qualifiersCount: cur.qualifiersCount ?? 4,
    adjustments: filtered,
  };
  await tournament.save();
  res.json({ message: 'Points adjustment saved', pointsConfig: tournament.pointsConfig });
}));

// ========================
// 14. Delete Tournament
// ========================
router.delete('/:id', requireAuth, wrap(async (req, res) => {
  assertValidOid(req.params.id, 'Tournament not found');
  const [tournament, features] = await Promise.all([
    Tournament.findById(req.params.id),
    getFeatureFlags(),
  ]);
  if (!tournament) throw new HttpError(404, 'Tournament not found');
  if (!canManageTournament(req.user, tournament)) throw new HttpError(403, 'Only organizer can delete tournament');
  if (!canDeleteTournament(req.user, tournament, features)) {
    throw new HttpError(403, 'Tournament delete permission is disabled by administrator');
  }

  const trnMatches = await Match.find({ tournament: tournament._id }).select('_id').lean();
  const matchIds = trnMatches.map((m) => m._id);
  const guestTeams = await Team.find({ tournamentId: tournament._id, isGuest: true }).select('_id').lean();
  const guestTeamIds = guestTeams.map((t) => t._id);

  await Promise.all([
    matchIds.length
      ? Promise.all([
          Delivery.deleteMany({ match: { $in: matchIds } }),
          Innings.deleteMany({ match: { $in: matchIds } }),
          Scorecard.deleteMany({ match: { $in: matchIds } }),
          Match.deleteMany({ _id: { $in: matchIds } }),
        ])
      : Promise.resolve(),
    guestTeamIds.length
      ? Promise.all([
          Player.deleteMany({ team: { $in: guestTeamIds } }),
          Team.deleteMany({ _id: { $in: guestTeamIds } }),
        ])
      : Promise.resolve(),
    User.deleteMany({ tournamentId: tournament._id, role: 'scorer' }),
    tournament.deleteOne(),
  ]);

  res.json({ ok: true, message: 'Tournament deleted successfully' });
}));

export default router;
