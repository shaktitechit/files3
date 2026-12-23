/**
 * Route definitions for /api/files — JWT applied in app.js.
 */
const express = require('express');
const { body, query, param } = require('express-validator');
const filesController = require('../controllers/files.controller');
const { validateRequest } = require('../middleware/validate.middleware');

const router = express.Router();

router.get('/scopes', filesController.listScopes);

router.get(
  '/count',
  [query('resource_type').notEmpty(), query('resource_id').isMongoId()],
  validateRequest,
  filesController.countInScope,
);

router.get('/count-all', filesController.countAllForTenant);

router.post(
  '/upload/initiate',
  [
    body('originalName').isString().isLength({ max: 512 }),
    body('sizeBytes').isInt({ min: 1 }),
    body('mimeType').isString().isLength({ max: 256 }),
    body('resourceType').isString().isLength({ max: 128 }),
    body('resourceId').isMongoId(),
    body('folderId').optional().isMongoId(),
  ],
  validateRequest,
  filesController.initiateUpload,
);

router.post(
  '/upload/part-url',
  [body('fileId').isMongoId(), body('partNumber').isInt({ min: 1 })],
  validateRequest,
  filesController.presignPart,
);

router.post(
  '/upload/complete',
  [
    body('fileId').isMongoId(),
    body('etag').optional().isString(),
    body('checksumSha256').optional().isString(),
    body('parts').optional().isArray({ min: 1 }),
    body('parts.*.partNumber').optional().isInt(),
    body('parts.*.etag').optional().isString(),
  ],
  validateRequest,
  filesController.completeUpload,
);

router.post(
  '/upload/abort',
  [body('fileId').isMongoId()],
  validateRequest,
  filesController.abortUpload,
);

router.get(
  '/',
  [
    query('resource_type').notEmpty(),
    query('resource_id').isMongoId(),
    query('cursor').optional().isMongoId(),
    query('limit').optional().isInt({ min: 1, max: 100 }),
  ],
  validateRequest,
  filesController.list,
);

router.get('/:id/download-url', [param('id').isMongoId()], validateRequest, filesController.downloadUrl);

router.get('/:id/view-url', [param('id').isMongoId()], validateRequest, filesController.viewUrl);

router.post('/:id/restore', [param('id').isMongoId()], validateRequest, filesController.restore);

router.post(
  '/:id/version',
  [param('id').isMongoId(), body('sizeBytes').optional().isInt({ min: 1 })],
  validateRequest,
  filesController.newVersion,
);

router.delete('/:id', [param('id').isMongoId()], validateRequest, filesController.remove);

router.get('/:id', [param('id').isMongoId()], validateRequest, filesController.getById);

module.exports = router;
