// Builds the static site for local tests and previews: the example business details are allowed (a real release build refuses them).
import { spawnSync } from 'node:child_process';
const r = spawnSync('npx', ['next', 'build'], { stdio: 'inherit', shell: true, env: { ...process.env, ALLOW_PLACEHOLDER_BUILD: '1' } });
process.exit(r.status ?? 1);
