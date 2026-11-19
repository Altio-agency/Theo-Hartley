import { env } from './env.js';
import { createApp } from './app.js';
import { prisma } from './db.js';
import { applyServerLimits } from './security.js';
import { log } from './lib/log.js';
import { runMaintenance } from './lib/maintenance.js';

const app = createApp();
const server = app.listen(env.port, () => log.warn(`Theo Hartley API + site on port ${env.port}`));

applyServerLimits(server);

// Every minute: holds that ran out release their seats, finished journeys complete.
const job = setInterval(() => { runMaintenance().catch(() => log.error('maintenance job failed')); }, 60_000);
runMaintenance().catch(() => undefined);

const stop = () => { clearInterval(job); server.close(() => prisma.$disconnect().then(() => process.exit(0))); setTimeout(() => process.exit(1), 8000).unref(); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
