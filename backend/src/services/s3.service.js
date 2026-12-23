/**
 * S3-compatible storage (MinIO, AWS S3, R2): presigned URLs + multipart helpers.
 */
const {
  S3Client,
  HeadBucketCommand,
  CreateBucketCommand,
  PutBucketCorsCommand,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
} = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const config = require('../config');

let client;
let presignClient;
let bucketName;
let storageReady = false;

/** Build AWS SDK v3 S3Client options, omitting `endpoint` when targeting AWS S3 directly. */
function buildClientConfig(endpoint, extra = {}) {
  const s3 = config.s3;
  const opts = {
    region: s3.region,
    credentials: { accessKeyId: s3.accessKey, secretAccessKey: s3.secretKey },
    forcePathStyle: s3.forcePathStyle,
    ...extra,
  };
  if (endpoint) opts.endpoint = endpoint;
  return opts;
}

function getClient() {
  if (!client) {
    const s3 = config.s3;
    client = new S3Client(
      buildClientConfig(s3.endpoint, {
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
      }),
    );
    bucketName = s3.bucket;
  }
  return client;
}

/** Presigned URLs must use a host the browser can resolve (not Docker-only `minio`). */
function getPresignClient() {
  if (!presignClient) {
    const s3 = config.s3;
    const endpoint = s3.publicEndpoint ?? s3.endpoint;
    presignClient = new S3Client(
      buildClientConfig(endpoint, {
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
      }),
    );
  }
  return presignClient;
}

/**
 * Separate client for PutBucketCors only. MinIO rejects PutBucketCors when the AWS SDK v3
 * sends checksum-related headers ("functionality that is not implemented").
 */
function createCorsOnlyClient() {
  return new S3Client(buildClientConfig(config.s3.endpoint));
}

function getBucket() {
  getClient();
  return bucketName;
}

async function ensureBucket() {
  const c = getClient();
  const b = getBucket();
  try {
    await c.send(new HeadBucketCommand({ Bucket: b }));
  } catch {
    const params = { Bucket: b };
    if (!config.s3.endpoint && config.s3.region && config.s3.region !== 'us-east-1') {
      params.CreateBucketConfiguration = { LocationConstraint: config.s3.region };
    }
    await c.send(new CreateBucketCommand(params));
  }
}

async function ensureBucketCors() {
  if (!config.s3.autoConfigureCors) return;
  const c = createCorsOnlyClient();
  const b = getBucket();
  const origins = Array.isArray(config.corsOrigin)
    ? config.corsOrigin
    : [config.corsOrigin];
  try {
    await c.send(
      new PutBucketCorsCommand({
        Bucket: b,
        CORSConfiguration: {
          CORSRules: [
            {
              AllowedOrigins: origins,
              AllowedMethods: ['GET', 'PUT', 'POST', 'DELETE', 'HEAD'],
              AllowedHeaders: ['*'],
              ExposeHeaders: ['ETag'],
              MaxAgeSeconds: 3600,
            },
          ],
        },
      }),
    );
  } catch (err) {
    console.warn(
      `[s3] Could not set bucket CORS on "${b}" (browser uploads may need manual CORS):`,
      err.message,
    );
  }
}

async function tryInitS3() {
  try {
    await ensureBucket();
    await ensureBucketCors();
    storageReady = true;
    return true;
  } catch {
    storageReady = false;
    return false;
  }
}

async function ensureS3Ready() {
  if (storageReady) return;
  const ok = await tryInitS3();
  if (!ok) {
    const err = new Error(
      `Cannot reach object storage at ${config.s3.endpoint}. Start MinIO (e.g. from repo root: docker compose up -d) or fix S3_ENDPOINT in .env`,
    );
    err.status = 503;
    throw err;
  }
}

async function createPresignedUpload({ bucket, key, contentType, expiresInSeconds = 3600 }) {
  await ensureS3Ready();
  const cmd = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    ContentType: contentType,
  });
  return getSignedUrl(getPresignClient(), cmd, { expiresIn: expiresInSeconds });
}

async function createMultipartUpload({ bucket, key, contentType }) {
  await ensureS3Ready();
  const out = await getClient().send(
    new CreateMultipartUploadCommand({
      Bucket: bucket,
      Key: key,
      ContentType: contentType,
    }),
  );
  if (!out.UploadId) throw new Error('Multipart upload did not return UploadId');
  return out.UploadId;
}

async function createPresignedUploadPart({ bucket, key, uploadId, partNumber, expiresInSeconds = 3600 }) {
  await ensureS3Ready();
  const cmd = new UploadPartCommand({
    Bucket: bucket,
    Key: key,
    UploadId: uploadId,
    PartNumber: partNumber,
  });
  return getSignedUrl(getPresignClient(), cmd, { expiresIn: expiresInSeconds });
}

async function completeMultipartUpload({ bucket, key, uploadId, parts }) {
  await ensureS3Ready();
  const sorted = [...parts].sort((a, b) => a.partNumber - b.partNumber);
  await getClient().send(
    new CompleteMultipartUploadCommand({
      Bucket: bucket,
      Key: key,
      UploadId: uploadId,
      MultipartUpload: {
        Parts: sorted.map((p) => ({
          ETag: p.etag.replaceAll('"', ''),
          PartNumber: p.partNumber,
        })),
      },
    }),
  );
}

async function abortMultipartUpload({ bucket, key, uploadId }) {
  await ensureS3Ready();
  await getClient().send(
    new AbortMultipartUploadCommand({
      Bucket: bucket,
      Key: key,
      UploadId: uploadId,
    }),
  );
}

async function createPresignedDownload({
  bucket,
  key,
  filename,
  inline,
  responseContentType,
  expiresInSeconds = 300,
}) {
  await ensureS3Ready();
  let disposition;
  if (filename != null && filename.length > 0) {
    const safe = String(filename).replace(/"/g, '');
    disposition = `${inline ? 'inline' : 'attachment'}; filename="${safe}"`;
  }
  const cmd = new GetObjectCommand({
    Bucket: bucket,
    Key: key,
    ResponseContentDisposition: disposition,
    ...(inline && responseContentType
      ? { ResponseContentType: responseContentType }
      : {}),
  });
  return getSignedUrl(getPresignClient(), cmd, { expiresIn: expiresInSeconds });
}

async function headObject(bucket, key) {
  await ensureS3Ready();
  const out = await getClient().send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
  const etag = (out.ETag ?? '').replaceAll('"', '');
  return {
    contentLength: out.ContentLength ?? 0,
    etag,
    contentType: out.ContentType,
  };
}

async function deleteObject(bucket, key) {
  await ensureS3Ready();
  await getClient().send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

module.exports = {
  tryInitS3,
  getBucket,
  createPresignedUpload,
  createMultipartUpload,
  createPresignedUploadPart,
  completeMultipartUpload,
  abortMultipartUpload,
  createPresignedDownload,
  headObject,
  deleteObject,
};
