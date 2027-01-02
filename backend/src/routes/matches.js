import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { Match } from '../models/Match.js';
import { Tournament } from '../models/Tournament.js';
import { Team, generateTeamCode } from '../models/Team.js';
import { TeamConnection } from '../models/TeamConnection.js';
import { Player, PLAYER_ROLES } from '../models/Player.js';
import { User } from '../models/User.js';
import { Innings } from '../models/Innings.js';
import { Delivery } from '../models/Delivery.js';
import { Scorecard } from '../models/Scorecard.js';
import { MatchMessage } from '../models/MatchMessage.js';
import { AppConfig, DEFAULT_FEATURE_FLAGS, getFeatureFlags, resolveEffectiveFixedXI } from '../models/AppConfig.js';
import { requireAuth, requireRole, resolveUserSubscription, evaluateMatchQuota } from '../middleware/auth.js';
import { getMonthlyUsage } from './subscriptions.js';
import { HttpError, parse, wrap, escapeRegex, pageParams } from '../utils/http.js';
import { audit } from '../utils/audit.js';
import { canManageTeam, canManageMatch, canCreateMatches, canDeleteMatch, isWithinLiveMatchDeleteWindow, isViewer, viewerMayViewMatch, buildMatchListScope } from '../utils/permissions.js';
import { computeInnings, computeResult, pickPlayerOfMatch, validateBall, EXTRAS, WICKET_TYPES } from '../engine/scoring.js';
import { buildView, loadState, decorate, playerNames, resolveMatchXI } from '../services/matchService.js';
import { MIN_SQUAD, MAX_SQUAD, XI_SIZE } from './teams.js';

const router = Router();

// Public endpoint for spectators & QR code fans (no login required)
router.get('/public/:id', wrap(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) throw new HttpError(404, 'Match not found');
  const match = await Match.findById(req.params.id);
  if (!match) throw new HttpError(404, 'Match not found');
  res.json(await buildView(match, null));
}));

// Public endpoint for match live chat & fan cheers (no login required)
router.get('/public/:id/messages', wrap(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) throw new HttpError(404, 'Match not found');
  const cfgDoc = await AppConfig.findOne({ configKey: 'feature_flags' }).lean();
  const features = { ...DEFAULT_FEATURE_FLAGS, ...(cfgDoc?.value || {}) };
  if (!features.liveChatEnabled) {
    return res.json({ enabled: false, messages: [] });
  }
  const messages = await MatchMessage.find({ match: req.params.id })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  res.json({ enabled: true, messages: messages.reverse() });
}));

router.post('/public/:id/messages', wrap(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) throw new HttpError(404, 'Match not found');
  const cfgDoc = await AppConfig.findOne({ configKey: 'feature_flags' }).lean();
  const features = { ...DEFAULT_FEATURE_FLAGS, ...(cfgDoc?.value || {}) };
  if (!features.liveChatEnabled) {
    throw new HttpError(403, 'Live chat is currently disabled by administrator');
  }
  const match = await Match.findById(req.params.id);
  if (!match) throw new HttpError(404, 'Match not found');

  const text = (req.body.message || '').trim();
  if (!text) throw new HttpError(400, 'Message cannot be empty');
  if (text.length > 300) throw new HttpError(400, 'Message cannot exceed 300 characters');

  const senderName = (req.body.senderName || 'Cricket Fan').trim().slice(0, 60);
  const msg = await MatchMessage.create({
    match: match._id,
    user: null,
    senderName,
    senderRole: 'viewer',
    message: text,
  });
  res.status(201).json({ ok: true, message: msg });
}));

router.use(requireAuth);

const FORMAT_OVERS = { T10: 10, T20: 20, ODI: 50 };
const oid = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const sid = (v) => String(v?._id ?? v);

const manualPlayerSchema = z.object({
  name: z.string().trim().min(1, 'Player name is required').max(60),
  role: z.enum(PLAYER_ROLES).optional().default('Batsman'),
});

const guestTeamSchema = z.object({
  name: z.string().trim().max(60).optional().default('Guest Team'),
  players: z.array(manualPlayerSchema).optional(),
});

const createSchema = z.object({
  name: z.string().trim().max(100).optional().default(''),
  homeTeam: oid,
  awayTeam: z.union([oid, z.literal('guest')]),
  isGuestOpponent: z.boolean().optional(),
  guestTeam: guestTeamSchema.optional(),
  format: z.enum(['T10', 'T20', 'ODI', 'Custom'], { errorMap: () => ({ message: 'Select a match format' }) }),
  overs: z.coerce.number().int('Overs must be a whole number').min(1, 'Overs must be at least 1').max(100, 'Overs cannot be more than 100').optional(),
  date: z.string().optional().refine((v) => !v || !Number.isNaN(Date.parse(v)), 'Invalid date'),
  venue: z.string().trim().max(100).optional().default(''),
  tossWinner: z.union([oid, z.literal('guest'), z.literal('home'), z.literal('away')]),
  tossDecision: z.enum(['bat', 'bowl'], { errorMap: () => ({ message: 'Select bat or bowl' }) }),
  tieBreaker: z.enum(['tie', 'manual']).optional().default('tie'),
  homePlayerIds: z.array(oid).optional(),
});

const updateSchema = z.object({
  name: z.string().trim().max(100).optional(),
  venue: z.string().trim().max(100).optional(),
  date: z.string().optional().refine((v) => !v || !Number.isNaN(Date.parse(v)), 'Invalid date'),
  format: z.enum(['T10', 'T20', 'ODI', 'Custom']).optional(),
  overs: z.coerce.number().int().min(1).max(100).optional(),
  tieBreaker: z.enum(['tie', 'manual']).optional(),
  tossWinner: oid.optional(),
  tossDecision: z.enum(['bat', 'bowl']).optional(),
  tournamentRound: z.string().trim().max(60).optional(),
  status: z.enum(['abandoned']).optional(),
});

const ballSchema = z.object({
  striker: z.string().min(1, 'Select the striker'),
  nonStriker: z.string().min(1, 'Select the non-striker'),
  bowler: z.string().min(1, 'Select a bowler'),
  runs: z.number().int().min(0).max(7).optional().default(0),
  extra: z.enum(EXTRAS).nullable().optional().default(null),
  allowBowlerChange: z.boolean().optional(),
  allowBatterChange: z.boolean().optional(),
  clientId: z.string().trim().max(80).optional(),
  wicket: z.object({
    type: z.enum(WICKET_TYPES),
    dismissed: z.enum(['striker', 'nonStriker']).optional(),
    fielder: z.string().trim().max(60).optional(),
  }).nullable().optional(),
});

const batchBallsSchema = z.object({
  balls: z.array(ballSchema).min(1).max(650),
});

function toBallCandidate(input) {
  const wicket = input.wicket && input.wicket.type
    ? { type: input.wicket.type, dismissed: input.wicket.dismissed || 'striker', fielder: input.wicket.fielder }
    : null;
  return { ...input, wicket };
}

function buildDeliveryDoc(matchId, inningsId, seq, candidate, userId) {
  return {
    match: matchId,
    innings: inningsId,
    seq,
    ...(candidate.clientId ? { clientId: candidate.clientId } : {}),
    striker: candidate.striker,
    nonStriker: candidate.nonStriker,
    bowler: candidate.bowler,
    runs: candidate.runs,
    extra: candidate.extra,
    wicket: candidate.wicket || undefined,
    createdBy: userId,
  };
}

async function getMatch(id) {
  if (!mongoose.Types.ObjectId.isValid(id)) throw new HttpError(404, 'Match not found');
  const match = await Match.findById(id);
  if (!match) throw new HttpError(404, 'Match not found');
  return match;
}

async function requireManage(user, match) {
  if (!user || user.role === 'viewer') {
    throw new HttpError(403, 'You do not have permission to manage this match');
  }
  if (match.tournament) {
    const tournamentDoc = await Tournament.findById(match.tournament).select('organizer').lean();
    if (canManageMatch(user, match, null, null, tournamentDoc)) return;
    throw new HttpError(403, 'Only the tournament organizer can manage or score tournament matches');
  }
  const homeId = match.homeTeam?._id ?? match.homeTeam;
  const awayId = match.awayTeam?._id ?? match.awayTeam;
  const teamDocs = await Team.find({ _id: { $in: [homeId, awayId] } }).select('createdBy').lean();
  const homeDoc = teamDocs.find((t) => sid(t._id) === sid(homeId)) || null;
  const awayDoc = teamDocs.find((t) => sid(t._id) === sid(awayId)) || null;
  if (canManageMatch(user, match, homeDoc, awayDoc)) return;
  throw new HttpError(403, 'You do not have permission to manage this match');
}

async function syncSummary(innings, state) {
  innings.summary = { runs: state.runs, wickets: state.wickets, legalBalls: state.legalBalls };
  innings.status = state.completed ? 'completed' : 'in_progress';
  await innings.save();
}

async function currentInnings(match) {
  const inn = await Innings.findOne({ match: match._id, number: match.currentInnings });
  if (!inn) throw new HttpError(400, 'The match has not started yet');
  return inn;
}

// ---------- list & pending requests ----------
async function findIncomingMatchRequests(user) {
  if (!user || isViewer(user)) return [];
  const myTeams = await Team.find({
    createdBy: user._id,
    isGuest: { $ne: true },
    isOpponent: { $ne: true },
  }).select('_id').lean();
  const myTeamIds = myTeams.map((t) => t._id);
  if (myTeamIds.length === 0) return [];

  const pendingMatches = await Match.find({
    status: 'pending',
    awayTeam: { $in: myTeamIds },
    createdBy: { $ne: user._id },
  }).sort({ createdAt: -1 }).lean();

  if (pendingMatches.length === 0) return [];
  const tIds = [...new Set(pendingMatches.flatMap((m) => [sid(m.homeTeam), sid(m.awayTeam)]))];
  const tDocs = await Team.find({ _id: { $in: tIds } }).select('name logo').lean();
  const tMap = Object.fromEntries(tDocs.map((t) => [sid(t._id), { id: sid(t._id), name: t.name, logo: t.logo }]));

  return pendingMatches.map((m) => ({
    id: sid(m._id),
    name: m.name,
    format: m.format,
    overs: m.overs,
    date: m.date,
    venue: m.venue,
    status: m.status,
    createdAt: m.createdAt,
    homeTeam: tMap[sid(m.homeTeam)] || { id: sid(m.homeTeam), name: 'Team 1' },
    awayTeam: tMap[sid(m.awayTeam)] || { id: sid(m.awayTeam), name: 'Your Team' },
  }));
}

router.get('/pending-requests-count', wrap(async (req, res) => {
  if (!req.user || isViewer(req.user)) return res.json({ count: 0 });
  const myTeams = await Team.find({
    createdBy: req.user._id,
    isGuest: { $ne: true },
    isOpponent: { $ne: true },
  }).select('_id').lean();
  const myTeamIds = myTeams.map((t) => t._id);
  if (myTeamIds.length === 0) return res.json({ count: 0 });
  const count = await Match.countDocuments({
    status: 'pending',
    awayTeam: { $in: myTeamIds },
    createdBy: { $ne: req.user._id },
  });
  res.json({ count });
}));

router.get('/pending-requests', wrap(async (req, res) => {
  const items = await findIncomingMatchRequests(req.user);
  res.json({ items, count: items.length });
}));

router.get('/', wrap(async (req, res) => {
  const { page, limit, skip } = pageParams(req.query);
  const andConditions = [];
  const isAdmin = req.user.role === 'superadmin' || req.user.role === 'admin';

  if (req.query.status === 'tournament' || req.query.type === 'tournament') {
    andConditions.push({ tournament: { $ne: null } });
  } else if (req.query.status === 'scheduled') {
    andConditions.push({ status: { $in: ['scheduled', 'pending'] } });
  } else if (['pending', 'live', 'completed', 'abandoned', 'declined'].includes(req.query.status)) {
    andConditions.push({ status: req.query.status });
  }

  if (req.query.team && /^[a-f\d]{24}$/i.test(req.query.team)) {
    andConditions.push({ $or: [{ homeTeam: req.query.team }, { awayTeam: req.query.team }] });
  }

  if (req.query.search) {
    const rx = new RegExp(escapeRegex(String(req.query.search)), 'i');
    const searchTeamIds = (await Team.find({ name: rx }).select('_id').limit(50)).map((t) => t._id);
    andConditions.push({ $or: [{ name: rx }, { venue: rx }, { homeTeam: { $in: searchTeamIds } }, { awayTeam: { $in: searchTeamIds } }] });
  }

  let scopeFilter = null;
  if (isAdmin || isViewer(req.user) || (req.user.role === 'scorer' && req.user.tournamentId)) {
    scopeFilter = buildMatchListScope(req.user);
  } else {
    const [myTeams, myTournaments] = await Promise.all([
      Team.find({ createdBy: req.user._id }).select('_id').lean(),
      Tournament.find({ organizer: req.user._id }).select('_id').lean(),
    ]);
    scopeFilter = buildMatchListScope(req.user, {
      myTeamIds: myTeams.map((t) => t._id),
      myTournamentIds: myTournaments.map((t) => t._id),
    });
  }
  if (scopeFilter) andConditions.push(scopeFilter);

  const filter = andConditions.length > 0 ? (andConditions.length === 1 ? andConditions[0] : { $and: andConditions }) : {};
  const [matches, total, incomingRequests] = await Promise.all([
    Match.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Match.countDocuments(filter),
    findIncomingMatchRequests(req.user),
  ]);
  const teamIds = [...new Set(matches.flatMap((m) => [sid(m.homeTeam), sid(m.awayTeam)]))];
  const trnIds = [...new Set(matches.map((m) => m.tournament).filter(Boolean).map(sid))];
  const [teams, innings, trnDocs, features] = await Promise.all([
    Team.find({ _id: { $in: teamIds } }).select('name logo createdBy'),
    Innings.find({ match: { $in: matches.map((m) => m._id) } }).sort({ number: 1 }),
    trnIds.length > 0 ? Tournament.find({ _id: { $in: trnIds } }).select('name code format organizer') : [],
    getFeatureFlags(),
  ]);
  const tmDoc = Object.fromEntries(teams.map((t) => [sid(t._id), t]));
  const tm = Object.fromEntries(teams.map((t) => [sid(t._id), { id: sid(t._id), name: t.name, logo: t.logo }]));
  const trnMap = Object.fromEntries(trnDocs.map((t) => [sid(t._id), t]));
  const legalBallsByMatch = {};
  for (const inn of innings) {
    const mid = sid(inn.match);
    legalBallsByMatch[mid] = (legalBallsByMatch[mid] || 0) + (inn.summary?.legalBalls || 0);
  }
  res.json({
    items: matches.map((m) => ({
      id: sid(m._id),
      name: m.name,
      format: m.format,
      overs: m.overs,
      currentInnings: m.currentInnings || 0,
      date: m.date,
      venue: m.venue,
      status: m.status,
      approvalStatus: m.approvalStatus || 'none',
      createdAt: m.createdAt,
      tournament: m.tournament ? sid(m.tournament) : null,
      tournamentName: m.tournament && trnMap[sid(m.tournament)] ? trnMap[sid(m.tournament)].name : null,
      tournamentCode: m.tournament && trnMap[sid(m.tournament)] ? trnMap[sid(m.tournament)].code : null,
      tournamentRound: m.tournamentRound || null,
      homeTeam: tm[sid(m.homeTeam)] || {
        id: sid(m.homeTeam),
        name: m.name?.includes(' vs ') ? m.name.split(' vs ')[0]?.trim() : 'Home Team',
      },
      awayTeam: tm[sid(m.awayTeam)] || {
        id: sid(m.awayTeam),
        name: m.name?.includes(' vs ') ? m.name.split(' vs ')[1]?.trim() : 'Guest Opponent',
        isGuest: true,
      },
      scores: innings.filter((i) => sid(i.match) === sid(m._id)).map((i) => ({ team: sid(i.battingTeam), runs: i.summary.runs, wickets: i.summary.wickets, overs: `${Math.floor(i.summary.legalBalls / 6)}.${i.summary.legalBalls % 6}` })),
      resultSummary: m.status === 'completed' ? m.result?.summary : null,
      canManage: canManageMatch(
        req.user,
        m,
        tmDoc[sid(m.homeTeam)],
        tmDoc[sid(m.awayTeam)],
        m.tournament ? trnMap[sid(m.tournament)] : null
      ),
      canDelete: canDeleteMatch(
        req.user,
        m,
        tmDoc[sid(m.homeTeam)],
        tmDoc[sid(m.awayTeam)],
        m.tournament ? trnMap[sid(m.tournament)] : null,
        features,
        legalBallsByMatch[sid(m._id)] || 0
      ),
      canRespondApproval: Boolean(
        m.status === 'pending' &&
        req.user.role !== 'viewer' &&
        (
          isAdmin ||
          (tmDoc[sid(m.awayTeam)]?.createdBy && String(tmDoc[sid(m.awayTeam)].createdBy) === String(req.user._id) && String(m.createdBy) !== String(req.user._id))
        )
      ),
    })),
    pendingRequests: incomingRequests,
    total,
    page,
    pages: Math.ceil(total / limit) || 1,
    canCreate: canCreateMatches(req.user),
    matchLimitInfo: await (async () => {
      if (!features.subscriptionEnabled || isAdmin || isViewer(req.user)) {
        return { enabled: false, unlimited: true, used: 0, limit: null, freeRemaining: null, matchCredits: 0, consumesCredit: false, reached: false };
      }
      const sub = resolveUserSubscription(req.user, features);
      const usage = await getMonthlyUsage(req.user._id);
      const quota = evaluateMatchQuota(sub, usage.monthlyMatchesUsed);
      return {
        enabled: true,
        unlimited: quota.unlimited,
        used: quota.freeUsed,
        limit: quota.freeLimit,
        freeRemaining: quota.freeRemaining,
        matchCredits: quota.matchCredits,
        consumesCredit: quota.consumesCredit,
        perMatchPrice: sub.perMatchPrice,
        reached: quota.reached,
        planName: sub.planName,
        planKey: sub.planKey,
      };
    })(),
    activeLiveMatch: await (async () => {
      const userTeams = await Team.find({ createdBy: req.user._id }).select('_id');
      const userTeamIds = userTeams.map((t) => t._id);
      const liveDoc = await Match.findOne({
        $or: [
          { createdBy: req.user._id },
          { homeTeam: { $in: userTeamIds } },
          { awayTeam: { $in: userTeamIds } },
        ],
        status: 'live',
      }).sort({ updatedAt: -1 }).select('_id name status').lean();
      return liveDoc ? { id: sid(liveDoc._id), name: liveDoc.name, status: liveDoc.status } : null;
    })(),
  });
}));

router.get('/:id', wrap(async (req, res) => {
  const match = await getMatch(req.params.id);
  if (!viewerMayViewMatch(req.user, match)) throw new HttpError(403, 'You can only view matches played by your team');
  res.json(await buildView(match, req.user));
}));

router.get('/:id/messages', wrap(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) throw new HttpError(404, 'Match not found');
  const cfgDoc = await AppConfig.findOne({ configKey: 'feature_flags' }).lean();
  const features = { ...DEFAULT_FEATURE_FLAGS, ...(cfgDoc?.value || {}) };
  if (!features.liveChatEnabled) {
    return res.json({ enabled: false, messages: [] });
  }
  const messages = await MatchMessage.find({ match: req.params.id })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  res.json({ enabled: true, messages: messages.reverse() });
}));

router.post('/:id/messages', wrap(async (req, res) => {
  const cfgDoc = await AppConfig.findOne({ configKey: 'feature_flags' }).lean();
  const features = { ...DEFAULT_FEATURE_FLAGS, ...(cfgDoc?.value || {}) };
  if (!features.liveChatEnabled) {
    throw new HttpError(403, 'Live chat is currently disabled by administrator');
  }
  const match = await getMatch(req.params.id);
  const text = (req.body.message || '').trim();
  if (!text) throw new HttpError(400, 'Message cannot be empty');
  if (text.length > 300) throw new HttpError(400, 'Message cannot exceed 300 characters');

  const senderName = req.user.name || 'Cricket Fan';
  const msg = await MatchMessage.create({
    match: match._id,
    user: req.user._id,
    senderName,
    senderRole: req.user.role || 'viewer',
    message: text,
  });
  res.status(201).json({ ok: true, message: msg });
}));

// ---------- create / update / delete ----------
router.post('/', wrap(async (req, res) => {
  if (!canCreateMatches(req.user)) throw new HttpError(403, 'You do not have permission to create matches');

  // Prevent creating a new match while a live match is currently in progress for this user
  let shouldConsumeMatchCredit = false;
  if (req.user.role !== 'superadmin') {
    const features = await getFeatureFlags();
    if (features.subscriptionEnabled && req.user.role !== 'admin') {
      const sub = resolveUserSubscription(req.user, features);
      const usage = await getMonthlyUsage(req.user._id);
      const quota = evaluateMatchQuota(sub, usage.monthlyMatchesUsed);
      if (!quota.allowed) {
        const perMatch = sub.perMatchPrice ?? 5;
        throw new HttpError(
          403,
          `Monthly free matches finished (${quota.freeUsed}/${quota.freeLimit} used on ${sub.planName}). Pay ₹${perMatch}/match, grab 22 matches for ₹100, or subscribe to Monthly Unlimited!`
        );
      }
      shouldConsumeMatchCredit = quota.consumesCredit;
    }

    const userTeams = await Team.find({ createdBy: req.user._id }).select('_id');
    const userTeamIds = userTeams.map((t) => t._id);
    const existingLive = await Match.findOne({
      $or: [
        { createdBy: req.user._id },
        { homeTeam: { $in: userTeamIds } },
        { awayTeam: { $in: userTeamIds } },
      ],
      status: 'live',
    }).select('_id name');

    if (existingLive) {
      throw new HttpError(
        400,
        `You currently have a live match in progress ("${existingLive.name}"). Please complete or end that match before starting a new one.`
      );
    }
  }

  const d = parse(createSchema, req.body);
  const overs = FORMAT_OVERS[d.format] ?? d.overs;
  if (!overs) throw new HttpError(400, 'Enter the number of overs for a custom match');

  const home = await Team.findById(d.homeTeam);
  if (!home) throw new HttpError(404, 'Your team not found');
  if (!canManageTeam(req.user, home)) throw new HttpError(403, 'You can only create matches for your own team');

  const homeCount = await Player.countDocuments({ team: home._id });
  if (homeCount < MIN_SQUAD) throw new HttpError(400, `${home.name} needs at least ${MIN_SQUAD} players before a match can be created`);

  const isGuest = d.awayTeam === 'guest' || d.isGuestOpponent;
  let away;
  let createdAwayPlayers = [];

  if (isGuest) {
    let baseName = (d.guestTeam?.name || 'Guest Team').trim();
    if (!baseName) baseName = 'Guest Team';
    let uniqueName = baseName;
    let suffix = 1;
    while (await Team.findOne({ name: uniqueName }).collation({ locale: 'en', strength: 2 })) {
      uniqueName = `${baseName} (${suffix++})`;
    }
    let code;
    while (!code || (await Team.exists({ code }))) {
      code = generateTeamCode(true);
    }
    away = await Team.create({
      name: uniqueName,
      code,
      ballType: home.ballType || 'Tennis Ball',
      createdBy: req.user._id,
      isGuest: true,
      isOpponent: true,
    });

    const playerList = d.guestTeam?.players && d.guestTeam.players.length >= 11
      ? d.guestTeam.players
      : Array.from({ length: 11 }, (_, i) => ({
          name: `Player ${i + 1}`,
          role: i < 4 ? 'Batsman' : i === 4 ? 'Wicket Keeper' : i < 7 ? 'All-rounder' : 'Bowler',
        }));

    createdAwayPlayers = await Player.insertMany(
      playerList.slice(0, MAX_SQUAD).map((p, i) => ({
        name: p.name.trim() || `Player ${i + 1}`,
        role: p.role || (i < 4 ? 'Batsman' : i === 4 ? 'Wicket Keeper' : i < 7 ? 'All-rounder' : 'Bowler'),
        team: away._id,
        jerseyNumber: i + 1,
      }))
    );

    // Automatically connect this guest team as an accepted opponent ONLY for home team
    try {
      await TeamConnection.create({
        fromTeam: home._id,
        toTeam: away._id,
        status: 'accepted',
      });
    } catch {
      // Ignore if connection already exists
    }
  } else {
    away = await Team.findById(d.awayTeam);
    if (!away) throw new HttpError(404, 'Opponent team not found');
    if (String(home._id) === String(away._id)) throw new HttpError(400, 'Your team and the opponent must be different teams');

    // If opponent is an existing guest team, allow updating its name & squad if customized
    if (away.isGuest && canManageTeam(req.user, away)) {
      if (d.guestTeam?.name) {
        const newName = d.guestTeam.name.trim();
        if (newName && newName !== away.name) {
          let uniqueName = newName;
          let suffix = 1;
          while (await Team.findOne({ name: uniqueName, _id: { $ne: away._id } }).collation({ locale: 'en', strength: 2 })) {
            uniqueName = `${newName} (${suffix++})`;
          }
          away.name = uniqueName;
          await away.save();
        }
      }
      if (d.guestTeam?.players && d.guestTeam.players.length >= 11) {
        const cleaned = d.guestTeam.players.slice(0, MAX_SQUAD).map((p, i) => ({
          name: String(p.name || '').trim().replace(/\s+/g, ' '),
          role: p.role,
          index: i,
        }));
        const seenNames = new Set();
        for (const item of cleaned) {
          if (!item.name) {
            throw new HttpError(400, `Guest player ${item.index + 1} name cannot be empty`);
          }
          const key = item.name.toLowerCase();
          if (seenNames.has(key)) {
            throw new HttpError(400, `Duplicate guest player name: "${item.name}"`);
          }
          seenNames.add(key);
        }
        const existingPlayers = await Player.find({ team: away._id }).sort({ createdAt: 1, _id: 1 });
        for (let i = 0; i < Math.min(existingPlayers.length, cleaned.length); i++) {
          const pDoc = existingPlayers[i];
          const incoming = cleaned[i];
          if (incoming.name !== pDoc.name || (incoming.role && incoming.role !== pDoc.role)) {
            pDoc.name = incoming.name;
            pDoc.role = incoming.role || pDoc.role;
            await pDoc.save();
          }
        }
      }
    }

    if (req.user.role !== 'superadmin' && req.user.role !== 'admin' && (process.env.NODE_ENV !== 'test' || process.env.STRICT_CONNECTIONS === 'true')) {
      const isConn = await TeamConnection.findOne({
        status: 'accepted',
        $or: [
          { fromTeam: home._id, toTeam: away._id },
          { fromTeam: away._id, toTeam: home._id },
        ],
      });
      if (!isConn && !canManageTeam(req.user, away)) {
        throw new HttpError(403, `${away.name} is not an accepted opponent. Send an opponent request using their team code and wait for them to accept.`);
      }
    }

    const awayCount = await Player.countDocuments({ team: away._id });
    if (awayCount < MIN_SQUAD) throw new HttpError(400, `${away.name} needs at least ${MIN_SQUAD} players before a match can be created`);
  }

  let tossWinnerId;
  if (d.tossWinner === 'guest' || d.tossWinner === 'away' || String(d.tossWinner) === String(away._id)) {
    tossWinnerId = away._id;
  } else if (d.tossWinner === 'home' || String(d.tossWinner) === String(home._id)) {
    tossWinnerId = home._id;
  } else {
    throw new HttpError(400, 'The toss winner must be one of the two teams');
  }

  const features = await getFeatureFlags();
  // Registered opponent owned by another user must accept the match request first;
  // Guest teams and same-owner / admin matches skip approval and start immediately.
  const requiresApproval = Boolean(
    !isGuest &&
    !away.isGuest &&
    !away.isOpponent &&
    away.createdBy &&
    String(away.createdBy) !== String(req.user._id) &&
    req.user.role !== 'superadmin' &&
    req.user.role !== 'admin' &&
    (process.env.NODE_ENV !== 'test' || process.env.STRICT_MATCH_APPROVAL === 'true')
  );
  const effectiveFixedXI = requiresApproval ? true : resolveEffectiveFixedXI(req.user, features);

  let homeXI = [];
  if (requiresApproval) {
    if (!Array.isArray(d.homePlayerIds) || d.homePlayerIds.length === 0) {
      throw new HttpError(400, `${home.name}: select 11 players before sending the match request`);
    }
    homeXI = await buildXI(home, { playerIds: d.homePlayerIds, guests: [] }, true);
  } else if (Array.isArray(d.homePlayerIds) && d.homePlayerIds.length > 0) {
    homeXI = await buildXI(home, { playerIds: d.homePlayerIds, guests: [] }, effectiveFixedXI);
  }

  if (shouldConsumeMatchCredit) {
    const deducted = await User.findOneAndUpdate(
      { _id: req.user._id, matchCredits: { $gte: 1 } },
      { $inc: { matchCredits: -1 } },
      { new: true }
    );
    if (!deducted) {
      throw new HttpError(403, 'Monthly free matches finished and no match credits remain. Please purchase a match pass or monthly subscription.');
    }
  }

  let match;
  try {
    match = await Match.create({
      name: d.name || `${home.name} vs ${away.name}`,
      format: d.format,
      overs,
      date: d.date ? new Date(d.date) : undefined,
      venue: d.venue,
      homeTeam: home._id,
      awayTeam: away._id,
      toss: { winner: tossWinnerId, decision: d.tossDecision },
      status: requiresApproval ? 'pending' : 'scheduled',
      approvalStatus: requiresApproval ? 'pending' : 'none',
      fixedXI: effectiveFixedXI,
      xi: {
        home: homeXI,
        away: isGuest
          ? createdAwayPlayers.map((p) => ({
              player: p._id,
              name: p.name,
              role: p.role,
              jerseyNumber: p.jerseyNumber,
              guest: true,
            }))
          : [],
      },
      tieBreaker: d.tieBreaker,
      createdBy: req.user._id,
    });
  } catch (err) {
    if (shouldConsumeMatchCredit) {
      await User.findByIdAndUpdate(req.user._id, { $inc: { matchCredits: 1 } }).catch(() => {});
    }
    throw err;
  }
  await audit(req.user, 'match.create', 'Match', match._id, { name: match.name, format: match.format, overs, isGuest, requiresApproval, creditUsed: shouldConsumeMatchCredit });
  res.status(201).json(await buildView(match, req.user));
}));

// Opponent team owner accepts or declines a pending match request
router.post('/:id/respond', wrap(async (req, res) => {
  const match = await getMatch(req.params.id);
  const { status, awayPlayerIds } = parse(z.object({
    status: z.enum(['accepted', 'declined']),
    awayPlayerIds: z.array(oid).optional(),
  }), req.body);

  if (match.status !== 'pending') {
    throw new HttpError(409, 'This match request has already been responded to');
  }

  const away = await Team.findById(match.awayTeam).select('name createdBy');
  const isAdmin = req.user.role === 'superadmin' || req.user.role === 'admin';
  const isAwayOwner = away?.createdBy && String(away.createdBy) === String(req.user._id);
  const isCreator = match.createdBy && String(match.createdBy) === String(req.user._id);

  if (!isAdmin && (!isAwayOwner || isCreator)) {
    throw new HttpError(403, 'Only the opponent team manager can accept or decline this match request');
  }

  if (status === 'accepted') {
    if (!away) throw new HttpError(404, 'Opponent team not found');
    if (!Array.isArray(awayPlayerIds) || awayPlayerIds.length === 0) {
      throw new HttpError(400, `${away.name}: select 11 players to accept this match request`);
    }
    const builtAway = await buildXI(away, { playerIds: awayPlayerIds, guests: [] }, true);
    match.xi.away = builtAway;
    match.fixedXI = true;
    match.markModified('xi');
  }

  match.status = status === 'accepted' ? 'scheduled' : 'declined';
  match.approvalStatus = status;
  match.approvalRespondedAt = new Date();
  match.approvalRespondedBy = req.user._id;
  await match.save();

  await audit(req.user, `match.request.${status}`, 'Match', match._id, {
    name: match.name,
    opponent: away?.name,
  });

  res.json(await buildView(match, req.user));
}));

router.put('/:id', wrap(async (req, res) => {
  const match = await getMatch(req.params.id);
  await requireManage(req.user, match);
  if (match.status === 'completed' && req.user.role !== 'superadmin') {
    throw new HttpError(403, 'Completed matches cannot be edited');
  }
  const d = parse(updateSchema, req.body);
  const before = { name: match.name, venue: match.venue, date: match.date, status: match.status, overs: match.overs, format: match.format };
  const structural = d.format !== undefined || d.overs !== undefined || d.tieBreaker !== undefined || d.tossWinner !== undefined || d.tossDecision !== undefined;
  if (structural && match.status !== 'scheduled' && match.status !== 'pending') throw new HttpError(409, 'Format, overs, toss and tie-breaker can only be changed before the match starts');

  if (d.name !== undefined) match.name = d.name || match.name;
  if (d.venue !== undefined) match.venue = d.venue;
  if (d.date !== undefined) match.date = d.date ? new Date(d.date) : undefined;
  if (d.format !== undefined) {
    match.format = d.format;
    match.overs = FORMAT_OVERS[d.format] ?? d.overs ?? match.overs;
  } else if (d.overs !== undefined && match.format === 'Custom') {
    match.overs = d.overs;
  }
  if (d.tieBreaker !== undefined) match.tieBreaker = d.tieBreaker;
  if (d.tossWinner !== undefined) {
    if (![sid(match.homeTeam), sid(match.awayTeam)].includes(d.tossWinner)) throw new HttpError(400, 'The toss winner must be one of the two teams');
    match.toss.winner = d.tossWinner;
  }
  if (d.tossDecision !== undefined) match.toss.decision = d.tossDecision;
  if (match.tournament && d.tournamentRound !== undefined) {
    match.tournamentRound = d.tournamentRound || 'Round 1';
  }
  if (d.status === 'abandoned') {
    if (match.status === 'completed') throw new HttpError(409, 'A completed match cannot be abandoned');
    match.status = 'abandoned';
    if (!match.result || !match.result.summary) {
      match.result = {
        winner: null,
        summary: 'Match abandoned',
        byTieBreak: false,
      };
    }
  }
  await match.save();
  await audit(req.user, 'match.update', 'Match', match._id, { before, changes: d });
  res.json(await buildView(match, req.user));
}));

router.delete('/:id', wrap(async (req, res) => {
  const match = await getMatch(req.params.id);
  const [homeDoc, awayDoc, trnDoc, features, innSummaries] = await Promise.all([
    Team.findById(match.homeTeam).select('createdBy').lean(),
    Team.findById(match.awayTeam).select('createdBy').lean(),
    match.tournament ? Tournament.findById(match.tournament).select('organizer').lean() : Promise.resolve(null),
    getFeatureFlags(),
    match.status === 'live' ? Innings.find({ match: match._id }).select('summary.legalBalls').lean() : Promise.resolve([]),
  ]);
  const legalBallsBowled = innSummaries.reduce((sum, inn) => sum + (inn.summary?.legalBalls || 0), 0);
  if (!canDeleteMatch(req.user, match, homeDoc, awayDoc, trnDoc, features, legalBallsBowled)) {
    throw new HttpError(
      403,
      match.status === 'completed' && req.user.role !== 'superadmin'
        ? 'Completed matches can only be deleted by Super Admin'
        : match.status === 'live' && !isWithinLiveMatchDeleteWindow(match, legalBallsBowled)
        ? 'Live matches can only be deleted within the first 5 overs (25% of the match)'
        : 'Match delete permission is disabled by administrator'
    );
  }
  await Promise.all([
    Delivery.deleteMany({ match: match._id }),
    Innings.deleteMany({ match: match._id }),
    Scorecard.deleteMany({ match: match._id }),
  ]);
  await match.deleteOne();
  await audit(req.user, 'match.delete', 'Match', match._id, { name: match.name, status: match.status });
  res.json({ ok: true });
}));

// ---------- lifecycle ----------
const guestSchema = z.object({
  name: z.string().trim().min(1, 'Guest player name is required').max(60),
  role: z.enum(PLAYER_ROLES).optional().default('Batsman'),
});
const sideSchema = z.object({
  playerIds: z.array(oid).optional().default([]),
  guests: z.array(guestSchema).optional().default([]), // players added for this match only
});
const startSchema = z.object({
  home: sideSchema.optional().default({ playerIds: [], guests: [] }),
  away: sideSchema.optional().default({ playerIds: [], guests: [] }),
  fixedXI: z.boolean().optional(),
  tournamentRound: z.string().trim().max(60).optional(),
});

async function buildXI(team, side, fixedXI = true) {
  const ids = [...new Set(side.playerIds)];
  if (ids.length !== side.playerIds.length) throw new HttpError(400, `${team.name}: a player is selected twice`);
  const total = ids.length + side.guests.length;
  if (fixedXI) {
    if (total !== XI_SIZE) throw new HttpError(400, `${team.name}: select exactly ${XI_SIZE} players for the match (you selected ${total})`);
  } else {
    if (total < 2) throw new HttpError(400, `${team.name}: select at least 2 players for the match`);
    if (total > 30) throw new HttpError(400, `${team.name}: cannot exceed 30 players for a match`);
  }
  const docs = await Player.find({ _id: { $in: ids }, team: team._id });
  if (docs.length !== ids.length) throw new HttpError(400, `${team.name}: a selected player does not belong to this team`);
  const byId = new Map(docs.map((d) => [String(d._id), d]));
  const entries = ids.map((id) => {
    const p = byId.get(id);
    return { player: p._id, name: p.name, role: p.role, jerseyNumber: p.jerseyNumber ?? undefined };
  });
  side.guests.forEach((g) => entries.push({ player: new mongoose.Types.ObjectId(), name: g.name, role: g.role, guest: true }));
  const seen = new Set();
  for (const e of entries) {
    const key = e.name.toLowerCase();
    if (seen.has(key)) throw new HttpError(400, `${team.name}: two players are named "${e.name}". Use different names`);
    seen.add(key);
  }
  return entries;
}

router.post('/:id/start', wrap(async (req, res) => {
  const match = await getMatch(req.params.id);
  await requireManage(req.user, match);
  if (match.status === 'pending') throw new HttpError(409, 'Waiting for the opponent team to accept this match request before starting');
  if (match.status === 'declined') throw new HttpError(409, 'Opponent declined this match request');
  if (match.status !== 'scheduled') throw new HttpError(409, 'This match has already started or finished');
  const body = parse(startSchema, req.body || {});
  const [home, away, features] = await Promise.all([
    Team.findById(match.homeTeam),
    Team.findById(match.awayTeam),
    getFeatureFlags(),
  ]);
  if (!home || !away) throw new HttpError(404, 'One of the teams no longer exists');

  const isMainTeamRequestMatch = match.approvalStatus === 'pending' || match.approvalStatus === 'accepted';
  const userCanPickXiMode = Boolean(features.allowUserPlayingXiSetting) || req.user.role === 'superadmin';
  const effectiveFixedXI = isMainTeamRequestMatch
    ? true
    : (userCanPickXiMode && typeof body.fixedXI === 'boolean'
        ? body.fixedXI
        : resolveEffectiveFixedXI(req.user, features));

  if (body.home.playerIds.length === 0 && body.home.guests.length === 0) {
    if (isMainTeamRequestMatch && Array.isArray(match.xi?.home) && match.xi.home.length > 0) {
      body.home.playerIds = match.xi.home.filter((p) => !p.guest && p.player).map((p) => String(p.player));
    } else {
      const homePlayers = await Player.find({ team: home._id }).sort({ createdAt: 1, _id: 1 });
      if ((!effectiveFixedXI && homePlayers.length >= 2) || homePlayers.length === XI_SIZE) {
        body.home.playerIds = homePlayers.map((p) => String(p._id));
      }
    }
  }
  if (body.away.playerIds.length === 0 && body.away.guests.length === 0) {
    if (isMainTeamRequestMatch && Array.isArray(match.xi?.away) && match.xi.away.length > 0) {
      body.away.playerIds = match.xi.away.filter((p) => !p.guest && p.player).map((p) => String(p.player));
    } else {
      const awayPlayers = await Player.find({ team: away._id }).sort({ createdAt: 1, _id: 1 });
      if ((!effectiveFixedXI && awayPlayers.length >= 2) || awayPlayers.length === XI_SIZE) {
        body.away.playerIds = awayPlayers.map((p) => String(p._id));
      }
    }
  }
  match.fixedXI = effectiveFixedXI;
  if (match.tournament && body.tournamentRound) {
    match.tournamentRound = body.tournamentRound;
  }
  match.xi = {
    home: await buildXI(home, body.home, effectiveFixedXI),
    away: await buildXI(away, body.away, effectiveFixedXI),
  };

  const tossWinner = sid(match.toss.winner);
  const other = tossWinner === sid(match.homeTeam) ? match.awayTeam : match.homeTeam;
  const battingTeam = match.toss.decision === 'bat' ? match.toss.winner : other;
  const bowlingTeam = sid(battingTeam) === sid(match.homeTeam) ? match.awayTeam : match.homeTeam;
  await Innings.create({ match: match._id, number: 1, battingTeam, bowlingTeam });
  match.status = 'live';
  match.currentInnings = 1;
  await match.save();
  await audit(req.user, 'match.start', 'Match', match._id, { guests: body.home.guests.length + body.away.guests.length });
  res.json(await buildView(match, req.user));
}));

router.post('/:id/balls', wrap(async (req, res) => {
  const match = await getMatch(req.params.id);
  await requireManage(req.user, match);
  if (match.status !== 'live') throw new HttpError(409, 'Scoring is only available while the match is live');
  const input = parse(ballSchema, req.body);
  const innings = await currentInnings(match);
  const { cfg, deliveries, state } = await loadState(match, innings);

  const candidate = toBallCandidate(input);
  if (candidate.clientId && deliveries.some((d) => d.clientId === candidate.clientId)) {
    return res.status(200).json(await buildView(match, req.user));
  }
  const problem = validateBall(state, cfg, candidate);
  if (problem) throw new HttpError(400, problem);

  try {
    await Delivery.create(buildDeliveryDoc(match._id, innings._id, deliveries.length + 1, candidate, req.user._id));
  } catch (e) {
    if (e.code === 11000) throw new HttpError(409, 'Another scorer just added a ball. Refresh and try again');
    throw e;
  }
  const next = await loadState(match, innings);
  await syncSummary(innings, next.state);
  res.status(201).json(await buildView(match, req.user));
}));

router.post('/:id/balls/batch', wrap(async (req, res) => {
  const match = await getMatch(req.params.id);
  await requireManage(req.user, match);
  if (match.status !== 'live') throw new HttpError(409, 'Scoring is only available while the match is live');
  const { balls: rawBalls } = parse(batchBallsSchema, req.body);
  const innings = await currentInnings(match);
  const { cfg, deliveries } = await loadState(match, innings);

  const seenClientIds = new Set(deliveries.map((d) => d.clientId).filter(Boolean));
  const runningDeliveries = [...deliveries];
  const docsToInsert = [];
  for (let i = 0; i < rawBalls.length; i++) {
    const candidate = toBallCandidate(rawBalls[i]);
    if (candidate.clientId) {
      if (seenClientIds.has(candidate.clientId)) continue;
      seenClientIds.add(candidate.clientId);
    }
    const runningState = computeInnings(runningDeliveries, cfg);
    const problem = validateBall(runningState, cfg, candidate);
    if (problem) throw new HttpError(400, `Ball ${i + 1}: ${problem}`);
    runningDeliveries.push(candidate);
    docsToInsert.push(buildDeliveryDoc(match._id, innings._id, runningDeliveries.length, candidate, req.user._id));
  }

  if (docsToInsert.length > 0) {
    try {
      await Delivery.insertMany(docsToInsert);
    } catch (e) {
      if (e.code === 11000) throw new HttpError(409, 'Another scorer just added a ball. Refresh and try again');
      throw e;
    }
  }
  const next = await loadState(match, innings);
  await syncSummary(innings, next.state);
  res.status(201).json(await buildView(match, req.user));
}));

router.delete('/:id/balls/last', wrap(async (req, res) => {
  const match = await getMatch(req.params.id);
  await requireManage(req.user, match);
  if (match.status !== 'live') throw new HttpError(409, 'Undo is only available while the match is live');
  const innings = await currentInnings(match);
  const last = await Delivery.findOne({ innings: innings._id }).sort({ seq: -1 });
  if (!last) throw new HttpError(400, 'There are no balls to undo in this innings');
  const names = playerNames(match, await resolveMatchXI(match));
  await last.deleteOne();
  const { state } = await loadState(match, innings);
  await syncSummary(innings, state);
  await audit(req.user, 'score.undo', 'Match', match._id, {
    innings: innings.number,
    removed: { seq: last.seq, striker: names[last.striker], bowler: names[last.bowler], runs: last.runs, extra: last.extra, wicket: last.wicket?.type || null },
    scoreAfter: `${state.runs}/${state.wickets} (${state.overs})`,
  });
  res.json(await buildView(match, req.user));
}));

router.post('/:id/continue', wrap(async (req, res) => {
  const match = await getMatch(req.params.id);
  await requireManage(req.user, match);
  if (match.status !== 'live' || match.currentInnings !== 1) throw new HttpError(409, 'The second innings cannot be started now');
  const first = await Innings.findOne({ match: match._id, number: 1 });
  const { state } = await loadState(match, first);
  if (!state.completed) throw new HttpError(409, 'The first innings is not finished yet');
  await Innings.create({
    match: match._id,
    number: 2,
    battingTeam: first.bowlingTeam,
    bowlingTeam: first.battingTeam,
    target: state.runs + 1,
  });
  match.currentInnings = 2;
  await match.save();
  await audit(req.user, 'match.innings2', 'Match', match._id, { target: state.runs + 1 });
  res.json(await buildView(match, req.user));
}));

const finishSchema = z.object({ force: z.boolean().optional(), tieBreakWinner: oid.optional() });

async function appendValidatedBalls(match, innings, rawBalls, userId) {
  if (!Array.isArray(rawBalls) || rawBalls.length === 0) {
    return (await loadState(match, innings)).state;
  }
  const { cfg, deliveries } = await loadState(match, innings);
  const seenClientIds = new Set(deliveries.map((d) => d.clientId).filter(Boolean));
  const runningDeliveries = [...deliveries];
  const docsToInsert = [];
  for (let i = 0; i < rawBalls.length; i++) {
    const candidate = toBallCandidate(rawBalls[i]);
    if (candidate.clientId) {
      if (seenClientIds.has(candidate.clientId)) continue;
      seenClientIds.add(candidate.clientId);
    }
    const runningState = computeInnings(runningDeliveries, cfg);
    const problem = validateBall(runningState, cfg, candidate);
    if (problem) throw new HttpError(400, `Ball ${i + 1}: ${problem}`);
    runningDeliveries.push(candidate);
    docsToInsert.push(buildDeliveryDoc(match._id, innings._id, runningDeliveries.length, candidate, userId));
  }
  if (docsToInsert.length > 0) {
    try {
      await Delivery.insertMany(docsToInsert);
    } catch (e) {
      if (e.code === 11000) throw new HttpError(409, 'Another scorer just added a ball. Refresh and try again');
      throw e;
    }
  }
  const next = await loadState(match, innings);
  await syncSummary(innings, next.state);
  return next.state;
}

async function finalizeMatch(match, reqUser, { force, tieBreakWinner } = {}) {
  const inn1 = await Innings.findOne({ match: match._id, number: 1 });
  const inn2 = await Innings.findOne({ match: match._id, number: 2 });
  if (!inn1 || !inn2) throw new HttpError(409, 'The match can only be ended during the second innings');
  const s1 = (await loadState(match, inn1)).state;
  const s2 = (await loadState(match, inn2)).state;
  if (!s2.completed && !force) {
    throw new HttpError(409, 'The second innings is still in progress. Confirm that you want to end the match early', { code: 'INNINGS_IN_PROGRESS' });
  }

  const teams = await Team.find({ _id: { $in: [match.homeTeam, match.awayTeam] } }).select('name');
  const teamNames = Object.fromEntries(teams.map((t) => [sid(t._id), t.name]));
  const names = playerNames(match, await resolveMatchXI(match));

  const tied = s1.runs === s2.runs;
  let resolvedTieWinner = null;
  if (tied && tieBreakWinner) {
    if (![sid(match.homeTeam), sid(match.awayTeam)].includes(tieBreakWinner)) {
      throw new HttpError(400, 'The tie-breaker winner must be one of the two teams');
    }
    resolvedTieWinner = tieBreakWinner;
  }

  const result = computeResult({
    first: s1,
    second: s2,
    firstTeam: sid(inn1.battingTeam),
    secondTeam: sid(inn2.battingTeam),
    names: teamNames,
    tieBreakWinner: resolvedTieWinner,
  });
  const pom = pickPlayerOfMatch(
    [{ team: sid(inn1.battingTeam), state: s1 }, { team: sid(inn2.battingTeam), state: s2 }],
    [sid(inn1.bowlingTeam), sid(inn2.bowlingTeam)],
    result.winner
  );

  match.status = 'completed';
  match.completedAt = new Date();
  match.result = {
    winner: result.winner || undefined,
    tie: result.tie,
    byTieBreak: result.byTieBreak,
    marginType: result.margin.type,
    marginValue: result.margin.value,
    summary: result.summary,
  };
  if (pom) {
    const summaryParts = [];
    if (pom.balls || pom.runs) summaryParts.push(`${pom.runs} (${pom.balls})`);
    if (pom.wickets) summaryParts.push(`${pom.wickets}/${pom.runsConceded}`);
    match.playerOfMatch = { player: pom.id, name: names[pom.id], team: pom.team, points: pom.points, summary: summaryParts.join(' & ') };
  }
  await match.save();
  await syncSummary(inn1, s1);
  await syncSummary(inn2, s2);
  inn2.status = 'completed';
  await inn2.save();

  const snapshot = [inn1, inn2].map((inn, i) => ({
    number: inn.number,
    battingTeam: sid(inn.battingTeam),
    bowlingTeam: sid(inn.bowlingTeam),
    target: inn.target,
    state: decorate(i === 0 ? s1 : s2, names),
  }));
  await Scorecard.findOneAndUpdate(
    { match: match._id },
    { match: match._id, innings: snapshot, result: match.toObject().result, playerOfMatch: match.toObject().playerOfMatch },
    { upsert: true, new: true }
  );

  // If this match belongs to a tournament, automatically update team elimination / winner
  if (match.tournament && result.winner) {
    try {
      const tournament = await Tournament.findById(match.tournament);
      if (tournament) {
        const winnerId = sid(result.winner);
        const loserId = sid(match.homeTeam) === winnerId ? sid(match.awayTeam) : sid(match.homeTeam);

        const loserEntry = tournament.teams.find((t) => sid(t.team) === loserId);
        if (loserEntry && loserEntry.status === 'approved') {
          loserEntry.status = 'eliminated';
        }

        const isFinal = (match.tournamentRound || '').toLowerCase().includes('final') &&
          !(match.tournamentRound || '').toLowerCase().includes('semi') &&
          !(match.tournamentRound || '').toLowerCase().includes('quarter');
        if (isFinal) {
          tournament.teams.forEach((t) => {
            if (t.status === 'winner') t.status = 'approved';
          });
          const winnerEntry = tournament.teams.find((t) => sid(t.team) === winnerId);
          if (winnerEntry) {
            winnerEntry.status = 'winner';
            tournament.winningTeam = winnerEntry.team;
            tournament.winningTeamName = winnerEntry.name;
          }
          tournament.status = 'completed';
        } else if (tournament.status === 'upcoming') {
          tournament.status = 'live';
        }
        await tournament.save();
      }
    } catch (e) {
      console.warn('Could not auto-update tournament teams:', e);
    }
  }

  await audit(reqUser, 'match.finish', 'Match', match._id, { summary: result.summary, forced: !!force && !s2.completed });
  return buildView(match, reqUser);
}

router.post('/:id/finish', wrap(async (req, res) => {
  const match = await getMatch(req.params.id);
  await requireManage(req.user, match);
  const body = parse(finishSchema, req.body || {});
  if (match.status === 'completed') return res.json(await buildView(match, req.user));
  if (match.status !== 'live' || match.currentInnings !== 2) throw new HttpError(409, 'The match can only be ended during the second innings');
  res.json(await finalizeMatch(match, req.user, body));
}));

const completeLocalSchema = z.object({
  inn1Balls: z.array(ballSchema).max(650).optional().default([]),
  startSecondInnings: z.boolean().optional().default(false),
  inn2Balls: z.array(ballSchema).max(650).optional().default([]),
  finish: z.boolean().optional().default(false),
  force: z.boolean().optional(),
  tieBreakWinner: oid.optional(),
});

// Single-request upload of locally buffered 1st/2nd innings balls (and optional match finish)
router.post('/:id/complete-local', wrap(async (req, res) => {
  const match = await getMatch(req.params.id);
  await requireManage(req.user, match);
  const body = parse(completeLocalSchema, req.body || {});
  if (match.status === 'completed' && body.finish) {
    return res.json(await buildView(match, req.user));
  }
  if (match.status !== 'live') throw new HttpError(409, 'Match is not live');

  if (match.currentInnings === 1 && body.inn1Balls.length > 0) {
    const inn1 = await Innings.findOne({ match: match._id, number: 1 });
    if (!inn1) throw new HttpError(400, 'First innings not found');
    await appendValidatedBalls(match, inn1, body.inn1Balls, req.user._id);
  }

  if (match.currentInnings === 1 && (body.startSecondInnings || body.inn2Balls.length > 0 || body.finish)) {
    const first = await Innings.findOne({ match: match._id, number: 1 });
    const { state } = await loadState(match, first);
    if (!state.completed) throw new HttpError(409, 'The first innings is not finished yet');
    let second = await Innings.findOne({ match: match._id, number: 2 });
    if (!second) {
      second = await Innings.create({
        match: match._id,
        number: 2,
        battingTeam: first.bowlingTeam,
        bowlingTeam: first.battingTeam,
        target: state.runs + 1,
      });
    }
    match.currentInnings = 2;
    await match.save();
    await audit(req.user, 'match.innings2', 'Match', match._id, { target: state.runs + 1 });
  }

  if (match.currentInnings === 2 && body.inn2Balls.length > 0) {
    const inn2 = await Innings.findOne({ match: match._id, number: 2 });
    if (!inn2) throw new HttpError(400, 'Second innings not found');
    await appendValidatedBalls(match, inn2, body.inn2Balls, req.user._id);
  }

  if (body.finish) {
    if (match.currentInnings !== 2) throw new HttpError(409, 'The match can only be ended during the second innings');
    return res.json(await finalizeMatch(match, req.user, { force: body.force, tieBreakWinner: body.tieBreakWinner }));
  }

  res.json(await buildView(match, req.user));
}));

// Super Admin only: reopen a completed match to correct the scorecard (logged).
router.post('/:id/reopen', requireRole('superadmin'), wrap(async (req, res) => {
  const { reason } = parse(z.object({ reason: z.string().trim().min(5, 'Give a reason (at least 5 characters) for the correction').max(300) }), req.body);
  const match = await getMatch(req.params.id);
  if (match.status !== 'completed') throw new HttpError(409, 'Only completed matches can be reopened');
  const previous = match.result?.summary;
  match.status = 'live';
  match.completedAt = undefined;
  match.result = undefined;
  match.playerOfMatch = undefined;
  await match.save();
  await Scorecard.deleteOne({ match: match._id });
  await audit(req.user, 'match.reopen', 'Match', match._id, { reason, previousResult: previous });
  res.json(await buildView(match, req.user));
}));

const addMatchPlayerSchema = z.object({
  side: z.enum(['home', 'away']),
  name: z.string().trim().min(1, 'Enter the player name').max(60),
  role: z.enum(PLAYER_ROLES).optional().default('Batsman'),
  jerseyNumber: z.coerce.number().int().min(0).max(999).nullable().optional(),
});

// Add a player directly inside a live match
router.post('/:id/players', wrap(async (req, res) => {
  const match = await getMatch(req.params.id);
  await requireManage(req.user, match);
  if (match.status !== 'live') throw new HttpError(409, 'Players can only be added while the match is live');
  const body = parse(addMatchPlayerSchema, req.body || {});
  const list = match.xi?.[body.side] || [];
  if (list.length >= 30) throw new HttpError(400, 'Maximum 30 players reached for this team');
  if (list.some((p) => String(p.name || '').toLowerCase() === body.name.toLowerCase())) {
    throw new HttpError(400, `There is already a player named ${body.name}`);
  }

  const teamId = body.side === 'home' ? match.homeTeam : match.awayTeam;
  const teamDoc = await Team.findById(teamId);
  let playerEntry = {
    player: new mongoose.Types.ObjectId(),
    name: body.name,
    role: body.role,
    jerseyNumber: body.jerseyNumber ?? undefined,
    guest: true,
  };

  if (teamDoc && canManageTeam(req.user, teamDoc) && !teamDoc.isGuest && !teamDoc.isOpponent) {
    const existingCount = await Player.countDocuments({ team: teamDoc._id });
    if (existingCount < MAX_SQUAD) {
      const created = await Player.create({
        team: teamDoc._id,
        name: body.name,
        role: body.role,
        jerseyNumber: body.jerseyNumber ?? undefined,
      });
      playerEntry = {
        player: created._id,
        name: created.name,
        role: created.role,
        jerseyNumber: created.jerseyNumber ?? undefined,
      };
    }
  }

  match.xi[body.side].push(playerEntry);
  await match.save();
  res.status(201).json(await buildView(match, req.user));
}));

const updatePlayingXiSchema = z.object({
  side: z.enum(['home', 'away']),
  playerIds: z.array(oid).optional().default([]),
  keepGuestIds: z.array(oid).optional().default([]),
  guests: z.array(guestSchema).optional().default([]),
});

// Update Playing 11 / match squad mid-match (swap unused Player 11 with Player 12 from team squad)
router.put('/:id/playing-xi', wrap(async (req, res) => {
  const match = await getMatch(req.params.id);
  await requireManage(req.user, match);
  if (match.status === 'completed' || match.status === 'abandoned') {
    throw new HttpError(409, 'Playing 11 cannot be changed after the match has finished');
  }
  const body = parse(updatePlayingXiSchema, req.body || {});
  const teamId = body.side === 'home' ? match.homeTeam : match.awayTeam;
  const teamDoc = await Team.findById(teamId);
  if (!teamDoc) throw new HttpError(404, 'Team not found');

  const oldSideEntries = match.xi?.[body.side] || [];
  const oldSideById = new Map(oldSideEntries.map((e) => [sid(e.player), e]));

  // Find players on this side who have already batted or bowled so they stay locked in the XI
  const deliveries = await Delivery.find({ match: match._id }).select('striker nonStriker bowler').lean();
  const usedInDeliveries = new Set();
  for (const d of deliveries) {
    if (d.striker) usedInDeliveries.add(String(d.striker));
    if (d.nonStriker) usedInDeliveries.add(String(d.nonStriker));
    if (d.bowler) usedInDeliveries.add(String(d.bowler));
  }

  const keepGuestSet = new Set(body.keepGuestIds);
  const keptGuestEntries = [];
  for (const gid of keepGuestSet) {
    const existingGuest = oldSideById.get(gid);
    if (!existingGuest || !existingGuest.guest) {
      throw new HttpError(400, `${teamDoc.name}: one of the selected match guests no longer exists`);
    }
    keptGuestEntries.push({
      player: existingGuest.player,
      name: existingGuest.name,
      role: existingGuest.role,
      jerseyNumber: existingGuest.jerseyNumber,
      guest: true,
    });
  }

  const fixedXI = match.fixedXI !== false;
  const uniquePlayerIds = [...new Set(body.playerIds)];
  if (uniquePlayerIds.length !== body.playerIds.length) {
    throw new HttpError(400, `${teamDoc.name}: a player is selected twice`);
  }

  const totalSelected = uniquePlayerIds.length + keptGuestEntries.length + body.guests.length;
  if (fixedXI) {
    if (totalSelected !== XI_SIZE) {
      throw new HttpError(400, `${teamDoc.name}: select exactly ${XI_SIZE} players for Playing 11 (currently ${totalSelected} selected)`);
    }
  } else {
    if (totalSelected < 2) throw new HttpError(400, `${teamDoc.name}: select at least 2 players for the match`);
    if (totalSelected > 30) throw new HttpError(400, `${teamDoc.name}: cannot exceed 30 players for a match`);
  }

  const nextSelectedIdSet = new Set([...uniquePlayerIds, ...keepGuestSet]);
  for (const [pid, entry] of oldSideById.entries()) {
    if (usedInDeliveries.has(pid) && !nextSelectedIdSet.has(pid)) {
      throw new HttpError(400, `${entry.name || 'This player'} has already batted or bowled in this match and cannot be removed from Playing 11`);
    }
  }

  const docs = await Player.find({ _id: { $in: uniquePlayerIds }, team: teamDoc._id });
  if (docs.length !== uniquePlayerIds.length) {
    throw new HttpError(400, `${teamDoc.name}: one of the selected players does not belong to this team`);
  }
  const byId = new Map(docs.map((d) => [String(d._id), d]));
  const nextEntries = uniquePlayerIds.map((pid) => {
    const p = byId.get(pid);
    return { player: p._id, name: p.name, role: p.role, jerseyNumber: p.jerseyNumber ?? undefined };
  });
  keptGuestEntries.forEach((g) => nextEntries.push(g));
  body.guests.forEach((g) => nextEntries.push({
    player: new mongoose.Types.ObjectId(),
    name: g.name,
    role: g.role,
    guest: true,
  }));

  const seenNames = new Set();
  for (const e of nextEntries) {
    const key = String(e.name || '').trim().toLowerCase();
    if (seenNames.has(key)) {
      throw new HttpError(400, `${teamDoc.name}: two players are named "${e.name}". Use different names`);
    }
    seenNames.add(key);
  }

  match.xi[body.side] = nextEntries;
  match.markModified('xi');
  await match.save();
  await audit(req.user, 'match.xi.update', 'Match', match._id, {
    side: body.side,
    team: teamDoc.name,
    count: nextEntries.length,
  });
  res.json(await buildView(match, req.user));
}));

const updateMatchPlayerSchema = z.object({
  name: z.string().trim().min(1, 'Enter the player name').max(60),
  role: z.enum(PLAYER_ROLES).optional(),
  jerseyNumber: z.coerce.number().int().min(0).max(999).nullable().optional(),
});

// Edit an active/squad player's details directly during a match (updates match.xi and Team roster if owned)
router.patch('/:id/players/:playerId', wrap(async (req, res) => {
  const match = await getMatch(req.params.id);
  await requireManage(req.user, match);
  if (match.status === 'completed' || match.status === 'abandoned') {
    throw new HttpError(409, 'Players cannot be edited after the match has finished');
  }
  const { playerId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(playerId)) throw new HttpError(404, 'Player not found');
  const body = parse(updateMatchPlayerSchema, req.body || {});

  let side = null;
  let idx = (match.xi?.home || []).findIndex((p) => sid(p.player) === playerId);
  if (idx >= 0) {
    side = 'home';
  } else {
    idx = (match.xi?.away || []).findIndex((p) => sid(p.player) === playerId);
    if (idx >= 0) side = 'away';
  }

  let squadPlayerDoc = null;
  if (!side) {
    squadPlayerDoc = await Player.findOne({ _id: playerId, team: { $in: [match.homeTeam, match.awayTeam] } });
    if (!squadPlayerDoc) throw new HttpError(404, 'Player not found in this match');
    side = sid(squadPlayerDoc.team) === sid(match.homeTeam) ? 'home' : 'away';
  }

  const teamId = side === 'home' ? match.homeTeam : match.awayTeam;
  const resolvedXI = await resolveMatchXI(match);
  const sidePlayers = resolvedXI[side] || [];
  if (sidePlayers.some((p) => sid(p.player) !== playerId && String(p.name || '').toLowerCase() === body.name.toLowerCase())) {
    throw new HttpError(400, `There is already a player named ${body.name}`);
  }

  if (idx >= 0) {
    const entry = match.xi[side][idx];
    entry.name = body.name;
    if (body.role !== undefined) entry.role = body.role;
    if (body.jerseyNumber !== undefined) entry.jerseyNumber = body.jerseyNumber ?? undefined;
  } else if (squadPlayerDoc) {
    match.xi[side].push({
      player: squadPlayerDoc._id,
      name: body.name,
      role: body.role || squadPlayerDoc.role,
      jerseyNumber: body.jerseyNumber !== undefined ? (body.jerseyNumber ?? undefined) : squadPlayerDoc.jerseyNumber,
    });
  }
  await match.save();

  const teamDoc = await Team.findById(teamId);
  if (teamDoc && canManageTeam(req.user, teamDoc)) {
    const patch = { name: body.name };
    if (body.role !== undefined) patch.role = body.role;
    if (body.jerseyNumber !== undefined) patch.jerseyNumber = body.jerseyNumber ?? null;
    await Player.findOneAndUpdate({ _id: playerId, team: teamDoc._id }, { $set: patch });
  }

  res.json(await buildView(match, req.user));
}));

export default router;
