const mongoose = require('mongoose');

const fileSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true },
    bucket: { type: String, required: true },
    objectKey: { type: String, required: true },
    originalName: { type: String, required: true },
    storedName: { type: String, required: true },
    mimeType: { type: String, required: true },
    extension: { type: String, default: '' },
    sizeBytes: { type: Number, default: 0 },
    checksumSha256: { type: String, default: '' },
    etag: { type: String, default: '' },
    storageClass: { type: String, default: 'standard' },
    category: {
      type: String,
      default: 'generic',
      enum: ['image', 'document', 'archive', 'audio', 'engineering', 'generic'],
    },
    visibility: {
      type: String,
      default: 'private',
      enum: ['private', 'tenant', 'shared'],
    },
    status: {
      type: String,
      default: 'pending_upload',
      enum: ['pending_upload', 'uploaded', 'processing', 'ready', 'blocked', 'deleted'],
    },
    scanStatus: {
      type: String,
      default: 'pending',
      enum: ['pending', 'passed', 'failed', 'infected'],
    },
    previewStatus: {
      type: String,
      default: 'pending',
      enum: ['pending', 'ready', 'failed', 'skipped'],
    },
    versionNo: { type: Number, default: 1 },
    folderId: { type: mongoose.Schema.Types.ObjectId, default: null },
    resourceType: { type: String, required: true },
    resourceId: { type: mongoose.Schema.Types.ObjectId, required: true },
    logicalFileId: { type: mongoose.Schema.Types.ObjectId, required: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    deletedAt: { type: Date, default: null },
    tags: { type: [String], default: [] },
    multipartUploadId: { type: String, default: '' },
  },
  { timestamps: true, collection: 'files' },
);

fileSchema.index({ tenantId: 1, resourceType: 1, resourceId: 1 });
fileSchema.index({ tenantId: 1, logicalFileId: 1, versionNo: -1 });
fileSchema.index({ tenantId: 1, deletedAt: 1 });

module.exports = mongoose.model('File', fileSchema);
