// Builds the responsive WebP sets, blur placeholders and the typed manifest used by <Media>.
//   Originals (2400 px or more on the long edge) go in assets-src/originals/NN.jpg. They are NOT committed.
//   Output: public/images/<slug>-<width>.webp, src/data/images.json, public/og.jpg and CREDITS.md at the repo root.
// Only free-licence photos may be added here. Keep scripts/photos.json and CREDITS.md in step.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.join(here, '..');
const repo = path.join(web, '..', '..');
const SRC = path.join(repo, 'assets-src', 'originals');
const OUT = path.join(web, 'public', 'images');
const WIDTHS = [480, 960, 1600];
const QUALITY = 80;

const list = JSON.parse(fs.readFileSync(path.join(here, 'photos.json'), 'utf8'));
fs.mkdirSync(OUT, { recursive: true });

const manifest = {};
let done = 0;
for (const [n, slug, unsplash, altEn, capEn, altFr, capFr] of list) {
  const file = path.join(SRC, String(n).padStart(2, '0') + '.jpg');
  if (!fs.existsSync(file)) {
    console.warn('missing original, skipped:', file);
    continue;
  }
  const img = sharp(file).rotate();
  const meta = await img.metadata();
  const sizes = [];
  for (const w of WIDTHS) {
    if (meta.width < w && w !== WIDTHS[0]) continue;
    const target = Math.min(w, meta.width);
    await img.clone().resize({ width: target }).webp({ quality: QUALITY, effort: 5 }).toFile(path.join(OUT, `${slug}-${w}.webp`));
    sizes.push(w);
  }
  const blur = await img.clone().resize({ width: 16 }).webp({ quality: 40 }).toBuffer();
  manifest[slug] = {
    w: meta.width,
    h: meta.height,
    sizes,
    blur: 'data:image/webp;base64,' + blur.toString('base64'),
    alt: { en: altEn, fr: altFr },
    cap: { en: capEn, fr: capFr },
    credit: { source: 'Unsplash', url: `https://unsplash.com/photos/${unsplash.replace('photo-', '')}`, imageId: unsplash },
  };
  done++;
}
fs.writeFileSync(path.join(web, 'src', 'data', 'images.json'), JSON.stringify(manifest, null, 1));

// Social share image (JPEG is required by most networks)
const og = path.join(SRC, '04.jpg');
if (fs.existsSync(og)) {
  await sharp(og).resize(1200, 630, { fit: 'cover', position: 'centre' }).jpeg({ quality: 82, mozjpeg: true }).toFile(path.join(web, 'public', 'og.jpg'));
}

// CREDITS.md
const rows = Object.entries(manifest).map(([slug, m]) => `| ${slug} | ${m.credit.source} | ${m.credit.imageId} | [link](${m.credit.url}) |`);
fs.writeFileSync(
  path.join(repo, 'CREDITS.md'),
  [
    '# Credits',
    '',
    '## Demo photographs',
    'The demo photographs are free-licence images from Unsplash (https://unsplash.com/license). They are **placeholders**:',
    'replace them with your own photographs, or with images whose licence you have read, before you launch.',
    'Photographer names are not stored here yet: open each link and add the name before you publish this file.',
    '',
    '| File | Source | Image id | Link |',
    '|---|---|---|---|',
    ...rows,
    '',
    '## Fonts',
    '- Instrument Serif, Instrument Sans and DM Mono, SIL Open Font Licence 1.1, self-hosted with @fontsource.',
    '',
    '## Code',
    '- Next.js, React, Sass, Zod (MIT). See package.json for the full list.',
    '',
  ].join('\n'),
);
console.log(`optimised ${done} photos -> ${OUT}`);
