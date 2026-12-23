/**
 * Route definitions for /api/auth — validation chain + controller.
 */
const express = require('express');
const { body } = require('express-validator');
const authController = require('../controllers/auth.controller');
const { validateRequest } = require('../middleware/validate.middleware');
const { jwtOnlyMiddleware } = require('../middleware/auth.middleware');

const router = express.Router();

router.post(
  '/register',
  [
    body('email').isEmail(),
    body('password').isString().isLength({ min: 8 }),
    body('tenantName').isString().trim().notEmpty(),
    body('name').optional().isString(),
  ],
  validateRequest,
  authController.register,
);

router.post(
  '/login',
  [body('email').isEmail(), body('password').isString().notEmpty()],
  validateRequest,
  authController.login,
);

router.get('/portal-settings', authController.getPortalSettings);
router.get('/me', jwtOnlyMiddleware, authController.me);
router.get('/api-key', jwtOnlyMiddleware, authController.getApiKeyStatus);
router.post('/api-key', jwtOnlyMiddleware, authController.createApiKey);
router.delete('/api-key', jwtOnlyMiddleware, authController.revokeApiKey);

module.exports = router;
