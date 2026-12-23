#!/usr/bin/env node
/**
 * Idempotent migration script: copy all objects from local MinIO to AWS S3
 * and sync `bucket` on MongoDB `File` documents.
 *
 * Usage:
 *   node scripts/migrate-minio-to-s3.js [--dry-run] [--skip-db]
 *
 * Target AWS S3 config is read from root `.env` (`S3_REGION`, `S3_BUCKET`,
 * `S3_ACCESS_KEY`, `S3_SECRET_KEY`) or overridden via `TARGET_S3_*` env vars.
 * Source MinIO defaults to `http://localhost:9100` (`company-files`), overridable
 * via `SOURCE_S3_ENDPOINT`, `SOURCE_S3_BUCKET`, `SOURCE_S3_ACCESS_KEY`,
 * `SOURCE_S3_SECRET_KEY`, `SOURCE_S3_REGION`.
 */
const fs = require('fs');
const path = require('path');
const { createRequire } = require('module');

const ROOT_DIR = fs.existsSync(path.resolve(__dirname, '..', 'backend', 'package.json'))
  ? path.resolve(__dirname, '..')
  : path.resolve(__dirname, '..');

const backendPkg = fs.existsSync(path.join(ROOT_DIR, 'backend', 'package.json'))
  ? path.join(ROOT_DIR, 'backend', 'package.json')
  : path.join(ROOT_DIR, 'package.json');
const backendRequire = createRequire(backendPkg);

const args = new Set(process.argv.slice(2));
if (args.has('--help') || args.has('-h')) {
  console.log('Usage: node scripts/migrate-minio-to-s3.js [--dry-run] [--skip-db]');
  process.exit(0);
}

let dotenv, mongoose, s3Sdk;
try {
  dotenv = backendRequire('dotenv');
  mongoose = backendRequire('mongoose');
  s3Sdk = backendRequire('@aws-sdk/client-s3');
} catch (err) {
  console.error(
    'Missing backend dependencies on host. Either run:\n' +
      '  (cd backend && npm install)\n' +
      'or run via Docker:\n' +
      '  docker compose exec -T api node - < scripts/migrate-minio-to-s3.js',
  );
  process.exit(1);
}

dotenv.config({ path: path.join(ROOT_DIR, '.env') });

const {
  S3Client,
  HeadBucketCommand,
  ListObjectsV2Command,
  HeadObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
} = s3Sdk;

const fileModelPath = fs.existsSync(path.join(ROOT_DIR, 'backend', 'src', 'models', 'File.js'))
  ? path.join(ROOT_DIR, 'backend', 'src', 'models', 'File')
  : path.join(ROOT_DIR, 'src', 'models', 'File');
const FileModel = require(fileModelPath);

const MULTIPART_THRESHOLD = 16 * 1024 * 1024; // 16 MiB
const PART_SIZE = 10 * 1024 * 1024; // 10 MiB

const DRY_RUN = args.has('--dry-run');
const SKIP_DB = args.has('--skip-db');

const opt = (v) => {
  const s = (v ?? '').trim();
  return s ? s : undefined;
};

const inDocker = fs.existsSync('/.dockerenv');
const minioEndpoint =
  opt(process.env.SOURCE_S3_ENDPOINT) ?? opt(process.env.MINIO_ENDPOINT);
const sourceCfg = {
  endpoint:
    inDocker
      ? minioEndpoint ?? 'http://minio:9000'
      : minioEndpoint && !minioEndpoint.includes('://minio')
        ? minioEndpoint
        : 'http://localhost:9100',
  region: opt(process.env.SOURCE_S3_REGION) ?? opt(process.env.MINIO_REGION) ?? 'us-east-1',
  accessKey: opt(process.env.SOURCE_S3_ACCESS_KEY) ?? opt(process.env.MINIO_ACCESS_KEY) ?? 'minioadmin',
  secretKey: opt(process.env.SOURCE_S3_SECRET_KEY) ?? opt(process.env.MINIO_SECRET_KEY) ?? 'minioadmin',
  bucket: opt(process.env.SOURCE_S3_BUCKET) ?? opt(process.env.MINIO_BUCKET) ?? 'company-files',
};

const targetCfg = {
  endpoint: opt(process.env.TARGET_S3_ENDPOINT),
  region:
    opt(process.env.TARGET_S3_REGION) ??
    opt(process.env.AWS_S3_REGION) ??
    opt(process.env.S3_REGION),
  accessKey:
    opt(process.env.TARGET_S3_ACCESS_KEY) ??
    opt(process.env.AWS_S3_ACCESS_KEY) ??
    opt(process.env.S3_ACCESS_KEY),
  secretKey:
    opt(process.env.TARGET_S3_SECRET_KEY) ??
    opt(process.env.AWS_S3_SECRET_KEY) ??
    opt(process.env.S3_SECRET_KEY),
  bucket:
    opt(process.env.TARGET_S3_BUCKET) ??
    opt(process.env.AWS_S3_BUCKET) ??
    opt(process.env.S3_BUCKET),
};

function validateTarget() {
  const missing = [];
  if (!targetCfg.region) missing.push('AWS_S3_REGION (or TARGET_S3_REGION)');
  if (
    !targetCfg.accessKey ||
    targetCfg.accessKey === 'minioadmin' ||
    targetCfg.accessKey === 'YOUR_AWS_ACCESS_KEY_ID'
  ) {
    missing.push('AWS_S3_ACCESS_KEY (or TARGET_S3_ACCESS_KEY)');
  }
  if (
    !targetCfg.secretKey ||
    targetCfg.secretKey === 'minioadmin' ||
    targetCfg.secretKey === 'YOUR_AWS_SECRET_ACCESS_KEY'
  ) {
    missing.push('AWS_S3_SECRET_KEY (or TARGET_S3_SECRET_KEY)');
  }
  if (!targetCfg.bucket || targetCfg.bucket === 'your-aws-bucket-name') {
    missing.push('AWS_S3_BUCKET (or TARGET_S3_BUCKET)');
  }
  if (missing.length > 0) {
    throw new Error(
      `Missing AWS S3 target config: ${missing.join(', ')}.\n` +
        'Set AWS_S3_* in .env (or pass TARGET_S3_* env vars) before running.',
    );
  }
}

function makeClient(cfg, forcePathStyle) {
  const opts = {
    region: cfg.region,
    credentials: { accessKeyId: cfg.accessKey, secretAccessKey: cfg.secretKey },
    forcePathStyle,
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  };
  if (cfg.endpoint) opts.endpoint = cfg.endpoint;
  return new S3Client(opts);
}

async function existsWithSize(client, bucket, key, expectedSize) {
  try {
    const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    if (expectedSize === undefined || head.ContentLength === expectedSize) {
      return true;
    }
    return false;
  } catch (err) {
    if (err?.$metadata?.httpStatusCode === 404 || err?.name === 'NotFound') {
      return false;
    }
    throw err;
  }
}

async function uploadMultipart(targetClient, bucket, key, bodyStream, contentType) {
  const { UploadId } = await targetClient.send(
    new CreateMultipartUploadCommand({
      Bucket: bucket,
      Key: key,
      ContentType: contentType || 'application/octet-stream',
    }),
  );

  const parts = [];
  let partNumber = 1;
  let chunks = [];
  let buffered = 0;

  const flushPart = async (buf) => {
    const res = await targetClient.send(
      new UploadPartCommand({
        Bucket: bucket,
        Key: key,
        UploadId,
        PartNumber: partNumber,
        Body: buf,
        ContentLength: buf.length,
      }),
    );
    parts.push({ ETag: res.ETag, PartNumber: partNumber });
    partNumber += 1;
  };

  try {
    for await (const chunk of bodyStream) {
      chunks.push(chunk);
      buffered += chunk.length;
      if (buffered >= PART_SIZE) {
        const combined = Buffer.concat(chunks, buffered);
        let offset = 0;
        while (offset + PART_SIZE <= combined.length) {
          await flushPart(combined.subarray(offset, offset + PART_SIZE));
          offset += PART_SIZE;
        }
        const rem = combined.subarray(offset);
        chunks = rem.length ? [rem] : [];
        buffered = rem.length;
      }
    }
    if (buffered > 0) {
      await flushPart(Buffer.concat(chunks, buffered));
    }

    await targetClient.send(
      new CompleteMultipartUploadCommand({
        Bucket: bucket,
        Key: key,
        UploadId,
        MultipartUpload: { Parts: parts },
      }),
    );
  } catch (err) {
    await targetClient
      .send(new AbortMultipartUploadCommand({ Bucket: bucket, Key: key, UploadId }))
      .catch(() => {});
    throw err;
  }
}

async function copyObject(sourceClient, targetClient, key, size) {
  const obj = await sourceClient.send(
    new GetObjectCommand({ Bucket: sourceCfg.bucket, Key: key }),
  );
  const contentType = obj.ContentType || 'application/octet-stream';
  const length = obj.ContentLength ?? size;

  if (length !== undefined && length > MULTIPART_THRESHOLD) {
    await uploadMultipart(targetClient, targetCfg.bucket, key, obj.Body, contentType);
  } else {
    await targetClient.send(
      new PutObjectCommand({
        Bucket: targetCfg.bucket,
        Key: key,
        Body: obj.Body,
        ContentLength: length,
        ContentType: contentType,
      }),
    );
  }
}

async function listAllObjects(client, bucket) {
  const items = [];
  let token;
  do {
    const res = await client.send(
      new ListObjectsV2Command({ Bucket: bucket, ContinuationToken: token }),
    );
    if (res.Contents) items.push(...res.Contents);
    token = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (token);
  return items;
}

async function syncMongoBuckets(targetClient) {
  const mongoUri = opt(process.env.MONGODB_URI);
  if (!mongoUri) {
    console.warn('[db] MONGODB_URI not set; skipping MongoDB bucket update.');
    return 0;
  }

  await mongoose.connect(mongoUri);
  try {
    const docs = await FileModel.find({ bucket: { $ne: targetCfg.bucket } })
      .select('_id bucket objectKey sizeBytes')
      .lean();

    let updated = 0;
    for (const doc of docs) {
      const ok = await existsWithSize(targetClient, targetCfg.bucket, doc.objectKey);
      if (!ok) {
        console.warn(`[db] skip ${doc._id} (${doc.objectKey}): not found in target bucket`);
        continue;
      }
      if (!DRY_RUN) {
        await FileModel.updateOne(
          { _id: doc._id },
          { $set: { bucket: targetCfg.bucket } },
        );
      }
      updated += 1;
    }
    return updated;
  } finally {
    await mongoose.disconnect();
  }
}

async function main() {
  validateTarget();

  const sourceClient = makeClient(sourceCfg, true);
  const targetClient = makeClient(targetCfg, Boolean(targetCfg.endpoint));

  console.log(
    `[migrate] ${DRY_RUN ? 'DRY RUN ' : ''}${sourceCfg.endpoint}/${sourceCfg.bucket} -> ` +
      `AWS S3 ${targetCfg.bucket} (${targetCfg.region})`,
  );

  await sourceClient.send(new HeadBucketCommand({ Bucket: sourceCfg.bucket }));
  await targetClient.send(new HeadBucketCommand({ Bucket: targetCfg.bucket }));

  const objects = await listAllObjects(sourceClient, sourceCfg.bucket);
  console.log(`[migrate] Found ${objects.length} object(s) in source bucket.`);

  let copied = 0;
  let skipped = 0;
  let failed = 0;

  for (const item of objects) {
    const key = item.Key;
    try {
      const alreadyThere = await existsWithSize(
        targetClient,
        targetCfg.bucket,
        key,
        item.Size,
      );
      if (alreadyThere) {
        skipped += 1;
        continue;
      }
      if (DRY_RUN) {
        console.log(`[dry-run] would copy: ${key} (${item.Size} bytes)`);
        copied += 1;
        continue;
      }
      await copyObject(sourceClient, targetClient, key, item.Size);
      copied += 1;
      console.log(`[copied] ${key} (${item.Size} bytes)`);
    } catch (err) {
      failed += 1;
      console.error(`[failed] ${key}: ${err.message}`);
    }
  }

  let dbUpdated = 0;
  if (!SKIP_DB) {
    dbUpdated = await syncMongoBuckets(targetClient);
  }

  console.log(
    `[summary] total=${objects.length} copied=${copied} skipped=${skipped} ` +
      `failed=${failed} dbUpdated=${dbUpdated}${DRY_RUN ? ' (dry-run)' : ''}`,
  );
  if (failed > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error('[migrate] Fatal:', err.message);
  process.exit(1);
});
