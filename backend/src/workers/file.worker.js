/**
 * Bull worker: consumes file-processing jobs (stub updates DB to ready/passed).
 */
const Queue = require('bull');
const config = require('../config');
const filesService = require('../services/files.service');

function createFileQueue() {
  const q = new Queue('file-processing', {
    redis: { host: config.redis.host, port: config.redis.port },
  });

  q.process('process', async (job) => {
    const { fileId } = job.data;
    await filesService.applyProcessingSuccess(fileId);
  });

  q.on('failed', (job, err) => {
    console.error(`[file-processing] job ${job.id} failed:`, err.message);
  });

  return q;
}

module.exports = { createFileQueue };
