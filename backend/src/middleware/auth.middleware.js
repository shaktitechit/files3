/**
 * - `jwtOnlyMiddleware`: login/register-style JWT only (for managing API keys).
 * - `authMiddleware`: `X-Api-Key` (per-user key) OR `Authorization: Bearer <JWT>`.
 */
const jwt = require('jsonwebtoken');
const config = require('../config');
const authService = require('../services/auth.service');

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
    };
    next();
  } catch {
    return res.status(401).json({ message: 'Unauthorized' });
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
    };
    next();
  } catch {
    return res.status(401).json({ message: 'Unauthorized' });
  }
}

module.exports = { authMiddleware, jwtOnlyMiddleware };
