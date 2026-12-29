// Super Admin and Admin: manage accounts and track user activity.
import { Router } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models/User.js';
import { Team } from '../models/Team.js';
import { Match } from '../models/Match.js';
import { config } from '../config.js';
import { getFeatureFlags, normalizeUserTournamentFormats } from '../models/AppConfig.js';
import { requireAuth, requireRole, publicUser, signImpersonationToken } from '../middleware/auth.js';
import { HttpError, parse, wrap, escapeRegex, pageParams } from '../utils/http.js';
import { audit } from '../utils/audit.js';
import { signupFields, assertUnique, hashResetToken, buildWhatsAppResetUrl } from './auth.js';
import { ensureDefaultTeamForUser, provisionMissingDefaultTeamsForAllUsers } from '../utils/defaultTeam.js';

const router = Router();
router.use(requireAuth, requireRole('superadmin', 'admin'));

const createSchema = z.object({
  ...signupFields,
  role: z.enum(['admin', 'teamadmin', 'user', 'viewer']).optional().default('user'),
  fixedXI: z.boolean().nullable().optional(),
  tournamentFormats: z.array(z.enum(['knockout', 'league', 'flexible'])).nullable().optional(),
  viewTeam: z.string().optional().nullable(),
  assignTeam: z.string().optional().nullable(),
});

const updateSchema = z.object({
  name: signupFields.name.optional(),
  username: signupFields.username.optional(),
  phone: signupFields.phone.optional(),
  password: signupFields.password.optional(),
  role: z.enum(['admin', 'teamadmin', 'user', 'viewer']).optional(),
  active: z.boolean().optional(),
  fixedXI: z.boolean().nullable().optional(),
  tournamentFormats: z.array(z.enum(['knockout', 'league', 'flexible'])).nullable().optional(),
  viewTeam: z.string().optional().nullable(),
  assignTeam: z.string().optional().nullable(),
});

// Lightweight teams list for dropdowns when creating/editing users
router.get('/teams-list', wrap(async (_req, res) => {
  const teams = await Team.find({ isGuest: { $ne: true } })
    .select('name code location createdBy')
    .sort({ name: 1 })
    .lean();
  res.json({
    teams: teams.map((t) => ({
      id: String(t._id),
      name: t.name,
      code: t.code,
      location: t.location,
      createdBy: t.createdBy ? String(t.createdBy) : null,
    })),
  });
}));

router.get('/', wrap(async (req, res) => {
  await provisionMissingDefaultTeamsForAllUsers();
  const { page, limit, skip } = pageParams(req.query);
  const filter = {};
  if (req.query.search) {
    const rx = new RegExp(escapeRegex(String(req.query.search)), 'i');
    filter.$or = [{ name: rx }, { username: rx }, { phone: rx }, { email: rx }];
  }
  if (req.query.online === 'true') {
    filter.lastActiveAt = { $gte: new Date(Date.now() - 5 * 60 * 1000) };
  }
  const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);
  const [items, total, onlineTotal, features] = await Promise.all([
    User.find(filter).sort({ lastActiveAt: -1, createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
    User.countDocuments({ lastActiveAt: { $gte: fiveMinAgo } }),
    getFeatureFlags(),
  ]);
  const ids = items.map((u) => u._id);
  const owned = await Team.find({ createdBy: { $in: ids } }).select('name createdBy').sort({ name: 1 });
  const byOwner = {};
  owned.forEach((t) => { (byOwner[String(t.createdBy)] ||= []).push({ id: String(t._id), name: t.name }); });
  const viewTeams = await Team.find({ _id: { $in: items.filter((u) => u.viewTeam).map((u) => u.viewTeam) } }).select('name code');
  const vm = Object.fromEntries(viewTeams.map((t) => [String(t._id), { id: String(t._id), name: t.name, code: t.code }]));
  res.json({
    items: items.map((u) => ({
      ...publicUser(u, features),
      teams: byOwner[String(u._id)] || [],
      teamCount: (byOwner[String(u._id)] || []).length,
      viewTeamInfo: u.viewTeam ? vm[String(u.viewTeam)] || null : null,
    })),
    total,
    onlineTotal,
    page,
    pages: Math.ceil(total / limit) || 1,
  });
}));

router.post('/', wrap(async (req, res) => {
  const data = parse(createSchema, req.body);
  if (req.user.role !== 'superadmin' && data.role === 'admin') {
    throw new HttpError(403, 'Only Super Admin can create Admin accounts');
  }
  await assertUnique(data);
  const hasCustomXi = typeof data.fixedXI === 'boolean';
  const customFormats = data.role === 'viewer' ? null : normalizeUserTournamentFormats(data.tournamentFormats);
  const user = await User.create({
    name: data.name,
    username: data.username,
    phone: data.phone,
    passwordHash: await bcrypt.hash(data.password, 10),
    role: data.role || 'user',
    fixedXI: hasCustomXi ? data.fixedXI : null,
    fixedXICustom: hasCustomXi,
    fixedXISetByAdmin: hasCustomXi,
    tournamentFormats: customFormats,
    viewTeam: data.role === 'viewer' && data.viewTeam ? data.viewTeam : null,
  });

  if (data.assignTeam && (user.role === 'user' || user.role === 'teamadmin')) {
    await Team.updateOne({ _id: data.assignTeam }, { $set: { createdBy: user._id } });
    user.defaultTeamProvisioned = true;
    await user.save();
  } else if (user.role === 'user' || user.role === 'teamadmin') {
    await ensureDefaultTeamForUser(user).catch((err) => {
      console.warn('Could not auto-create default team for user:', err?.message);
    });
  }

  const features = await getFeatureFlags();
  await audit(req.user, 'user.create', 'User', user._id, { username: user.username, phone: user.phone, role: user.role });
  res.status(201).json({ user: publicUser(user, features) });
}));

router.put('/:id', wrap(async (req, res) => {
  const data = parse(updateSchema, req.body);
  const user = await User.findById(req.params.id);
  if (!user) throw new HttpError(404, 'User not found');
  if (user.role === 'superadmin') throw new HttpError(403, 'The Super Admin account cannot be changed here');
  if (req.user.role !== 'superadmin' && user.role === 'admin') {
    throw new HttpError(403, 'Only Super Admin can edit Admin accounts');
  }
  if (req.user.role !== 'superadmin' && data.role === 'admin') {
    throw new HttpError(403, 'Only Super Admin can assign Admin role');
  }
  if (data.username && data.username !== user.username) {
    await assertUnique({ username: data.username }, user._id);
    user.username = data.username;
  }
  if (data.phone && data.phone !== user.phone) {
    await assertUnique({ phone: data.phone }, user._id);
    user.phone = data.phone;
  }
  if (data.name !== undefined) user.name = data.name;
  if (data.role !== undefined) user.role = data.role;
  if (data.active !== undefined) user.active = data.active;
  if (data.fixedXI === null) {
    user.fixedXI = null;
    user.fixedXICustom = false;
    user.fixedXISetByAdmin = false;
  } else if (typeof data.fixedXI === 'boolean') {
    user.fixedXI = data.fixedXI;
    user.fixedXICustom = true;
    user.fixedXISetByAdmin = true;
  }
  if (data.tournamentFormats !== undefined) {
    user.tournamentFormats = data.tournamentFormats === null ? null : normalizeUserTournamentFormats(data.tournamentFormats);
  }
  if (data.password) user.passwordHash = await bcrypt.hash(data.password, 10);
  if (data.viewTeam !== undefined) {
    user.viewTeam = data.viewTeam || null;
  }
  await user.save();

  const features = await getFeatureFlags();
  if (data.fixedXI !== undefined) {
    const effFixed = user.fixedXICustom
      ? user.fixedXI !== false
      : (features.defaultPlayingXiMode || 'any') === 'fixed';
    await Match.updateMany({ createdBy: user._id, status: 'scheduled' }, { $set: { fixedXI: effFixed } });
  }

  if (data.assignTeam && (user.role === 'user' || user.role === 'teamadmin')) {
    await Team.updateOne({ _id: data.assignTeam }, { $set: { createdBy: user._id } });
    if (!user.defaultTeamProvisioned) {
      user.defaultTeamProvisioned = true;
      await user.save();
    }
  }

  const { password, ...safe } = data;
  await audit(req.user, 'user.update', 'User', user._id, { ...safe, passwordChanged: !!password });
  res.json({ user: publicUser(user, features) });
}));

// Super Admin only: log in directly as a selected user without affecting the user's real session
router.post('/:id/impersonate', requireRole('superadmin'), wrap(async (req, res) => {
  const target = await User.findById(req.params.id);
  if (!target) throw new HttpError(404, 'User not found');
  if (target.role === 'superadmin') throw new HttpError(403, 'Cannot log in as a Super Admin account');
  if (!target.active) throw new HttpError(400, 'This account is disabled. Enable it before signing in.');

  if ((target.role === 'user' || target.role === 'teamadmin') && !target.defaultTeamProvisioned) {
    await ensureDefaultTeamForUser(target).catch(() => {});
  }

  const [token, features] = await Promise.all([
    Promise.resolve(signImpersonationToken(target, req.user)),
    getFeatureFlags(),
  ]);
  await audit(req.user, 'user.impersonate', 'User', target._id, {
    username: target.username,
    name: target.name,
    role: target.role,
  });

  res.json({ token, user: publicUser(target, features) });
}));

// Admin / Super Admin generates a 15-minute single-use password reset link to send to the user on WhatsApp
router.post('/:id/reset-link', wrap(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new HttpError(404, 'User not found');
  if (user.role === 'superadmin') throw new HttpError(403, 'Cannot generate reset links for Super Admin here');
  if (req.user.role !== 'superadmin' && user.role === 'admin') {
    throw new HttpError(403, 'Only Super Admin can generate reset links for Admin accounts');
  }
  if (!user.active) {
    throw new HttpError(400, 'This account is disabled. Enable it before resetting password.');
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
  user.resetTokenHash = hashResetToken(rawToken);
  user.resetTokenExpiresAt = expiresAt;
  await user.save();

  const origin = (
    req.get('origin') ||
    req.get('referer')?.match(/^https?:\/\/[^/]+/i)?.[0] ||
    config.clientOrigin ||
    'http://localhost:5173'
  ).replace(/\/+$/, '');
  const resetUrl = `${origin}/reset-password/${rawToken}`;
  const whatsappUrl = buildWhatsAppResetUrl({
    phone: user.phone,
    resetUrl,
    userName: user.name,
  });

  await audit(req.user, 'user.reset_link.create', 'User', user._id, {
    username: user.username,
    phone: user.phone || '',
  });

  res.json({
    ok: true,
    resetUrl,
    whatsappUrl,
    phone: user.phone || null,
    userName: user.name,
    username: user.username || null,
    expiresAt,
  });
}));

router.delete('/:id', wrap(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new HttpError(404, 'User not found');
  if (user.role === 'superadmin') throw new HttpError(403, 'The Super Admin account cannot be deleted');
  if (req.user.role !== 'superadmin' && user.role === 'admin') {
    throw new HttpError(403, 'Only Super Admin can delete Admin accounts');
  }
  await user.deleteOne();
  await audit(req.user, 'user.delete', 'User', user._id, { username: user.username, phone: user.phone });
  res.json({ ok: true });
}));

export default router;
