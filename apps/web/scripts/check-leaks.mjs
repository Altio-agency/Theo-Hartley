// Scans the source and, when it exists, the built site (out/) for words that must never reach visitors:
// tool and assistant names, lorem ipsum, example domains and fake contact numbers.
// Add --built after npm run build to scan the built site too (npm run leaks:built). Exit code 1 means a leak was found.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BANNED = [
  { re: /lorem ipsum|dolor sit amet/i, why: 'filler text' },
  { re: /\bacme\b/i, why: 'placeholder company' },
];
// Only in the BUILT output: example domains and the placeholder phone must be replaced before shipping.
const BUILT_ONLY = [
  { re: /@[a-z0-9-]+\.example\b|theo-hartley\.example/i, why: 'example domain (set NEXT_PUBLIC_SITE_URL and NEXT_PUBLIC_EMAIL)', noJs: true },
  { re: /212600000000|\+212 6 00 00 00 00/, why: 'placeholder phone (set NEXT_PUBLIC_WHATSAPP and NEXT_PUBLIC_PHONE)', noJs: true },
];
const SKIP_DIRS = new Set(['node_modules', '.next', 'out', 'images', 'icons', 'client', 'generated', 'uploads', 'uploads-test']);
const TEXT = /\.(tsx?|mjs|js|json|scss|css|html|txt|md|webmanifest|svg|xml)$/;

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name) && dir !== path.join(root, 'out')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (TEXT.test(entry.name)) yield full;
  }
}

const problems = [];
const scan = (dir, rules, label) => {
  if (!fs.existsSync(dir)) return;
  for (const file of walk(dir)) {
    if (file.endsWith('check-leaks.mjs')) continue;
    const text = fs.readFileSync(file, 'utf8');
    for (const { re, why, noJs } of rules) {
      // the unused fallback values stay inside script bundles; only pages, feeds and the sitemap matter
      if (noJs && file.endsWith('.js')) continue;
      const m = text.match(re);
      if (m) problems.push(`${label} ${path.relative(root, file)}: "${m[0]}" (${why})`);
    }
  }
};

scan(path.join(root, 'src'), BANNED, 'source');
scan(path.join(root, 'scripts'), BANNED, 'source');
scan(path.join(root, 'public'), BANNED, 'public');
// The backend ships with the template, so it is scanned too (its tests are not shipped output).
for (const d of ['src', 'prisma', 'scripts']) scan(path.join(root, '..', 'api', d), BANNED, 'api');
if (process.argv.includes('--built') && fs.existsSync(path.join(root, 'out'))) {
  scan(path.join(root, 'out'), [...BANNED, ...(process.env.ALLOW_PLACEHOLDER_BUILD ? [] : BUILT_ONLY)], 'built');
}

// Only WebP (plus home-screen icons and the social card) may ship as images.
const publicDir = path.join(root, 'public');
const outDir = path.join(root, 'out');
for (const dir of [publicDir, outDir]) {
  if (!fs.existsSync(dir)) continue;
  const stack = [dir];
  while (stack.length) {
    const d = stack.pop();
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) stack.push(full);
      else if (/\.(jpe?g|gif|bmp|tiff?)$/i.test(e.name) && e.name !== 'og.jpg') problems.push(`image ${path.relative(root, full)}: use WebP`);
      else if (/\.png$/i.test(e.name) && !full.includes(`${path.sep}icons${path.sep}`)) problems.push(`image ${path.relative(root, full)}: use WebP (PNG only for home-screen icons)`);
    }
  }
}

if (problems.length) {
  console.error(`Leak scan failed (${problems.length}):\n - ${problems.join('\n - ')}`);
  process.exit(1);
}
console.log('Leak scan clean.');
