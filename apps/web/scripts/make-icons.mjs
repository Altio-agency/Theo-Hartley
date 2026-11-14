// Draws the TH monogram icons from one SVG: favicon, home-screen icons for iPhone and Android.
// Run with: npm run icons. These are the only PNG files the site ships (home-screen icons need PNG).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'public');
fs.mkdirSync(path.join(out, 'icons'), { recursive: true });

const mark = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" fill="#2336c7"/>
  <g fill="#ffffff" transform="translate(${pad} ${pad}) scale(${(64 - pad * 2) / 64})">
    <rect x="8" y="14" width="26" height="7"/>
    <rect x="17.5" y="14" width="7" height="36"/>
    <rect x="38" y="14" width="7" height="36"/>
    <rect x="52" y="14" width="7" height="36"/>
    <rect x="38" y="29" width="21" height="7" fill="#d6f25b"/>
  </g>
</svg>`;

fs.writeFileSync(path.join(out, 'icon.svg'), mark(0));
for (const [file, size, pad] of [
  ['apple-touch-icon.png', 180, 6],
  ['icon-192.png', 192, 6],
  ['icon-512.png', 512, 6],
  ['icon-maskable-512.png', 512, 14], // extra padding: Android crops maskable icons to a circle
]) {
  await sharp(Buffer.from(mark(pad))).resize(size, size).png().toFile(path.join(out, 'icons', file));
}

fs.writeFileSync(
  path.join(out, 'manifest.webmanifest'),
  JSON.stringify(
    {
      name: 'Theo Hartley',
      short_name: 'Theo Hartley',
      description: 'Small-group journeys across Morocco, by bus or in convoy.',
      start_url: '/en/',
      scope: '/',
      display: 'standalone',
      background_color: '#e9eef4',
      theme_color: '#2336c7',
      icons: [
        { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    null,
    2,
  ),
);
console.log('icons and manifest written to public/');
