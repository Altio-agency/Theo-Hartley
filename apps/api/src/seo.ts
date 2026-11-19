import { prisma } from './db.js';
import { env } from './env.js';

const LOCALES = ['en', 'fr'];
const STATIC = ['', 'journeys', 'the-bus', 'about', 'gallery', 'prints', 'journal', 'faq', 'contact', 'legal/privacy', 'legal/terms-of-travel', 'legal/terms-of-sale', 'legal/cookies', 'legal/accessibility'];

const url = (l: string, p: string) => `${env.siteOrigin}/${l}/${p ? `${p}/` : ''}`;
const entry = (p: string, lastmod?: Date) =>
  `<url><loc>${url('en', p)}</loc>${LOCALES.map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${url(l, p)}"/>`).join('')}<xhtml:link rel="alternate" hreflang="x-default" href="${url('en', p)}"/>${lastmod ? `<lastmod>${lastmod.toISOString().slice(0, 10)}</lastmod>` : ''}</url>`;

/** Sitemap built from the database, so new journeys, photos and posts appear without a rebuild. Account, cart, booking and admin pages are left out on purpose. */
export async function buildSitemap() {
  const [journeys, photos, posts] = await Promise.all([
    prisma.journey.findMany({ where: { status: { not: 'draft' } }, select: { slug: true, updatedAt: true } }),
    prisma.shopPhoto.findMany({ where: { active: true }, select: { slug: true, createdAt: true } }),
    prisma.post.findMany({ where: { published: true }, select: { slug: true, updatedAt: true } }),
  ]);
  const body = [
    ...STATIC.map((p) => entry(p)),
    ...journeys.map((j) => entry(`journeys/${j.slug}`, j.updatedAt)),
    ...photos.map((p) => entry(`prints/${p.slug}`, p.createdAt)),
    ...posts.map((p) => entry(`journal/${p.slug}`, p.updatedAt)),
  ].join('');
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${body}</urlset>`;
}

export const buildRobots = () => `User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /api/\nDisallow: /*/account/\nDisallow: /*/cart/\nDisallow: /*/book/\nDisallow: /*/booking/\nSitemap: ${env.siteOrigin}/sitemap.xml\n`;
