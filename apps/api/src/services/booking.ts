import type { Booking, Journey, Prisma } from '../../prisma/client/index.js';
import { prisma, type Tx } from '../db.js';
import { bookingRef, priceBooking } from '@/lib/booking/pricing';
import { evaluateBookingLimit, holdExpiry, type LimitResult } from '@/lib/booking/rules';
import { getSettings } from '../lib/settings.js';
import { HttpError, conflict, forbidden, notFound } from '../lib/util.js';
import { sendMail, siteLink } from '../lib/mailer.js';

export type Kind = 'seat' | 'own_vehicle';
export type HistoryEntry = { at: string; text: string };
const ACTIVE = ['held', 'confirmed'];

export type TravellerInput = {
  firstName: string; lastName: string; email: string; whatsapp: string; nationality: string;
  emergencyName: string; emergencyPhone: string; dietary: string; notes: string;
};

const nowIso = () => new Date().toISOString();
export const pushHistory = (old: unknown, text: string): HistoryEntry[] => [{ at: nowIso(), text }, ...((old as HistoryEntry[] | null) ?? [])];
const seatList = (csv: string) => (csv ? csv.split(',').map(Number) : []);

/* ------------------------------------------------------------------ availability */
type Db = Tx | typeof prisma;

export async function availability(db: Db, journey: Journey) {
  const active = await db.booking.findMany({ where: { journeyId: journey.id, status: { in: ACTIVE }, OR: [{ status: 'confirmed' }, { holdExpiresAt: { gt: new Date() } }] }, select: { kind: true, party: true, seatNumbers: true } });
  const taken = new Set<number>(Array.from({ length: journey.offlineSeats }, (_, i) => i + 1));
  let ownUsed = journey.offlineOwn;
  let seatUsed = journey.offlineSeats;
  for (const b of active) {
    if (b.kind === 'seat') {
      seatUsed += b.party;
      for (const n of seatList(b.seatNumbers)) taken.add(n);
    } else ownUsed += b.party;
  }
  return {
    seatsLeft: Math.max(0, journey.seats - seatUsed),
    ownLeft: Math.max(0, journey.ownCap - ownUsed),
    takenSeats: [...taken].sort((a, b) => a - b),
  };
}

/** Free seat numbers for `party` people: the requested block, or the first free contiguous block, or the first free seats. */
function pickSeats(journey: Pick<Journey, 'seats'>, taken: Set<number>, party: number, wanted?: number): number[] {
  if (wanted !== undefined) {
    const block = Array.from({ length: party }, (_, i) => wanted + i);
    if (block.some((n) => n < 1 || n > journey.seats)) throw conflict('That seat is not on the bus', 'seat_taken');
    if (block.some((n) => taken.has(n))) throw conflict('One of those seats was just taken. Pick another.', 'seat_taken');
    return block;
  }
  for (let start = 1; start + party - 1 <= journey.seats; start += 1) {
    const block = Array.from({ length: party }, (_, i) => start + i);
    if (block.every((n) => !taken.has(n))) return block;
  }
  const free = Array.from({ length: journey.seats }, (_, i) => i + 1).filter((n) => !taken.has(n));
  if (free.length < party) throw conflict('Not enough seats left', 'no_seats');
  return free.slice(0, party);
}

/* ------------------------------------------------------------------ holds that ran out */
export async function expireStaleHolds(db: Db = prisma, journeyId?: string): Promise<number> {
  const stale = await db.booking.findMany({ where: { status: 'held', holdExpiresAt: { lte: new Date() }, ...(journeyId ? { journeyId } : {}) }, select: { id: true, history: true } });
  for (const b of stale) {
    await db.booking.update({ where: { id: b.id }, data: { status: 'expired', endedAt: new Date(), history: pushHistory(b.history, 'Hold expired, seat released') as unknown as Prisma.InputJsonValue } });
  }
  return stale.length;
}

/** Confirmed bookings on journeys that have ended become "completed": this is what the booking-limit rule counts. */
export async function completeFinished(): Promise<number> {
  const rows = await prisma.booking.findMany({ where: { status: 'confirmed', journey: { end: { lt: new Date() } } }, select: { id: true, history: true } });
  for (const b of rows) await prisma.booking.update({ where: { id: b.id }, data: { status: 'completed', history: pushHistory(b.history, 'Journey finished') as unknown as Prisma.InputJsonValue } });
  return rows.length;
}

/* ------------------------------------------------------------------ limit */
export async function limitFor(db: Db, userId: string, now = new Date()): Promise<LimitResult> {
  const s = await getSettings();
  const mine = await db.booking.findMany({ where: { userId }, include: { journey: { select: { slug: true, start: true, end: true } } } });
  const rows = mine.map((b) => ({ status: b.status === 'held' && b.holdExpiresAt && b.holdExpiresAt <= now ? 'expired' : b.status, journey: b.journey.slug }));
  const journeys = mine.map((b) => ({ slug: b.journey.slug, start: b.journey.start.toISOString(), end: b.journey.end.toISOString() }));
  return evaluateBookingLimit(rows as never, journeys, now, { maxActive: s.booking.maxActive, breakAfter: s.booking.breakAfter, breakMonths: s.booking.breakMonths });
}

/* ------------------------------------------------------------------ the booking transaction */
const retriable = (e: unknown) => {
  const c = (e as { code?: string; message?: string });
  return c.code === 'P2034' || c.code === 'P2002' || /SQLITE_BUSY|database is locked|deadlock|could not serialize/i.test(c.message ?? '');
};

export async function createHold(userId: string, input: { slug: string; kind: Kind; party: number; seat?: number; traveller: TravellerInput; idemKey?: string }) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await prisma.$transaction((tx) => holdInTx(tx, userId, input), { timeout: 15_000, maxWait: 15_000 });
    } catch (e) {
      if (attempt < 4 && retriable(e) && !(e instanceof HttpError)) { await new Promise((r) => setTimeout(r, 40 * (attempt + 1))); continue; }
      throw e;
    }
  }
}

async function holdInTx(tx: Tx, userId: string, input: { slug: string; kind: Kind; party: number; seat?: number; traveller: TravellerInput; idemKey?: string }) {
  const settings = await getSettings();
  if (input.idemKey) {
    const again = await tx.booking.findUnique({ where: { userId_idemKey: { userId, idemKey: input.idemKey } }, include: { journey: true } });
    if (again) return { booking: again, replay: true };
  }
  const found = await tx.journey.findUnique({ where: { slug: input.slug }, select: { id: true } });
  if (!found) throw notFound('Journey not found');
  // The row lock: the first write in the transaction takes the lock on this journey, so two people racing for the last seat are served one after the other.
  const journey = await tx.journey.update({ where: { id: found.id }, data: { lockVersion: { increment: 1 } } });
  const now = new Date();
  if (journey.status !== 'open' || journey.start <= now) throw conflict('This journey is not open for booking', 'closed');
  if (input.party < 1 || input.party > settings.booking.maxParty) throw new HttpError(400, `You can book 1 to ${settings.booking.maxParty} people at once`, 'party');

  const user = await tx.user.findUnique({ where: { id: userId } });
  if (!user || !user.active) throw new HttpError(401, 'Please sign in', 'unauthenticated');
  if (!user.emailVerified) throw forbidden('Please confirm your email address first');

  await expireStaleHolds(tx, journey.id);

  const dup = await tx.booking.findFirst({ where: { userId, journeyId: journey.id, status: { in: ACTIVE } } });
  if (dup) throw conflict('You already have a booking on this journey', 'already_booked', { ref: dup.ref });

  if (!user.limitOverride) {
    const limit = await limitFor(tx, userId, now);
    if (limit.state === 'cool_off') throw conflict('You have reached the booking limit for now', 'cool_off', { canBookAfter: limit.canBookAfter });
    if (limit.state === 'at_limit') throw conflict('You already have the maximum number of active bookings', 'at_limit', { max: limit.max });
  }

  const av = await availability(tx, journey);
  let seatNumbers: number[] = [];
  if (input.kind === 'seat') {
    if (av.seatsLeft < input.party) throw conflict('Not enough seats left', 'no_seats', { left: av.seatsLeft });
    seatNumbers = pickSeats(journey, new Set(av.takenSeats), input.party, input.seat);
  } else if (av.ownLeft < input.party) throw conflict('Not enough convoy spots left', 'no_seats', { left: av.ownLeft });

  const price = priceBooking(journey, input.kind, input.party, settings.booking.depositPercent);
  const seq = await tx.counter.upsert({ where: { key: 'booking' }, create: { key: 'booking', value: 1 }, update: { value: { increment: 1 } } });
  const booking = await tx.booking.create({
    data: {
      ref: bookingRef(journey.slug, seq.value, now),
      userId, journeyId: journey.id, kind: input.kind, party: input.party,
      seatNumbers: seatNumbers.join(','), status: 'held',
      total: price.total, deposit: price.deposit,
      holdExpiresAt: holdExpiry(now, settings.booking.holdHours),
      traveller: input.traveller as unknown as Prisma.InputJsonValue,
      termsVersion: settings.booking.termsVersion,
      idemKey: input.idemKey,
      history: [
        { at: now.toISOString(), text: `Terms accepted (${settings.booking.termsVersion})` },
        { at: now.toISOString(), text: `Hold created for ${settings.booking.holdHours} hours` },
      ] as unknown as Prisma.InputJsonValue,
    },
    include: { journey: true },
  });
  return { booking, replay: false };
}

/* ------------------------------------------------------------------ changes after creation */
async function getFull(ref: string) {
  const b = await prisma.booking.findUnique({ where: { ref }, include: { journey: true, user: true } });
  if (!b) throw notFound('Booking not found');
  return b;
}

/** `who` is the label written in the history, e.g. "Customer" or "Theo". */
export async function cancelBooking(ref: string, who: string, opts: { ownerId?: string } = {}) {
  const b = await getFull(ref);
  if (opts.ownerId && b.userId !== opts.ownerId) throw notFound('Booking not found');
  if (!ACTIVE.includes(b.status)) throw conflict('This booking can no longer be cancelled', 'not_cancellable');
  const s = await getSettings();
  const days = (b.journey.start.getTime() - Date.now()) / 86_400_000;
  const refundEligible = b.status === 'confirmed' && days >= s.booking.freeCancelDays;
  const updated = await prisma.booking.update({ where: { id: b.id }, data: { status: 'cancelled', holdExpiresAt: null, endedAt: new Date(), history: pushHistory(b.history, `Booking cancelled by ${who}`) as unknown as Prisma.InputJsonValue } });
  await sendMail({ to: b.user.email, kind: 'booking-cancelled', subject: `Booking ${b.ref} cancelled`, text: `Your booking ${b.ref} is cancelled and the seat is released.${b.status === 'confirmed' ? (refundEligible ? ` It was cancelled more than ${s.booking.freeCancelDays} days before departure, so your deposit is refundable. Theo will contact you.` : ` It was cancelled less than ${s.booking.freeCancelDays} days before departure, so the deposit follows the terms of travel.`) : ''}` });
  return { booking: updated, refundEligible };
}

export async function confirmDeposit(ref: string, by: string) {
  const b = await getFull(ref);
  if (b.status === 'confirmed') return b;
  if (b.status !== 'held') throw conflict('Only a held booking can be confirmed', 'bad_state');
  if (b.holdExpiresAt && b.holdExpiresAt <= new Date()) {
    await expireStaleHolds(prisma, b.journeyId);
    throw conflict('The hold has expired. Extend it first to bring the seat back.', 'expired');
  }
  const updated = await prisma.booking.update({ where: { id: b.id }, data: { status: 'confirmed', holdExpiresAt: null, depositPaidAt: new Date(), history: pushHistory(b.history, `Deposit marked as paid by ${by}`) as unknown as Prisma.InputJsonValue } });
  await sendMail({ to: b.user.email, kind: 'booking-confirmed', subject: `Booking ${b.ref} confirmed`, text: `Your deposit has been received and your place on the journey is confirmed (reference ${b.ref}). See you on the road. Manage your booking: ${siteLink('/en/account/bookings/')}` });
  return updated;
}

/** Adds time to a hold. A hold that already expired is brought back only if its seats are still free (checked under the journey lock). */
export async function extendHold(ref: string, hours: number, by: string) {
  const b0 = await getFull(ref);
  if (!['held', 'expired'].includes(b0.status)) throw conflict('Only a held booking can be extended', 'bad_state');
  return prisma.$transaction(async (tx) => {
    const journey = await tx.journey.update({ where: { id: b0.journeyId }, data: { lockVersion: { increment: 1 } } });
    const b = await tx.booking.findUniqueOrThrow({ where: { id: b0.id } });
    const base = b.status === 'held' && b.holdExpiresAt && b.holdExpiresAt > new Date() ? b.holdExpiresAt : new Date();
    if (b.status === 'expired') {
      const av = await availability(tx, journey);
      if (b.kind === 'seat') {
        const wanted = seatList(b.seatNumbers);
        if (av.seatsLeft < b.party || wanted.some((n) => av.takenSeats.includes(n))) throw conflict('Those seats were taken since the hold expired', 'no_seats');
      } else if (av.ownLeft < b.party) throw conflict('The convoy spots were taken since the hold expired', 'no_seats');
    }
    return tx.booking.update({ where: { id: b.id }, data: { status: 'held', endedAt: null, holdExpiresAt: new Date(base.getTime() + hours * 3_600_000), history: pushHistory(b.history, `Hold extended by ${hours} h by ${by}`) as unknown as Prisma.InputJsonValue } });
  }, { timeout: 15_000 });
}

export async function setBookingStatus(ref: string, status: 'completed' | 'no_show', by: string) {
  const b = await getFull(ref);
  if (b.status !== 'confirmed' && !(status === 'completed' && b.status === 'completed')) throw conflict('Only a confirmed booking can be marked this way', 'bad_state');
  return prisma.booking.update({ where: { id: b.id }, data: { status, history: pushHistory(b.history, status === 'completed' ? `Marked completed by ${by}` : `Marked no-show by ${by}`) as unknown as Prisma.InputJsonValue } });
}

/* ------------------------------------------------------------------ shapes sent to the site */
type BookingRow = Booking & { journey: Pick<Journey, 'slug'> };
export function bookingDto(b: BookingRow, admin = false) {
  const seats = seatList(b.seatNumbers);
  return {
    ref: b.ref, userId: b.userId, journey: b.journey.slug, kind: b.kind, party: b.party,
    seat: seats[0], seats, status: b.status, total: b.total, deposit: b.deposit, currency: b.currency,
    createdAt: b.createdAt.toISOString(), holdExpiresAt: b.holdExpiresAt?.toISOString(), depositPaidAt: b.depositPaidAt?.toISOString(),
    traveller: b.traveller, history: b.history, termsVersion: b.termsVersion,
    ...(admin ? { adminNote: b.adminNote ?? undefined } : {}),
  };
}

export function journeyDto(j: Journey, av?: { seatsLeft: number; ownLeft: number; takenSeats: number[] }) {
  return {
    slug: j.slug, title: j.title ?? undefined, start: j.start.toISOString().slice(0, 10), end: j.end.toISOString().slice(0, 10),
    days: j.days, km: j.km, seats: j.seats, ownCap: j.ownCap, price: j.price, ownPrice: j.ownPrice, status: j.status,
    cover: j.cover, towns: j.towns, stops: j.stops, plates: j.plates,
    ...(av ? { seatsLeft: av.seatsLeft, ownLeft: av.ownLeft, takenSeats: av.takenSeats } : {}),
  };
}
