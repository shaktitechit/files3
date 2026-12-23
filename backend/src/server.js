/**
 * Process entry: database connection, background orchestration, HTTP listen.
 */
const mongoose = require('mongoose');
const config = require('./config');
const { bootstrapBackgroundJobs } = require('./orchestrators/background.orchestrator');
const app = require('./app');

async function main() {
  await mongoose.connect(config.mongodbUri);
  console.log('[db] connected');

  await bootstrapBackgroundJobs();

  app.listen(config.port, () => {
    console.log(`[http] http://localhost:${config.port}/api`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
