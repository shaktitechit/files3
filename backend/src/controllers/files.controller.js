/**
 * HTTP layer for file metadata and upload sessions.
 */
const filesService = require('../services/files.service');
const { asyncHandler } = require('../utils/asyncHandler');

const initiateUpload = asyncHandler(async (req, res) => {
  const result = await filesService.initiateUpload(req.user, {
    ...req.body,
    sizeBytes: Number(req.body.sizeBytes),
  });
  res.json(result);
});

const presignPart = asyncHandler(async (req, res) => {
  const result = await filesService.presignPart(
    req.user,
    req.body.fileId,
    Number(req.body.partNumber),
  );
  res.json(result);
});

const completeUpload = asyncHandler(async (req, res) => {
  const result = await filesService.completeUpload(req.user, req.body);
  res.json(result);
});

const abortUpload = asyncHandler(async (req, res) => {
  const result = await filesService.abortUpload(req.user, req.body.fileId);
  res.json(result);
});

const list = asyncHandler(async (req, res) => {
  const q = {
    resource_type: req.query.resource_type,
    resource_id: req.query.resource_id,
    cursor: req.query.cursor,
    limit: req.query.limit != null ? Number(req.query.limit) : undefined,
  };
  const result = await filesService.list(req.user, q);
  res.json(result);
});

const listScopes = asyncHandler(async (req, res) => {
  const result = await filesService.listScopes(req.user);
  res.json(result);
});

const countInScope = asyncHandler(async (req, res) => {
  const result = await filesService.countInScope(req.user, {
    resource_type: req.query.resource_type,
    resource_id: req.query.resource_id,
  });
  res.json(result);
});

const countAllForTenant = asyncHandler(async (req, res) => {
  const result = await filesService.countAllForTenant(req.user);
  res.json(result);
});

const getById = asyncHandler(async (req, res) => {
  const result = await filesService.getById(req.user, req.params.id);
  res.json(result);
});

const downloadUrl = asyncHandler(async (req, res) => {
  const result = await filesService.presignedDownload(req.user, req.params.id, false);
  res.json(result);
});

const viewUrl = asyncHandler(async (req, res) => {
  const result = await filesService.presignedDownload(req.user, req.params.id, true);
  res.json(result);
});

const remove = asyncHandler(async (req, res) => {
  const result = await filesService.softDelete(req.user, req.params.id);
  res.json(result);
});

const restore = asyncHandler(async (req, res) => {
  const result = await filesService.restore(req.user, req.params.id);
  res.json(result);
});

const newVersion = asyncHandler(async (req, res) => {
  const sizeBytes = req.body.sizeBytes != null ? Number(req.body.sizeBytes) : undefined;
  const result = await filesService.startNewVersion(req.user, req.params.id, sizeBytes);
  res.json(result);
});

module.exports = {
  initiateUpload,
  presignPart,
  completeUpload,
  abortUpload,
  list,
  listScopes,
  countInScope,
  countAllForTenant,
  getById,
  downloadUrl,
  viewUrl,
  remove,
  restore,
  newVersion,
};
