/**
 * Admin service: platform overview, tenant management, and user/API-key provisioning.
 */
const bcrypt = require('bcrypt');
const mongoose = require('mongoose');
const Tenant = require('../models/Tenant');
const User = require('../models/User');
const File = require('../models/File');
const authService = require('./auth.service');

async function getOverview() {
  const [tenants, users, fileStats] = await Promise.all([
    Tenant.countDocuments(),
    User.countDocuments(),
    File.aggregate([
      { $match: { status: { $ne: 'deleted' } } },
      { $group: { _id: null, count: { $sum: 1 }, totalBytes: { $sum: '$sizeBytes' } } },
    ]),
  ]);
  const fs = fileStats[0] ?? { count: 0, totalBytes: 0 };
  return {
    tenants,
    users,
    files: fs.count,
    totalBytes: fs.totalBytes,
  };
}

async function listTenants() {
  const [tenants, userCounts, fileCounts] = await Promise.all([
    Tenant.find().sort({ createdAt: -1 }).lean(),
    User.aggregate([{ $group: { _id: '$tenantId', count: { $sum: 1 } } }]),
    File.aggregate([
      { $match: { status: { $ne: 'deleted' } } },
      { $group: { _id: '$tenantId', count: { $sum: 1 }, totalBytes: { $sum: '$sizeBytes' } } },
    ]),
  ]);

  const uMap = new Map(userCounts.map((x) => [String(x._id), x.count]));
  const fMap = new Map(fileCounts.map((x) => [String(x._id), { count: x.count, bytes: x.totalBytes }]));

  return tenants.map((t) => {
    const id = String(t._id);
    const f = fMap.get(id) ?? { count: 0, bytes: 0 };
    return {
      id,
      name: t.name,
      status: t.status,
      userCount: uMap.get(id) ?? 0,
      fileCount: f.count,
      totalBytes: f.bytes,
      createdAt: t.createdAt,
    };
  });
}

async function createTenant({ name }) {
  const tenant = await Tenant.create({ name: name.trim(), status: 'active' });
  return {
    id: tenant._id.toString(),
    name: tenant.name,
    status: tenant.status,
    userCount: 0,
    fileCount: 0,
    totalBytes: 0,
    createdAt: tenant.createdAt,
  };
}

async function updateTenant(tenantId, { name, status }) {
  if (!mongoose.Types.ObjectId.isValid(tenantId)) {
    const err = new Error('Invalid tenant id');
    err.status = 400;
    throw err;
  }
  const updates = {};
  if (name !== undefined) updates.name = name.trim();
  if (status !== undefined) updates.status = status;
  const tenant = await Tenant.findByIdAndUpdate(tenantId, { $set: updates }, { new: true }).lean();
  if (!tenant) {
    const err = new Error('Tenant not found');
    err.status = 404;
    throw err;
  }
  return {
    id: String(tenant._id),
    name: tenant.name,
    status: tenant.status,
    createdAt: tenant.createdAt,
  };
}

async function listUsers() {
  const users = await User.find()
    .select('email name role status tenantId apiKeyLookupId createdAt')
    .populate('tenantId', 'name status')
    .sort({ createdAt: -1 })
    .lean();

  return users.map((u) => {
    const tenant = u.tenantId && typeof u.tenantId === 'object' ? u.tenantId : null;
    return {
      id: String(u._id),
      email: u.email,
      name: u.name ?? null,
      role: u.role || 'member',
      status: u.status || 'active',
      tenantId: tenant ? String(tenant._id) : String(u.tenantId),
      tenantName: tenant?.name ?? null,
      apiKeyActive: Boolean(u.apiKeyLookupId),
      apiKeyHint: u.apiKeyLookupId ? `fm_${String(u.apiKeyLookupId).slice(0, 8)}…` : null,
      createdAt: u.createdAt,
    };
  });
}

async function createUser({ email, password, name, tenantId, role }) {
  if (!mongoose.Types.ObjectId.isValid(tenantId)) {
    const err = new Error('Invalid tenantId');
    err.status = 400;
    throw err;
  }
  const tenant = await Tenant.findById(tenantId);
  if (!tenant) {
    const err = new Error('Tenant not found');
    err.status = 404;
    throw err;
  }
  const normalized = email.toLowerCase().trim();
  const existing = await User.findOne({ email: normalized });
  if (existing) {
    const err = new Error('Email already exists');
    err.status = 409;
    throw err;
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({
    email: normalized,
    passwordHash,
    name: name?.trim() || undefined,
    role: role || 'member',
    status: 'active',
    tenantId: tenant._id,
  });
  return {
    id: user._id.toString(),
    email: user.email,
    name: user.name ?? null,
    role: user.role,
    status: user.status,
    tenantId: tenant._id.toString(),
    tenantName: tenant.name,
    apiKeyActive: false,
    apiKeyHint: null,
    createdAt: user.createdAt,
  };
}

async function updateUser(actorUserId, userId, { name, role, status, tenantId, password }) {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    const err = new Error('Invalid user id');
    err.status = 400;
    throw err;
  }
  if (String(actorUserId) === String(userId)) {
    if (status === 'disabled') {
      const err = new Error('You cannot disable your own admin account');
      err.status = 400;
      throw err;
    }
    if (role && role !== 'admin') {
      const err = new Error('You cannot demote your own admin account');
      err.status = 400;
      throw err;
    }
  }

  const updates = {};
  if (name !== undefined) updates.name = name.trim();
  if (role !== undefined) updates.role = role;
  if (status !== undefined) updates.status = status;
  if (tenantId !== undefined) {
    if (!mongoose.Types.ObjectId.isValid(tenantId)) {
      const err = new Error('Invalid tenantId');
      err.status = 400;
      throw err;
    }
    const tenant = await Tenant.findById(tenantId);
    if (!tenant) {
      const err = new Error('Tenant not found');
      err.status = 404;
      throw err;
    }
    updates.tenantId = tenant._id;
  }
  if (password) {
    updates.passwordHash = await bcrypt.hash(password, 10);
  }

  const user = await User.findByIdAndUpdate(userId, { $set: updates }, { new: true })
    .select('email name role status tenantId apiKeyLookupId createdAt')
    .populate('tenantId', 'name')
    .lean();

  if (!user) {
    const err = new Error('User not found');
    err.status = 404;
    throw err;
  }

  const tenant = user.tenantId && typeof user.tenantId === 'object' ? user.tenantId : null;
  return {
    id: String(user._id),
    email: user.email,
    name: user.name ?? null,
    role: user.role || 'member',
    status: user.status || 'active',
    tenantId: tenant ? String(tenant._id) : String(user.tenantId),
    tenantName: tenant?.name ?? null,
    apiKeyActive: Boolean(user.apiKeyLookupId),
    apiKeyHint: user.apiKeyLookupId ? `fm_${String(user.apiKeyLookupId).slice(0, 8)}…` : null,
    createdAt: user.createdAt,
  };
}

module.exports = {
  getOverview,
  listTenants,
  createTenant,
  updateTenant,
  listUsers,
  createUser,
  updateUser,
  createUserApiKey: authService.createApiKey,
  revokeUserApiKey: authService.revokeApiKey,
};
