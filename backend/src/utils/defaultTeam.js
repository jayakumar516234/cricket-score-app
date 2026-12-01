import { Team, generateTeamCode } from '../models/Team.js';
import { Player } from '../models/Player.js';
import { User } from '../models/User.js';
import { config } from '../config.js';

export const DEFAULT_TEAM_PLAYER_COUNT = 15;

function defaultRoleForIndex(i) {
  if (i < 4) return 'Batsman';
  if (i === 4) return 'Wicket Keeper';
  if (i < 8) return 'All-rounder';
  return 'Bowler';
}

async function uniqueTeamName(baseRaw) {
  const cleaned = (baseRaw || 'My Team').trim().replace(/\s+/g, ' ');
  const base = cleaned.slice(0, 50) || 'My Team';
  const suffixBase = /\b(xi|team|club|cc)$/i.test(base) ? base : `${base} XI`;
  let candidate = suffixBase.slice(0, 60);
  let counter = 2;
  while (await Team.findOne({ name: candidate }).collation({ locale: 'en', strength: 2 }).select('_id')) {
    const tag = ` ${counter++}`;
    candidate = `${suffixBase.slice(0, 60 - tag.length)}${tag}`;
  }
  return candidate;
}

/**
 * Ensures a normal user ('user' or 'teamadmin') gets a default team with 15 players
 * automatically on first sign-up / sign-in / admin creation if they don't already have one.
 */
export async function ensureDefaultTeamForUser(user) {
  if (!user) return null;
  if (config.nodeEnv === 'test' && process.env.AUTO_DEFAULT_TEAM !== 'true') {
    return null;
  }
  if (user.role !== 'user' && user.role !== 'teamadmin') {
    return null;
  }
  if (user.defaultTeamProvisioned) {
    return null;
  }

  const existing = await Team.findOne({
    createdBy: user._id,
    isGuest: { $ne: true },
    isOpponent: { $ne: true },
  }).select('_id');

  if (existing) {
    await User.updateOne({ _id: user._id }, { $set: { defaultTeamProvisioned: true } });
    user.defaultTeamProvisioned = true;
    return existing;
  }

  const name = await uniqueTeamName(user.name || user.username || 'Cricket');
  let code;
  while (!code || (await Team.exists({ code }))) {
    code = generateTeamCode(false);
  }

  let team;
  try {
    team = await Team.create({
      name,
      code,
      logo: '',
      location: '',
      description: '',
      ballType: 'Leather Ball',
      createdBy: user._id,
      isGuest: false,
      isOpponent: false,
    });
  } catch (err) {
    if (err?.code === 11000) {
      const retryName = await uniqueTeamName(`${user.name || user.username} ${Date.now().toString().slice(-4)}`);
      team = await Team.create({
        name: retryName,
        code,
        logo: '',
        location: '',
        description: '',
        ballType: 'Leather Ball',
        createdBy: user._id,
        isGuest: false,
        isOpponent: false,
      });
    } else {
      throw err;
    }
  }

  try {
    const players = Array.from({ length: DEFAULT_TEAM_PLAYER_COUNT }, (_, i) => ({
      team: team._id,
      name: `Player ${i + 1}`,
      photo: '',
      age: null,
      jerseyNumber: null,
      role: defaultRoleForIndex(i),
      battingStyle: '',
      bowlingStyle: '',
    }));
    await Player.insertMany(players);
    await User.updateOne({ _id: user._id }, { $set: { defaultTeamProvisioned: true } });
    user.defaultTeamProvisioned = true;
  } catch (err) {
    await Team.deleteOne({ _id: team._id }).catch(() => {});
    throw err;
  }

  return team;
}

/**
 * Provisions default 15-player teams for any existing normal users who signed up
 * before auto-provisioning was enabled and still have no official team.
 */
export async function provisionMissingDefaultTeamsForAllUsers() {
  if (config.nodeEnv === 'test' && process.env.AUTO_DEFAULT_TEAM !== 'true') {
    return;
  }
  const pendingUsers = await User.find({
    role: { $in: ['user', 'teamadmin'] },
    defaultTeamProvisioned: { $ne: true },
  });
  for (const u of pendingUsers) {
    await ensureDefaultTeamForUser(u).catch(() => {});
  }
}
