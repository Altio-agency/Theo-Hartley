import manifest from './images.json';
import type { Locale } from '@/data/brand.config';

export type PhotoMeta = {
  w: number;
  h: number;
  sizes: number[];
  blur: string;
  alt: Record<Locale, string>;
  cap: Record<Locale, string>;
  credit: { source: string; url: string; imageId: string };
};

export const photos = manifest as unknown as Record<string, PhotoMeta>;

export function photo(id: string): PhotoMeta {
  const p = photos[id];
  if (!p) throw new Error(`Unknown photo id "${id}". Add it to apps/web/scripts/photos.json and run npm run images.`);
  return p;
}

export const photoSrc = (id: string, width: number) => `/images/${id}-${width}.webp`;

export const photoSrcSet = (id: string): string =>
  photo(id)
    .sizes.map((w) => `${photoSrc(id, w)} ${w}w`)
    .join(', ');

export const isPortrait = (id: string) => photo(id).h > photo(id).w;
