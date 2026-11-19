import fs from 'node:fs';
import type { Order, OrderItem, ShopPhoto } from '../../prisma/client/index.js';
import { prisma } from '../db.js';
import { getSettings, type Settings } from '../lib/settings.js';
import { HttpError, conflict, notFound, randomToken, sha256 } from '../lib/util.js';
import { sendMail, siteLink } from '../lib/mailer.js';
import { WIDTHS, privatePath, removeDerivatives, writeDerivatives } from '../lib/images.js';
import { env } from '../env.js';

export type Licence = 'personal' | 'commercial';

export const priceFor = (p: Pick<ShopPhoto, 'personalPrice' | 'commercialPrice'>, licence: Licence, s: Settings) =>
  licence === 'personal' ? (p.personalPrice ?? s.shop.personal) : (p.commercialPrice ?? s.shop.commercial);

/** What the public site may know about a shop photo. The private original path is never included. */
export function shopPhotoDto(p: ShopPhoto, s: Settings) {
  const widths = WIDTHS.filter((w) => w <= Math.max(480, Math.min(1600, p.w)));
  return {
    id: p.slug, title: p.title, alt: p.alt, place: p.place, chapter: p.chapter, time: p.takenAt, orientation: p.orientation, w: p.w, h: p.h,
    previews: widths.map((w) => ({ width: w, url: `/uploads/${p.previewBase}-${w}.webp?v=${p.watermarkVersion}` })),
    personal: priceFor(p, 'personal', s), commercial: priceFor(p, 'commercial', s), journey: p.journeySlug ?? undefined, active: p.active,
  };
}

type OrderFull = Order & { items: (OrderItem & { photo: { slug: string } })[] };

export async function orderDto(o: OrderFull) {
  const s = await getSettings();
  const tokens = await prisma.downloadToken.findMany({ where: { item: { orderId: o.id } }, include: { logs: true } });
  const used = tokens.reduce((n, t) => n + t.logs.length, 0);
  const expires = tokens.map((t) => t.expiresAt.getTime());
  return {
    ref: o.ref, email: o.email, name: o.name, status: o.status, total: o.total, currency: o.currency, createdAt: o.createdAt.toISOString(), paidAt: o.paidAt?.toISOString(),
    items: o.items.map((i) => ({ photo: i.photo.slug, licence: i.licence, price: i.price })),
    linkExpiresAt: expires.length ? new Date(Math.max(...expires)).toISOString() : undefined, downloadsUsed: used, downloadLimit: s.shop.downloadLimit,
  };
}

export async function createOrder(input: { name: string; email: string; items: { photo: string; licence: Licence }[]; userId?: string; idemKey?: string }) {
  if (input.idemKey) {
    const again = await prisma.order.findUnique({ where: { idemKey: input.idemKey }, include: { items: { include: { photo: { select: { slug: true } } } } } });
    if (again && again.email === input.email) return { order: again, replay: true };
  }
  const s = await getSettings();
  const wanted = new Map(input.items.map((i) => [i.photo, i.licence])); // one licence per photo, last one wins
  const photos = await prisma.shopPhoto.findMany({ where: { slug: { in: [...wanted.keys()] }, active: true } });
  if (photos.length !== wanted.size) throw new HttpError(400, 'One of the photos is no longer for sale', 'photo_gone');
  const lines = photos.map((p) => ({ photoId: p.id, licence: wanted.get(p.slug)!, price: priceFor(p, wanted.get(p.slug)!, s) }));
  const total = lines.reduce((n, l) => n + l.price, 0);
  const order = await prisma.$transaction(async (tx) => {
    const seq = await tx.counter.upsert({ where: { key: 'order' }, create: { key: 'order', value: 46 }, update: { value: { increment: 1 } } });
    return tx.order.create({
      data: { ref: `TH-P-${String(seq.value).padStart(4, '0')}`, userId: input.userId, email: input.email, name: input.name, total, idemKey: input.idemKey, items: { create: lines } },
      include: { items: { include: { photo: { select: { slug: true } } } } },
    });
  });
  await sendMail({ to: input.email, kind: 'order-received', subject: `Your photo order ${order.ref}`, text: `Thank you, ${input.name}. We received your order ${order.ref} (${order.items.length} photo${order.items.length === 1 ? '' : 's'}, total ${(total / 100).toFixed(2)} EUR).\n\nPayment is by bank transfer: Theo will send you the details shortly, and your download links arrive by email as soon as the payment is received.` });
  await sendMail({ to: s.contact.email, kind: 'order-new', subject: `New photo order ${order.ref}`, text: `${input.name} <${input.email}> ordered ${order.items.length} photo(s), ${(total / 100).toFixed(2)} EUR. Mark it paid in the admin when the transfer arrives.` });
  return { order, replay: false };
}

/** Issues one download token per item. Only a hash is stored, so a link can be sent again only by issuing new ones. */
async function issueLinks(orderId: string) {
  const s = await getSettings();
  const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: { include: { photo: true } } } });
  await prisma.downloadToken.deleteMany({ where: { item: { orderId } } });
  const links: string[] = [];
  for (const item of order.items) {
    const token = randomToken(32);
    await prisma.downloadToken.create({ data: { id: sha256(token), itemId: item.id, expiresAt: new Date(Date.now() + s.shop.downloadDays * 86_400_000), usesLeft: s.shop.downloadLimit } });
    links.push(`${item.photo.slug} (${item.licence} licence): ${siteLink(`/api/public/download/${token}`)}`);
  }
  await sendMail({ to: order.email, kind: 'order-links', subject: `Your photos are ready (${order.ref})`, text: `Payment received, thank you. Your files:\n\n${links.join('\n')}\n\nEach link works ${s.shop.downloadLimit} times and expires in ${s.shop.downloadDays} days. The licence you chose is shown on your receipt and in the terms of sale.` });
}

export async function markPaid(ref: string) {
  const o = await prisma.order.findUnique({ where: { ref } });
  if (!o) throw notFound('Order not found');
  if (o.status === 'cancelled') throw conflict('A cancelled order cannot be marked paid', 'bad_state');
  if (o.status !== 'paid') await prisma.order.update({ where: { id: o.id }, data: { status: 'paid', paidAt: new Date() } });
  await issueLinks(o.id);
}

export async function resendLinks(ref: string, onlyEmail?: string) {
  const o = await prisma.order.findUnique({ where: { ref } });
  if (!o || (onlyEmail && o.email !== onlyEmail)) throw notFound('Order not found');
  if (o.status !== 'paid') throw conflict('The order is not paid yet', 'not_paid');
  await issueLinks(o.id);
}

/** Streams the private original for a valid token. Each successful call uses one of the allowed downloads and is logged. */
export async function claimDownload(token: string, ipHash: string) {
  const row = await prisma.downloadToken.findUnique({ where: { id: sha256(token) }, include: { item: { include: { photo: true, order: true } } } });
  if (!row || row.expiresAt <= new Date() || row.item.order.status !== 'paid') throw notFound('This download link is not valid');
  if (!row.item.photo.originalPath) throw notFound('This file is not available');
  const file = privatePath(row.item.photo.originalPath);
  if (!fs.existsSync(file)) throw notFound('This file is not available');
  const taken = await prisma.downloadToken.updateMany({ where: { id: row.id, usesLeft: { gt: 0 } }, data: { usesLeft: { decrement: 1 } } });
  if (taken.count !== 1) throw new HttpError(410, 'This link has been used the maximum number of times', 'link_used');
  await prisma.downloadLog.create({ data: { tokenId: row.id, ipHash } });
  const ext = file.split('.').pop() ?? 'jpg';
  return { file, name: `theo-hartley-${row.item.photo.slug}-${row.item.licence}.${ext}`, order: row.item.order.ref };
}

/** Re-renders every shop preview from its private original with the current watermark settings. */
export async function regeneratePreviews(version: number, opacity: number) {
  const photos = await prisma.shopPhoto.findMany();
  let n = 0;
  for (const p of photos) {
    if (!p.originalPath || !fs.existsSync(privatePath(p.originalPath))) continue;
    const buf = fs.readFileSync(privatePath(p.originalPath));
    removeDerivatives(p.previewBase, env.publicDir);
    await writeDerivatives(buf, p.previewBase, env.publicDir, { watermark: { opacity } });
    await prisma.shopPhoto.update({ where: { id: p.id }, data: { watermarkVersion: version } });
    n += 1;
  }
  return n;
}
