/**
 * Registration and login: creates tenant + user, issues JWT.
 * Optional per-user API keys (`fm_<lookup>_<secret>`) for server-to-server calls via `X-Api-Key`.
 */
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const config = require('../config');
const Tenant = require('../models/Tenant');
const User = require('../models/User');

const API_KEY_RE = /^fm_([a-f0-9]{24})_([a-f0-9]{64})$/i;

function signToken(userId, tenantId, role = 'member') {
  return jwt.sign({ sub: userId, tenantId, role }, config.jwtSecret, { expiresIn: '7d' });
}

async function register({ email, password, name, tenantName }) {
  if (!config.allowPublicRegister) {
    const err = new Error('Public registration is disabled. Contact an administrator.');
    err.status = 403;
    throw err;
  }
  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    const err = new Error('Email already registered');
    err.status = 409;
    throw err;
  }
  const tenant = await Tenant.create({ name: tenantName, status: 'active' });
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({
    email: email.toLowerCase(),
    passwordHash,
    name,
    role: 'member',
    status: 'active',
    tenantId: tenant._id,
  });
  const accessToken = signToken(user._id.toString(), tenant._id.toString(), user.role);
  return { accessToken, tokenType: 'Bearer' };
}

async function login({ email, password }) {
  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user) {
    const err = new Error('Invalid credentials');
    err.status = 401;
    throw err;
  }
  if (user.status === 'disabled') {
    const err = new Error('Account is disabled. Contact an administrator.');
    err.status = 403;
    throw err;
  }
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    const err = new Error('Invalid credentials');
    err.status = 401;
    throw err;
  }
  const tenant = await Tenant.findById(user.tenantId).select('status');
  if (tenant?.status === 'suspended') {
    const err = new Error('Organization is suspended. Contact an administrator.');
    err.status = 403;
    throw err;
  }
  const accessToken = signToken(
    user._id.toString(),
    user.tenantId.toString(),
    user.role || 'member',
  );
  return { accessToken, tokenType: 'Bearer' };
}

/**
 * Validates `X-Api-Key` value; returns user context or null.
 */
async function authenticateApiKey(headerValue) {
  const raw = String(headerValue ?? '').trim();
  const m = raw.match(API_KEY_RE);
  if (!m) return null;
  const lookupId = m[1].toLowerCase();
  const secret = m[2].toLowerCase();
  const user = await User.findOne({ apiKeyLookupId: lookupId });
  if (!user?.apiKeyHash || user.status === 'disabled') return null;
  const ok = await bcrypt.compare(secret, user.apiKeyHash);
  if (!ok) return null;
  const tenant = await Tenant.findById(user.tenantId).select('status');
  if (tenant?.status === 'suspended') return null;
  return {
    userId: user._id.toString(),
    tenantId: user.tenantId.toString(),
    role: user.role || 'member',
  };
}

async function getMe(userId) {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    const err = new Error('Invalid user');
    err.status = 400;
    throw err;
  }
  const user = await User.findById(userId).select('email name tenantId role status');
  if (!user) {
    const err = new Error('User not found');
    err.status = 404;
    throw err;
  }
  return {
    userId: user._id.toString(),
    email: user.email,
    name: user.name ?? null,
    tenantId: user.tenantId.toString(),
    role: user.role || 'member',
    status: user.status || 'active',
  };
}

async function ensureAdminSeeded() {
  const { email, password, tenantName } = config.admin;
  if (!email || !password) return;
  const normalized = email.toLowerCase();
  const existing = await User.findOne({ email: normalized });
  if (existing) {
    let changed = false;
    if (existing.role !== 'admin') {
      existing.role = 'admin';
      changed = true;
    }
    if (existing.status !== 'active') {
      existing.status = 'active';
      changed = true;
    }
    if (changed) {
      await existing.save();
      console.log(`[auth] promoted admin user: ${normalized}`);
    }
    return;
  }
  let tenant = await Tenant.findOne({ name: tenantName });
  if (!tenant) {
    tenant = await Tenant.create({ name: tenantName, status: 'active' });
  }
  const passwordHash = await bcrypt.hash(password, 10);
  await User.create({
    email: normalized,
    passwordHash,
    name: 'Administrator',
    role: 'admin',
    status: 'active',
    tenantId: tenant._id,
  });
  console.log(`[auth] seeded admin user: ${normalized}`);
}

function generateApiKeyMaterial() {
  const lookupId = crypto.randomBytes(12).toString('hex');
  const secret = crypto.randomBytes(32).toString('hex');
  const fullKey = `fm_${lookupId}_${secret}`;
  return { lookupId, secret, fullKey };
}

/**
 * Creates or rotates the API key for this user. Returns plaintext key once.
 */
async function createApiKey(userId) {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    const err = new Error('Invalid user');
    err.status = 400;
    throw err;
  }
  const user = await User.findById(userId);
  if (!user) {
    const err = new Error('User not found');
    err.status = 404;
    throw err;
  }
  const { lookupId, secret, fullKey } = generateApiKeyMaterial();
  const apiKeyHash = await bcrypt.hash(secret, 10);
  user.apiKeyLookupId = lookupId;
  user.apiKeyHash = apiKeyHash;
  await user.save();
  return { apiKey: fullKey, hint: `fm_${lookupId.slice(0, 8)}…` };
}

async function revokeApiKey(userId) {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    const err = new Error('Invalid user');
    err.status = 400;
    throw err;
  }
  await User.findByIdAndUpdate(userId, { $unset: { apiKeyLookupId: 1, apiKeyHash: 1 } });
}

async function getApiKeyStatus(userId) {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    const err = new Error('Invalid user');
    err.status = 400;
    throw err;
  }
  const user = await User.findById(userId).select('apiKeyLookupId');
  if (!user) {
    const err = new Error('User not found');
    err.status = 404;
    throw err;
  }
  const active = Boolean(user.apiKeyLookupId);
  const hint = active ? `fm_${String(user.apiKeyLookupId).slice(0, 8)}…` : null;
  return { active, hint };
}

module.exports = {
  register,
  login,
  getMe,
  ensureAdminSeeded,
  signToken,
  authenticateApiKey,
  createApiKey,
  revokeApiKey,
  getApiKeyStatus,
};
