/**
 * - `jwtOnlyMiddleware`: login/register-style JWT only (for managing API keys).
 * - `authMiddleware`: `X-Api-Key` (per-user key) OR `Authorization: Bearer <JWT>`.
 */
const jwt = require('jsonwebtoken');
const config = require('../config');
const authService = require('../services/auth.service');
const User = require('../models/User');

function jwtOnlyMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Unauthorized' });
  }
  const token = header.slice(7);
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    req.user = {
      userId: payload.sub,
      tenantId: payload.tenantId,
      role: payload.role || 'member',
    };
    next();
  } catch {
    return res.status(401).json({ message: 'Unauthorized' });
  }
}

async function adminOnlyMiddleware(req, res, next) {
  try {
    if (!req.user?.userId) return res.status(401).json({ message: 'Unauthorized' });
    const user = await User.findById(req.user.userId).select('role status');
    if (!user || user.status === 'disabled') {
      return res.status(403).json({ message: 'Account disabled' });
    }
    if (user.role !== 'admin') {
      return res.status(403).json({ message: 'Admin access required' });
    }
    next();
  } catch {
    return res.status(403).json({ message: 'Forbidden' });
  }
}

async function authMiddleware(req, res, next) {
  try {
    const apiKey = req.headers['x-api-key'];
    if (apiKey) {
      const ctx = await authService.authenticateApiKey(apiKey);
      if (!ctx) {
        return res.status(401).json({ message: 'Invalid API key' });
      }
      req.user = {
        userId: ctx.userId,
        tenantId: ctx.tenantId,
        role: ctx.role || 'member',
      };
      return next();
    }

    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Unauthorized' });
    }
    const token = header.slice(7);
    const payload = jwt.verify(token, config.jwtSecret);
    req.user = {
      userId: payload.sub,
      tenantId: payload.tenantId,
      role: payload.role || 'member',
    };
    next();
  } catch {
    return res.status(401).json({ message: 'Unauthorized' });
  }
}

module.exports = { authMiddleware, jwtOnlyMiddleware, adminOnlyMiddleware };
