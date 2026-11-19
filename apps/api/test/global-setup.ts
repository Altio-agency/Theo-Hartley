import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const env = { ...process.env, NODE_ENV: 'test', DB_PROVIDER: 'sqlite', DATABASE_URL: 'file:../test.db', OWNER_EMAIL: 'owner@test.example', OWNER_PASSWORD: 'Owner-Passw0rd-Test', OWNER_NAME: 'Test Owner', SESSION_SECRET: 'test-secret-test-secret-test-secret-123456', IP_HASH_SALT: 'test-salt-test-salt-1234', PUBLIC_UPLOAD_DIR: 'uploads-test/public', PRIVATE_UPLOAD_DIR: 'uploads-test/private' };
const bin = (p: string) => path.join(root, '../../node_modules', p);
const run = (cmd: string) => execSync(cmd, { cwd: root, env, stdio: 'pipe' });

export default function setup() {
  for (const f of ['test.db', 'test.db-journal']) fs.rmSync(path.join(root, 'prisma', f), { force: true });
  fs.rmSync(path.join(root, 'uploads-test'), { recursive: true, force: true });
  run(`node "${bin('tsx/dist/cli.mjs')}" scripts/make-schema.ts`);
  run(`node "${bin('prisma/build/index.js')}" db push --skip-generate --schema prisma/generated/schema.prisma`);
  run(`node "${bin('tsx/dist/cli.mjs')}" prisma/seed.ts --catalog`);
}
