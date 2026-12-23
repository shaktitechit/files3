const express = require('express');
const { body, param } = require('express-validator');
const adminController = require('../controllers/admin.controller');
const { validateRequest } = require('../middleware/validate.middleware');

const router = express.Router();

router.get('/overview', adminController.overview);

router.get('/tenants', adminController.listTenants);
router.post(
  '/tenants',
  [body('name').isString().trim().notEmpty()],
  validateRequest,
  adminController.createTenant,
);
router.patch(
  '/tenants/:id',
  [
    param('id').isMongoId(),
    body('name').optional().isString().trim().notEmpty(),
    body('status').optional().isIn(['active', 'suspended']),
  ],
  validateRequest,
  adminController.updateTenant,
);

router.get('/users', adminController.listUsers);
router.post(
  '/users',
  [
    body('email').isEmail(),
    body('password').isString().isLength({ min: 8 }),
    body('tenantId').isMongoId(),
    body('name').optional().isString(),
    body('role').optional().isIn(['admin', 'member']),
  ],
  validateRequest,
  adminController.createUser,
);
router.patch(
  '/users/:id',
  [
    param('id').isMongoId(),
    body('name').optional().isString(),
    body('role').optional().isIn(['admin', 'member']),
    body('status').optional().isIn(['active', 'disabled']),
    body('tenantId').optional().isMongoId(),
    body('password').optional().isString().isLength({ min: 8 }),
  ],
  validateRequest,
  adminController.updateUser,
);

router.post(
  '/users/:id/api-key',
  [param('id').isMongoId()],
  validateRequest,
  adminController.createUserApiKey,
);
router.delete(
  '/users/:id/api-key',
  [param('id').isMongoId()],
  validateRequest,
  adminController.revokeUserApiKey,
);

router.patch(
  '/settings',
  [
    body('portalName').optional().isString().trim().isLength({ min: 1, max: 80 }),
    body('logoUrl').optional().isString().isLength({ max: 1500000 }),
    body('iconName').optional().isIn(['hard-drive', 'folder', 'cloud', 'shield', 'database', 'box']),
    body('faviconUrl').optional().isString().isLength({ max: 1500000 }),
  ],
  validateRequest,
  adminController.updatePortalSettings,
);

module.exports = router;
