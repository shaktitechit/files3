/**
 * Orchestrates startup tasks that are not pure HTTP: object storage probe + job queue wiring.
 */
const config = require('../config');
const authService = require('../services/auth.service');
const s3Service = require('../services/s3.service');
const filesService = require('../services/files.service');
const { createFileQueue } = require('../workers/file.worker');

async function bootstrapBackgroundJobs() {
  await authService.ensureAdminSeeded();
  const s3Ok = await s3Service.tryInitS3();
  if (s3Ok) {
    console.log('[s3] bucket ready');
  } else {
    console.warn(
      `[s3] MinIO not reachable at ${config.s3.endpoint} — API will start; file uploads need MinIO (docker compose up -d).`,
    );
  }

  const fileQueue = createFileQueue();
  filesService.setFileQueue(fileQueue);
}

module.exports = { bootstrapBackgroundJobs };
