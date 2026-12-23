/**
 * HTTP layer for auth: maps request/response only; business rules live in services.
 */
const authService = require('../services/auth.service');
const { asyncHandler } = require('../utils/asyncHandler');

const register = asyncHandler(async (req, res) => {
  const result = await authService.register(req.body);
  res.status(201).json(result);
});

const login = asyncHandler(async (req, res) => {
  const result = await authService.login(req.body);
  res.json(result);
});

const getApiKeyStatus = asyncHandler(async (req, res) => {
  const result = await authService.getApiKeyStatus(req.user.userId);
  res.json(result);
});

const createApiKey = asyncHandler(async (req, res) => {
  const result = await authService.createApiKey(req.user.userId);
  res.status(201).json(result);
});

const revokeApiKey = asyncHandler(async (req, res) => {
  await authService.revokeApiKey(req.user.userId);
  res.json({ ok: true });
});

module.exports = { register, login, getApiKeyStatus, createApiKey, revokeApiKey };
