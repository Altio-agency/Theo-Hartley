import { z } from 'zod';
import { brand } from '@/data/brand.config';
import { prisma } from '../db.js';

// Defaults come from the site's own brand.config so the front end and the server never disagree.
// The owner can change them in the admin; saved values win.
export const settingsSchema = z.object({
  booking: z.object({
    maxParty: z.number().int().min(1).max(12),
    holdHours: z.number().int().min(1).max(336),
    depositPercent: z.number().int().min(0).max(100),
    balanceDueDays: z.number().int().min(0).max(365),
    maxActive: z.number().int().min(1).max(20),
    breakAfter: z.number().int().min(1).max(20),
    breakMonths: z.number().int().min(0).max(36),
    freeCancelDays: z.number().int().min(0).max(365),
    termsVersion: z.string().min(1).max(60),
  }),
  shop: z.object({
    personal: z.number().int().min(0).max(10_000_000),
    commercial: z.number().int().min(0).max(10_000_000),
    downloadDays: z.number().int().min(1).max(365),
    downloadLimit: z.number().int().min(1).max(50),
  }),
  watermark: z.object({ version: z.number().int().min(1), opacity: z.number().min(0.1).max(0.9) }),
  contact: z.object({ whatsapp: z.string().max(30), phone: z.string().max(40), email: z.string().max(200) }),
});
export type Settings = z.infer<typeof settingsSchema>;

export const defaultSettings = (): Settings => ({
  booking: {
    maxParty: brand.booking.maxParty,
    holdHours: brand.booking.holdHours,
    depositPercent: brand.booking.depositPercent,
    balanceDueDays: brand.booking.balanceDueDays,
    maxActive: brand.booking.maxActive,
    breakAfter: brand.booking.breakAfter,
    breakMonths: brand.booking.breakMonths,
    freeCancelDays: 14,
    termsVersion: 'Terms of travel v1.2',
  },
  shop: { personal: brand.licences.personal, commercial: brand.licences.commercial, downloadDays: brand.downloadDays, downloadLimit: brand.downloadLimit },
  watermark: { version: 1, opacity: 0.32 },
  contact: { whatsapp: brand.whatsapp, phone: brand.phone, email: brand.email },
});

let cache: { at: number; value: Settings } | null = null;
export const clearSettingsCache = () => { cache = null; };

export async function getSettings(): Promise<Settings> {
  if (cache && Date.now() - cache.at < 15_000) return cache.value;
  const rows = await prisma.setting.findMany();
  const d = defaultSettings();
  const saved = Object.fromEntries(rows.map((r) => [r.key, r.value])) as Partial<Record<keyof Settings, object>>;
  const value = settingsSchema.parse({
    booking: { ...d.booking, ...saved.booking },
    shop: { ...d.shop, ...saved.shop },
    watermark: { ...d.watermark, ...saved.watermark },
    contact: { ...d.contact, ...saved.contact },
  });
  cache = { at: Date.now(), value };
  return value;
}

export async function saveSettings(patch: Partial<Settings>) {
  const current = await getSettings();
  const next = settingsSchema.parse({
    booking: { ...current.booking, ...patch.booking },
    shop: { ...current.shop, ...patch.shop },
    watermark: { ...current.watermark, ...patch.watermark },
    contact: { ...current.contact, ...patch.contact },
  });
  for (const key of Object.keys(next) as (keyof Settings)[]) {
    await prisma.setting.upsert({ where: { key }, create: { key, value: next[key] }, update: { value: next[key] } });
  }
  clearSettingsCache();
  return next;
}
