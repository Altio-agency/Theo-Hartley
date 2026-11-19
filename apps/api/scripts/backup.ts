// Copies the database and the photo folders into a dated folder. SQLite only: for PostgreSQL run `pg_dump` (see docs/BACKEND.md).
//   tsx scripts/backup.ts [target-folder]
// Restore: stop the server, copy the files back, start it. Test a restore once before launch.
import fs from 'node:fs';
import path from 'node:path';
import { env } from '../src/env.js';

const url = process.env.DATABASE_URL ?? '';
// Prisma resolves SQLite paths from the folder of the schema file (prisma/generated).
const dbFile = url.startsWith('file:') ? path.resolve(env.root, 'prisma', 'generated', url.slice(5)) : null;
if (!dbFile) { console.error('This script backs up SQLite. For PostgreSQL use pg_dump.'); process.exit(1); }
if (!fs.existsSync(dbFile)) { console.error(`Database not found: ${dbFile}`); process.exit(1); }

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const target = path.resolve(process.argv[2] ?? path.join(env.root, 'backups'), stamp);
fs.mkdirSync(target, { recursive: true });
fs.copyFileSync(dbFile, path.join(target, path.basename(dbFile)));
fs.cpSync(env.privateDir, path.join(target, 'private'), { recursive: true });
fs.cpSync(env.publicDir, path.join(target, 'public'), { recursive: true });
fs.chmodSync(target, 0o700); // the private folder holds the original photos
console.log(`Backup written to ${target}`);
