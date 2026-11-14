import { brand } from '@/data/brand.config';
import type { Journey, Kind } from '@/lib/types';

export type PriceBreakdown = {
  unit: number;
  party: number;
  total: number;
  deposit: number;
  balance: number;
};

/** Money is always an integer in minor units. The total the traveller saw is the total stored on the booking. */
export function priceBooking(journey: Pick<Journey, 'price' | 'ownPrice'>, kind: Kind, party: number, depositPercent: number = brand.booking.depositPercent): PriceBreakdown {
  const unit = kind === 'seat' ? journey.price : journey.ownPrice;
  const total = unit * party;
  const deposit = Math.round((total * depositPercent) / 100);
  return { unit, party, total, deposit, balance: total - deposit };
}

export function bookingRef(journeySlug: string, sequence: number, now: Date): string {
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  const code = journeySlug
    .split('-')
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 3);
  return `TH-${code}-${mm}${dd}-${String(sequence).padStart(2, '0')}`;
}
