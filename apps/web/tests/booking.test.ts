import { describe, expect, it } from 'vitest';
import { bookingRef, priceBooking } from '@/lib/booking/pricing';
import { addMonths, evaluateBookingLimit, holdExpiry, isHoldExpired, ownSpotsLeft, seatsLeft } from '@/lib/booking/rules';
import { convert, formatMoney, splitRemaining } from '@/lib/format';

const rules = { maxActive: 3, breakAfter: 3, breakMonths: 3 };
const j = (slug: string, start: string, end: string) => ({ slug, start, end });
const catalogue = [
  j('a', '2026-01-05', '2026-01-12'),
  j('b', '2026-02-05', '2026-02-12'),
  j('c', '2026-03-05', '2026-03-12'),
  j('d', '2026-09-05', '2026-09-12'),
  j('f1', '2026-12-05', '2026-12-12'),
  j('f2', '2027-01-05', '2027-01-12'),
  j('f3', '2027-02-05', '2027-02-12'),
  j('f4', '2027-03-05', '2027-03-12'),
];
const done = (journey: string) => ({ journey, status: 'completed' as const });
const held = (journey: string) => ({ journey, status: 'held' as const });

describe('booking limit', () => {
  it('allows a first booking', () => {
    expect(evaluateBookingLimit([], catalogue, new Date('2026-06-01'), rules).state).toBe('ok');
  });
  it('blocks a fourth active booking', () => {
    const r = evaluateBookingLimit([held('f1'), held('f2'), held('f3')], catalogue, new Date('2026-06-01'), rules);
    expect(r.state).toBe('at_limit');
    expect(r.active).toBe(3);
  });
  it('starts a break after three journeys in a row and says when it ends', () => {
    const r = evaluateBookingLimit([done('a'), done('b'), done('c')], catalogue, new Date('2026-04-01'), rules);
    expect(r.state).toBe('cool_off');
    expect(r.canBookAfter?.slice(0, 10)).toBe('2026-06-12');
  });
  it('allows booking again once the break is over', () => {
    expect(evaluateBookingLimit([done('a'), done('b'), done('c')], catalogue, new Date('2026-06-13'), rules).state).toBe('ok');
  });
  it('does not count cancelled bookings', () => {
    const r = evaluateBookingLimit([{ journey: 'f1', status: 'cancelled' }, { journey: 'f2', status: 'expired' }], catalogue, new Date('2026-06-01'), rules);
    expect(r.active).toBe(0);
  });
  it('a long gap restarts the run', () => {
    const r = evaluateBookingLimit([done('a'), done('b'), done('d')], catalogue, new Date('2026-09-20'), rules);
    expect(r.state).toBe('ok');
    expect(r.completedInRow).toBe(1);
  });
  it('adds months without drifting', () => {
    expect(addMonths(new Date('2026-01-12T00:00:00Z'), 3).toISOString().slice(0, 10)).toBe('2026-04-12');
  });
});

describe('holds and capacity', () => {
  it('expires after the configured hours', () => {
    const now = new Date('2026-11-14T10:00:00Z');
    const until = holdExpiry(now, 48);
    expect(until.toISOString()).toBe('2026-11-16T10:00:00.000Z');
    expect(isHoldExpired({ status: 'held', holdExpiresAt: until.toISOString() }, new Date('2026-11-16T09:59:59Z'))).toBe(false);
    expect(isHoldExpired({ status: 'held', holdExpiresAt: until.toISOString() }, new Date('2026-11-16T10:00:01Z'))).toBe(true);
    expect(isHoldExpired({ status: 'confirmed', holdExpiresAt: until.toISOString() }, new Date('2030-01-01'))).toBe(false);
  });
  it('counts seats and own-vehicle spots separately', () => {
    const bookings = [{ status: 'held' as const, kind: 'seat' as const, party: 2 }, { status: 'confirmed' as const, kind: 'own_vehicle' as const, party: 1 }, { status: 'cancelled' as const, kind: 'seat' as const, party: 4 }];
    expect(seatsLeft({ seats: 12, taken: 3 }, bookings)).toBe(7);
    expect(ownSpotsLeft({ ownCap: 10, ownTaken: 2 }, bookings)).toBe(7);
  });
  it('never goes below zero', () => {
    expect(seatsLeft({ seats: 12, taken: 12 }, [{ status: 'held', kind: 'seat', party: 3 }])).toBe(0);
  });
});

describe('money', () => {
  it('uses integer minor units and keeps total = deposit + balance', () => {
    const p = priceBooking({ price: 89000, ownPrice: 34000 }, 'seat', 3, 30);
    expect(p.total).toBe(267000);
    expect(p.deposit + p.balance).toBe(p.total);
    expect(Number.isInteger(p.deposit)).toBe(true);
  });
  it('converts for display only', () => {
    expect(convert(10000, 'EUR')).toBe(10000);
    expect(formatMoney(89000, 'EUR', 'en')).toContain('890');
  });
  it('builds readable references', () => {
    expect(bookingRef('tangier-merzouga', 7, new Date('2026-11-12T00:00:00Z'))).toBe('TH-TM-1112-07');
  });
  it('splits a countdown', () => {
    expect(splitRemaining(3 * 3600000 + 5 * 60000 + 9000)).toEqual({ h: 3, m: 5, s: 9 });
    expect(splitRemaining(-5)).toEqual({ h: 0, m: 0, s: 0 });
  });
});
