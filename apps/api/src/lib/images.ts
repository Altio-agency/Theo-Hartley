import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { env } from '../env.js';
import { HttpError, bad } from './util.js';

/** Image pipeline. Originals go to the PRIVATE folder untouched. Public files are re-encoded WebP with all metadata
 *  (EXIF, GPS) removed. Shop previews are watermarked by compositing pixels, not by a CSS overlay. */

export const WIDTHS = [480, 960, 1600] as const;
export const PREVIEW_CAP = 1600; // longest edge of any public shop file
const MAX_PIXELS = 80_000_000; // decompression-bomb guard (80 MP)
const FORMATS: Record<string, string> = { jpeg: 'jpg', png: 'png', webp: 'webp', tiff: 'tif', heif: 'heic', avif: 'avif' };

export type Decoded = { w: number; h: number; format: string; ext: string; orientation: 'landscape' | 'portrait' | 'square' };

/** Type check by decoding, not by file name or declared mime type. */
export async function decode(buf: Buffer): Promise<Decoded> {
  try {
    const img = sharp(buf, { limitInputPixels: MAX_PIXELS, failOn: 'error' });
    const m = await img.metadata();
    const ext = m.format ? FORMATS[m.format] : undefined;
    if (!ext || !m.width || !m.height) throw new Error('unsupported');
    // EXIF orientation 5-8 swaps the stored width and height.
    const swap = (m.orientation ?? 1) >= 5;
    const w = swap ? m.height : m.width;
    const h = swap ? m.width : m.height;
    if (w < 600 || h < 400) throw bad('The photo is too small (at least 600 × 400 px)', 'image_small');
    const r = w / h;
    return { w, h, format: m.format!, ext, orientation: r > 1.05 ? 'landscape' : r < 0.95 ? 'portrait' : 'square' };
  } catch (e) {
    if (e instanceof Error && 'status' in e) throw e;
    throw bad('This file is not a valid photo', 'bad_image');
  }
}

export function ensureDirs() {
  fs.mkdirSync(env.publicDir, { recursive: true });
  fs.mkdirSync(env.privateDir, { recursive: true });
}

export const newId = () => crypto.randomBytes(9).toString('base64url').replace(/[-_]/g, 'x').toLowerCase();

/** The TH monogram drawn with plain shapes so the watermark never depends on a font being installed. */
function monogram(x: number, y: number, s: number, fill: string, stroke: string) {
  const u = s / 10;
  const rects = [
    [0, 0, 10, 2.4], [3.8, 2.4, 2.4, 7.6], // T
    [12, 0, 2.4, 10], [20.6, 0, 2.4, 10], [12, 3.8, 11, 2.4], // H
  ];
  return rects.map(([rx, ry, rw, rh]) => `<rect x="${x + rx * u}" y="${y + ry * u}" width="${rw * u}" height="${rh * u}" fill="${fill}" stroke="${stroke}" stroke-width="${u * 0.35}"/>`).join('');
}

/** Diagonal repeating pattern of the monogram plus a stronger mark in the corner, sized for the image. */
export function watermarkSvg(w: number, h: number, opacity: number): Buffer {
  const cell = Math.max(150, Math.round(Math.max(w, h) / 6));
  const mark = Math.round(cell * 0.3);
  const corner = Math.round(Math.max(w, h) * 0.07);
  const tile = `<pattern id="p" width="${cell}" height="${cell}" patternUnits="userSpaceOnUse" patternTransform="rotate(-28)">
    <g opacity="${opacity}">${monogram(cell * 0.18, cell * 0.2, mark, '#ffffff', '#0b1b3a')}</g>
    <g opacity="${opacity * 0.8}">${monogram(cell * 0.68, cell * 0.7, mark, '#ffffff', '#0b1b3a')}</g>
  </pattern>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${tile}</defs>
    <rect width="${w}" height="${h}" fill="url(#p)"/>
    <g opacity="${Math.min(0.9, opacity + 0.35)}">${monogram(w - corner * 2.5 - 18, h - corner - 18, corner, '#ffffff', '#0b1b3a')}</g></svg>`;
  return Buffer.from(svg);
}

type Variant = { file: string; width: number; height: number };

/** Writes `<base>-<width>.webp` for every width that is not larger than the source. Never upscales. */
async function writeAll(original: Buffer, base: string, dir: string, opts: { watermark?: { opacity: number } } = {}): Promise<Variant[]> {
  fs.mkdirSync(dir, { recursive: true });
  const out: Variant[] = [];
  const meta = await decode(original);
  const widths = WIDTHS.filter((w) => w <= PREVIEW_CAP && (w <= meta.w || w === WIDTHS[0]));
  if (!widths.length) widths.push(WIDTHS[0]);
  for (const width of widths) {
    const target = Math.min(width, meta.w);
    let img = sharp(original, { limitInputPixels: MAX_PIXELS }).rotate().resize({ width: target, withoutEnlargement: true });
    if (opts.watermark) {
      const buf = await img.toBuffer({ resolveWithObject: true });
      const wm = watermarkSvg(buf.info.width, buf.info.height, opts.watermark.opacity);
      img = sharp(buf.data).composite([{ input: wm, top: 0, left: 0 }]);
    }
    // No .withMetadata(): sharp then strips EXIF, GPS and the colour profile from the output.
    const { data, info } = await img.webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
    const file = `${base}-${width}.webp`;
    fs.writeFileSync(path.join(dir, file), data);
    out.push({ file, width: info.width, height: info.height });
  }
  return out;
}


// Image work is CPU heavy: at most 2 photos are processed at once and at most 12 wait, so a flood of uploads cannot starve the site.
sharp.concurrency(2);
let running = 0;
const waiting: (() => void)[] = [];
async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= 2) {
    if (waiting.length >= 12) throw new HttpError(503, 'The server is busy processing photos. Try again in a minute.', 'busy');
    await new Promise<void>((r) => waiting.push(r));
  }
  running += 1;
  try { return await fn(); } finally { running -= 1; waiting.shift()?.(); }
}

/** Never leaves half a set behind, and turns any decoding problem into a clean 400. */
export async function writeDerivatives(original: Buffer, base: string, dir: string, opts: { watermark?: { opacity: number } } = {}): Promise<Variant[]> {
  try {
    return await slot(() => writeAll(original, base, dir, opts));
  } catch (e) {
    removeDerivatives(base, dir);
    if (e instanceof Error && 'status' in e) throw e;
    throw bad('This file is not a valid photo', 'bad_image');
  }
}

export function removeDerivatives(base: string, dir: string) {
  for (const w of WIDTHS) {
    try { fs.rmSync(path.join(dir, `${base}-${w}.webp`), { force: true }); } catch { /* a locked file is left behind: the row is already gone, nothing links to it */ }
  }
}

export function savePrivate(buf: Buffer, ext: string): string {
  fs.mkdirSync(env.privateDir, { recursive: true });
  const name = `${newId()}${newId()}.${ext}`; // random: nothing in the name says what the photo is
  fs.writeFileSync(path.join(env.privateDir, name), buf, { mode: 0o600 });
  return name;
}

export function privatePath(name: string): string {
  const safe = path.basename(name);
  return path.join(env.privateDir, safe);
}
