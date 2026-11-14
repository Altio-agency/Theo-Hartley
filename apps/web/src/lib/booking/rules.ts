import { brand } from '@/data/brand.config';
import type { Booking, Journey } from '@/lib/types';

// Pure functions: no browser, no database. The backend will reuse the same rules.

export type LimitState = 'ok' | 'at_limit' | 'cool_off';

export type LimitResult = {
  state: LimitState;
  active: number;
  max: number;
  completedInRow: number;
  /** Set when state is 'cool_off': the first day the person can book again. */
  canBookAfter?: string;
};

type Rules = { maxActive: number; breakAfter: number; breakMonths: number };
type WithJourney = Pick<Booking, 'status' | 'journey'>;

const ACTIVE = new Set(['held', 'confirmed']);

export function addMonths(date: Date, months: number): Date {
  const d = new Date(date.getTime());
  d.setUTCMonth(d.getUTCMonth() + months);
  return d;
}

/**
 * Booking limit: at most `maxActive` active bookings (held or confirmed, journey not finished yet).
 * After `breakAfter` completed journeys in a row, a break of `breakMonths` starts at the end of the last one.
 * "In a row" means the gap between two journeys was shorter than the break.
 */
export function evaluateBookingLimit(
  bookings: WithJourney[],
  journeys: Pick<Journey, 'slug' | 'start' | 'end'>[],
  now: Date,
  rules: Rules = brand.booking,
): LimitResult {
  const bySlug = new Map(journeys.map((j) => [j.slug, j]));
  const active = bookings.filter((b) => ACTIVE.has(b.status) && new Date(bySlug.get(b.journey)?.end ?? now) >= now).length;

  const done = bookings
    .filter((b) => b.status === 'completed')
    .map((b) => bySlug.get(b.journey))
    .filter((j): j is NonNullable<typeof j> => Boolean(j))
    .sort((a, b) => new Date(a.end).getTime() - new Date(b.end).getTime());

  // Count the current run of journeys that follow each other without a full break between them.
  let run = 0;
  let lastEnd: Date | null = null;
  for (const j of done) {
    const start = new Date(j.start);
    if (lastEnd && start >= addMonths(lastEnd, rules.breakMonths)) run = 0;
    run += 1;
    lastEnd = new Date(j.end);
  }

  if (run >= rules.breakAfter && lastEnd) {
    const until = addMonths(lastEnd, rules.breakMonths);
    if (now < until) {
      return { state: 'cool_off', active, max: rules.maxActive, completedInRow: run, canBookAfter: until.toISOString() };
    }
    run = 0; // the break is over, the run starts again
  }
  if (active >= rules.maxActive) return { state: 'at_limit', active, max: rules.maxActive, completedInRow: run };
  return { state: 'ok', active, max: rules.maxActive, completedInRow: run };
}

export function holdExpiry(now: Date, hours: number = brand.booking.holdHours): Date {
  return new Date(now.getTime() + hours * 3600 * 1000);
}

export function isHoldExpired(booking: Pick<Booking, 'status' | 'holdExpiresAt'>, now: Date): boolean {
  return booking.status === 'held' && !!booking.holdExpiresAt && new Date(booking.holdExpiresAt) <= now;
}

/** Seats still free on the bus, counting the demo bookings made in this browser. */
export function seatsLeft(journey: Pick<Journey, 'seats' | 'taken'>, bookings: Pick<Booking, 'status' | 'kind' | 'party'>[]): number {
  const mine = bookings.filter((b) => b.kind === 'seat' && ACTIVE.has(b.status)).reduce((n, b) => n + b.party, 0);
  return Math.max(0, journey.seats - journey.taken - mine);
}

export function ownSpotsLeft(journey: Pick<Journey, 'ownCap' | 'ownTaken'>, bookings: Pick<Booking, 'status' | 'kind' | 'party'>[]): number {
  const mine = bookings.filter((b) => b.kind === 'own_vehicle' && ACTIVE.has(b.status)).reduce((n, b) => n + b.party, 0);
  return Math.max(0, journey.ownCap - journey.ownTaken - mine);
}
