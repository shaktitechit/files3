/**
 * File metadata + upload session logic (presigned URLs, multipart, soft delete).
 * Tenant isolation: every query checks doc.tenantId === req.user.tenantId.
 */
const { randomUUID } = require('crypto');
const { extname } = require('path');
const mongoose = require('mongoose');
const File = require('../models/File');
const config = require('../config');
const s3 = require('./s3.service');

/** Set from server.js after Bull queue is created */
let fileQueue = null;
function setFileQueue(q) {
  fileQueue = q;
}

function inferCategory(mime) {
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('audio/')) return 'audio';
  if (
    mime === 'application/pdf' ||
    mime.includes('word') ||
    mime.includes('sheet') ||
    mime.includes('presentation') ||
    mime === 'text/plain' ||
    mime === 'text/csv'
  )
    return 'document';
  if (
    mime.includes('zip') ||
    mime.includes('rar') ||
    mime.includes('7z') ||
    mime.includes('tar') ||
    mime.includes('gzip')
  )
    return 'archive';
  if (mime.includes('cad') || mime.includes('dwg') || mime.includes('dxf')) return 'engineering';
  return 'generic';
}

function extensionFromName(name) {
  const e = extname(name).replace(/^\./, '').toLowerCase();
  return e.slice(0, 32);
}

/** When the browser sends "" or application/octet-stream, infer from extension (common for images on Windows). */
const EXT_TO_MIME = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jfif: 'image/jpeg',
  pjpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
  heic: 'image/heic',
  heif: 'image/heif',
  avif: 'image/avif',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  pdf: 'application/pdf',
  csv: 'text/csv',
  txt: 'text/plain',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
};

function inferMimeFromExtension(ext) {
  if (!ext) return null;
  return EXT_TO_MIME[ext.toLowerCase()] || null;
}

function normalizeMimeType(originalName, clientMime) {
  const raw = String(clientMime ?? '').trim();
  const lower = raw.toLowerCase();
  if (!raw || lower === 'application/octet-stream') {
    const ext = extensionFromName(originalName);
    return inferMimeFromExtension(ext) || 'application/octet-stream';
  }
  return raw;
}

function effectiveMimeForDownload(doc) {
  let mime = doc.mimeType;
  if (!mime || mime === 'application/octet-stream') {
    mime = inferMimeFromExtension(doc.extension) || mime || 'application/octet-stream';
  }
  return mime;
}

function assertTenant(doc, user) {
  if (doc.tenantId.toString() !== user.tenantId) {
    const err = new Error('Forbidden');
    err.status = 403;
    throw err;
  }
}

function serialize(doc) {
  const plain = doc.toObject ? doc.toObject() : doc;
  return {
    id: doc._id.toString(),
    tenantId: doc.tenantId.toString(),
    bucket: doc.bucket,
    objectKey: doc.objectKey,
    originalName: doc.originalName,
    mimeType: doc.mimeType,
    extension: doc.extension,
    sizeBytes: doc.sizeBytes,
    checksumSha256: doc.checksumSha256,
    category: doc.category,
    visibility: doc.visibility,
    status: doc.status,
    scanStatus: doc.scanStatus,
    previewStatus: doc.previewStatus,
    versionNo: doc.versionNo,
    logicalFileId: doc.logicalFileId.toString(),
    resourceType: doc.resourceType,
    resourceId: doc.resourceId.toString(),
    folderId: doc.folderId ? doc.folderId.toString() : null,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
    deletedAt: doc.deletedAt,
  };
}

async function initiateUpload(user, dto) {
  if (dto.sizeBytes > config.upload.maxFileBytes) {
    const err = new Error('File exceeds maximum allowed size');
    err.status = 400;
    throw err;
  }

  const tenantId = user.tenantId;
  const resourceId = new mongoose.Types.ObjectId(dto.resourceId);
  const logicalFileId = new mongoose.Types.ObjectId();
  const id = new mongoose.Types.ObjectId();
  const storedBase = randomUUID();
  const ext = extensionFromName(dto.originalName);
  const storedName = ext ? `${storedBase}.${ext}` : storedBase;
  const objectKey = `tenant/${tenantId}/resource/${dto.resourceType}/${resourceId}/original/${storedName}`;
  const folderId = dto.folderId ? new mongoose.Types.ObjectId(dto.folderId) : null;
  const bucket = s3.getBucket();
  const mimeType = normalizeMimeType(dto.originalName, dto.mimeType);

  await File.create({
    _id: id,
    tenantId: new mongoose.Types.ObjectId(tenantId),
    bucket,
    objectKey,
    originalName: dto.originalName,
    storedName,
    mimeType,
    extension: ext,
    sizeBytes: dto.sizeBytes,
    category: inferCategory(mimeType),
    resourceType: dto.resourceType,
    resourceId,
    logicalFileId,
    folderId,
    createdBy: new mongoose.Types.ObjectId(user.userId),
    updatedBy: new mongoose.Types.ObjectId(user.userId),
    status: 'pending_upload',
    scanStatus: 'pending',
    previewStatus: 'pending',
    versionNo: 1,
    deletedAt: null,
    tags: [],
    multipartUploadId: '',
  });

  const threshold = config.upload.multipartThresholdBytes;
  const partSize = config.upload.multipartPartSizeBytes;

  if (dto.sizeBytes <= threshold) {
    const presignedUrl = await s3.createPresignedUpload({
      bucket,
      key: objectKey,
      contentType: mimeType,
      expiresInSeconds: 3600,
    });
    return {
      fileId: id.toString(),
      objectKey,
      uploadMode: 'single',
      presignedUrl,
      headers: { 'Content-Type': mimeType },
      singlePartMaxBytes: threshold,
    };
  }

  const uploadId = await s3.createMultipartUpload({
    bucket,
    key: objectKey,
    contentType: mimeType,
  });

  await File.updateOne({ _id: id }, { $set: { multipartUploadId: uploadId } });

  const partCount = Math.ceil(dto.sizeBytes / partSize);
  return {
    fileId: id.toString(),
    objectKey,
    uploadMode: 'multipart',
    uploadId,
    partSizeBytes: partSize,
    partCount,
    singlePartMaxBytes: threshold,
  };
}

async function presignPart(user, fileId, partNumber) {
  const doc = await File.findById(fileId);
  if (!doc) {
    const err = new Error('Not found');
    err.status = 404;
    throw err;
  }
  assertTenant(doc, user);
  if (!doc.multipartUploadId) {
    const err = new Error('File is not a multipart upload');
    err.status = 400;
    throw err;
  }
  const url = await s3.createPresignedUploadPart({
    bucket: doc.bucket,
    key: doc.objectKey,
    uploadId: doc.multipartUploadId,
    partNumber,
    expiresInSeconds: 3600,
  });
  return { url, partNumber };
}

async function completeUpload(user, dto) {
  const doc = await File.findById(dto.fileId);
  if (!doc) {
    const err = new Error('Not found');
    err.status = 404;
    throw err;
  }
  assertTenant(doc, user);

  if (doc.status !== 'pending_upload') {
    const err = new Error('Upload already finalized');
    err.status = 400;
    throw err;
  }

  if (doc.multipartUploadId) {
    if (!dto.parts?.length) {
      const err = new Error('parts required for multipart upload');
      err.status = 400;
      throw err;
    }
    await s3.completeMultipartUpload({
      bucket: doc.bucket,
      key: doc.objectKey,
      uploadId: doc.multipartUploadId,
      parts: dto.parts.map((p) => ({
        partNumber: p.partNumber,
        etag: p.etag,
      })),
    });
  }

  const head = await s3.headObject(doc.bucket, doc.objectKey);
  doc.sizeBytes = head.contentLength;
  doc.etag = head.etag;
  if (dto.checksumSha256) doc.checksumSha256 = dto.checksumSha256;

  let mime = doc.mimeType;
  const headCt = head.contentType && head.contentType !== 'application/octet-stream' ? head.contentType : null;
  if (headCt) {
    mime = headCt;
  } else if (!mime || mime === 'application/octet-stream') {
    const inferred = inferMimeFromExtension(doc.extension);
    if (inferred) mime = inferred;
  }
  doc.mimeType = mime;
  doc.category = inferCategory(mime);

  doc.status = 'processing';
  doc.updatedBy = new mongoose.Types.ObjectId(user.userId);
  await doc.save();

  if (fileQueue) {
    await fileQueue.add(
      'process',
      { fileId: doc._id.toString() },
      { attempts: 3, backoff: { type: 'exponential', delay: 2000 } },
    );
  }

  return {
    id: doc._id.toString(),
    status: doc.status,
    scanStatus: doc.scanStatus,
    previewStatus: doc.previewStatus,
  };
}

async function abortUpload(user, fileId) {
  const doc = await File.findById(fileId);
  if (!doc) {
    const err = new Error('Not found');
    err.status = 404;
    throw err;
  }
  assertTenant(doc, user);
  if (doc.status !== 'pending_upload') {
    const err = new Error('Upload not pending');
    err.status = 400;
    throw err;
  }
  if (doc.multipartUploadId) {
    await s3.abortMultipartUpload({
      bucket: doc.bucket,
      key: doc.objectKey,
      uploadId: doc.multipartUploadId,
    });
  } else {
    await s3.deleteObject(doc.bucket, doc.objectKey);
  }
  await File.deleteOne({ _id: doc._id });
  return { ok: true };
}

async function getById(user, id) {
  const doc = await File.findById(id);
  if (!doc || doc.deletedAt) {
    const err = new Error('Not found');
    err.status = 404;
    throw err;
  }
  assertTenant(doc, user);
  return serialize(doc);
}

async function list(user, query) {
  const limit = Math.min(query.limit ?? 20, 100);
  const filter = {
    tenantId: new mongoose.Types.ObjectId(user.tenantId),
    resourceType: query.resource_type,
    resourceId: new mongoose.Types.ObjectId(query.resource_id),
    deletedAt: null,
  };
  if (query.cursor) {
    filter._id = { $lt: new mongoose.Types.ObjectId(query.cursor) };
  }
  const rows = await File.find(filter).sort({ _id: -1 }).limit(limit + 1).exec();
  const hasMore = rows.length > limit;
  const slice = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? slice[slice.length - 1]._id.toString() : null;
  return {
    items: slice.map((d) => serialize(d)),
    nextCursor,
  };
}

/**
 * Exact count of non-deleted files for a resource scope (for dashboards).
 */
async function countInScope(user, query) {
  const filter = {
    tenantId: new mongoose.Types.ObjectId(user.tenantId),
    resourceType: query.resource_type,
    resourceId: new mongoose.Types.ObjectId(query.resource_id),
    deletedAt: null,
  };
  const count = await File.countDocuments(filter).exec();
  return { count };
}

/** Non-deleted files for the tenant across all resource scopes. */
async function countAllForTenant(user) {
  const filter = {
    tenantId: new mongoose.Types.ObjectId(user.tenantId),
    deletedAt: null,
  };
  const count = await File.countDocuments(filter).exec();
  return { count };
}

/**
 * Distinct resource scopes for the tenant with up to 3 newest file previews per scope.
 */
async function listScopes(user) {
  const tenantId = new mongoose.Types.ObjectId(user.tenantId);
  const rows = await File.aggregate([
    { $match: { tenantId, deletedAt: null } },
    { $sort: { _id: -1 } },
    {
      $group: {
        _id: { rt: '$resourceType', rid: '$resourceId' },
        fileCount: { $sum: 1 },
        previewDocs: {
          $push: {
            id: { $toString: '$_id' },
            mimeType: '$mimeType',
            originalName: '$originalName',
            extension: '$extension',
            status: '$status',
          },
        },
      },
    },
    {
      $project: {
        _id: 0,
        resourceType: '$_id.rt',
        resourceId: { $toString: '$_id.rid' },
        fileCount: 1,
        previewFiles: { $slice: ['$previewDocs', 3] },
      },
    },
    { $sort: { resourceType: 1, resourceId: 1 } },
  ]);
  return { items: rows };
}

async function softDelete(user, id) {
  const doc = await File.findById(id);
  if (!doc || doc.deletedAt) {
    const err = new Error('Not found');
    err.status = 404;
    throw err;
  }
  assertTenant(doc, user);
  doc.deletedAt = new Date();
  doc.status = 'deleted';
  doc.updatedBy = new mongoose.Types.ObjectId(user.userId);
  await doc.save();
  return { ok: true };
}

async function restore(user, id) {
  const doc = await File.findById(id);
  if (!doc || !doc.deletedAt) {
    const err = new Error('Not found');
    err.status = 404;
    throw err;
  }
  assertTenant(doc, user);
  doc.deletedAt = null;
  doc.status = 'ready';
  doc.updatedBy = new mongoose.Types.ObjectId(user.userId);
  await doc.save();
  return { ok: true };
}

async function startNewVersion(user, fileId, sizeBytes) {
  const prev = await File.findById(fileId);
  if (!prev || prev.deletedAt) {
    const err = new Error('Not found');
    err.status = 404;
    throw err;
  }
  assertTenant(prev, user);

  const latest = await File.find({
    tenantId: prev.tenantId,
    logicalFileId: prev.logicalFileId,
    deletedAt: null,
  })
    .sort({ versionNo: -1 })
    .limit(1)
    .exec();

  const nextVersion = (latest[0]?.versionNo ?? prev.versionNo) + 1;
  const id = new mongoose.Types.ObjectId();
  const storedBase = randomUUID();
  const ext = prev.extension;
  const storedName = ext ? `${storedBase}.${ext}` : storedBase;
  const objectKey = `tenant/${user.tenantId}/resource/${prev.resourceType}/${prev.resourceId}/original/${storedName}`;
  const bucket = s3.getBucket();

  await File.create({
    _id: id,
    tenantId: prev.tenantId,
    bucket,
    objectKey,
    originalName: prev.originalName,
    storedName,
    mimeType: prev.mimeType,
    extension: prev.extension,
    sizeBytes: 0,
    category: prev.category,
    resourceType: prev.resourceType,
    resourceId: prev.resourceId,
    logicalFileId: prev.logicalFileId,
    folderId: prev.folderId,
    createdBy: new mongoose.Types.ObjectId(user.userId),
    updatedBy: new mongoose.Types.ObjectId(user.userId),
    status: 'pending_upload',
    scanStatus: 'pending',
    previewStatus: 'pending',
    versionNo: nextVersion,
    deletedAt: null,
    tags: prev.tags ?? [],
    multipartUploadId: '',
  });

  const threshold = config.upload.multipartThresholdBytes;
  const partSize = config.upload.multipartPartSizeBytes;
  const placeholderSize =
    sizeBytes ?? (prev.sizeBytes > 0 ? prev.sizeBytes : threshold + 1);

  if (placeholderSize <= threshold) {
    const presignedUrl = await s3.createPresignedUpload({
      bucket,
      key: objectKey,
      contentType: prev.mimeType,
      expiresInSeconds: 3600,
    });
    return {
      fileId: id.toString(),
      objectKey,
      versionNo: nextVersion,
      uploadMode: 'single',
      presignedUrl,
      headers: { 'Content-Type': prev.mimeType },
    };
  }

  const uploadId = await s3.createMultipartUpload({
    bucket,
    key: objectKey,
    contentType: prev.mimeType,
  });
  await File.updateOne({ _id: id }, { $set: { multipartUploadId: uploadId } });
  const partCount = Math.ceil(placeholderSize / partSize);
  return {
    fileId: id.toString(),
    objectKey,
    versionNo: nextVersion,
    uploadMode: 'multipart',
    uploadId,
    partSizeBytes: partSize,
    partCount,
  };
}

async function presignedDownload(user, id, inline) {
  const doc = await File.findById(id);
  if (!doc || doc.deletedAt) {
    const err = new Error('Not found');
    err.status = 404;
    throw err;
  }
  assertTenant(doc, user);
  if (doc.scanStatus === 'infected') {
    const err = new Error('File blocked');
    err.status = 400;
    throw err;
  }
  if (doc.status !== 'ready' && doc.status !== 'uploaded' && doc.status !== 'processing') {
    const err = new Error('File not available');
    err.status = 400;
    throw err;
  }
  const responseContentType = inline ? effectiveMimeForDownload(doc) : undefined;
  const url = await s3.createPresignedDownload({
    bucket: doc.bucket,
    key: doc.objectKey,
    filename: doc.originalName,
    inline,
    responseContentType,
    expiresInSeconds: 300,
  });
  return { url, expiresInSeconds: 300 };
}

/** Called from Bull worker when processing finishes (stub: marks ready). */
async function applyProcessingSuccess(fileId) {
  await File.updateOne(
    { _id: new mongoose.Types.ObjectId(fileId) },
    {
      $set: {
        status: 'ready',
        scanStatus: 'passed',
        previewStatus: 'ready',
      },
    },
  );
}

module.exports = {
  setFileQueue,
  initiateUpload,
  presignPart,
  completeUpload,
  abortUpload,
  getById,
  list,
  countInScope,
  countAllForTenant,
  listScopes,
  softDelete,
  restore,
  startNewVersion,
  presignedDownload,
  applyProcessingSuccess,
};
