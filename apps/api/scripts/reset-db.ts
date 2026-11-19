// Deletes the local SQLite database and the uploaded photos, then rebuilds and seeds. Development only.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

if (process.env.NODE_ENV === 'production') throw new Error('Refusing to reset a production database.');
const root = path.resolve(import.meta.dirname, '..');
for (const f of ['dev.db', 'dev.db-journal']) fs.rmSync(path.join(root, 'prisma', f), { force: true });
fs.rmSync(path.join(root, 'uploads'), { recursive: true, force: true });
execSync('npm run setup', { cwd: root, stdio: 'inherit' });
