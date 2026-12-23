const adminService = require('../services/admin.service');
const settingsService = require('../services/settings.service');
const { asyncHandler } = require('../utils/asyncHandler');

const overview = asyncHandler(async (req, res) => {
  const result = await adminService.getOverview();
  res.json(result);
});

const listTenants = asyncHandler(async (req, res) => {
  const items = await adminService.listTenants();
  res.json({ items });
});

const createTenant = asyncHandler(async (req, res) => {
  const item = await adminService.createTenant(req.body);
  res.status(201).json(item);
});

const updateTenant = asyncHandler(async (req, res) => {
  const item = await adminService.updateTenant(req.params.id, req.body);
  res.json(item);
});

const listUsers = asyncHandler(async (req, res) => {
  const items = await adminService.listUsers();
  res.json({ items });
});

const createUser = asyncHandler(async (req, res) => {
  const item = await adminService.createUser(req.body);
  res.status(201).json(item);
});

const updateUser = asyncHandler(async (req, res) => {
  const item = await adminService.updateUser(req.user.userId, req.params.id, req.body);
  res.json(item);
});

const createUserApiKey = asyncHandler(async (req, res) => {
  const result = await adminService.createUserApiKey(req.params.id);
  res.status(201).json(result);
});

const revokeUserApiKey = asyncHandler(async (req, res) => {
  await adminService.revokeUserApiKey(req.params.id);
  res.json({ ok: true });
});

const updatePortalSettings = asyncHandler(async (req, res) => {
  const result = await settingsService.updatePortalSettings(req.body);
  res.json(result);
});

module.exports = {
  overview,
  listTenants,
  createTenant,
  updateTenant,
  listUsers,
  createUser,
  updateUser,
  createUserApiKey,
  revokeUserApiKey,
  updatePortalSettings,
};
