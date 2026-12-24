'use client';

import { useSyncExternalStore } from 'react';
import { brand } from '@/data/brand.config';
import { journeys } from '@/data/journeys';
import { bookingRef, priceBooking } from '@/lib/booking/pricing';
import { evaluateBookingLimit, holdExpiry, isHoldExpired, ownSpotsLeft, seatsLeft, type LimitResult } from '@/lib/booking/rules';
import type { Activity, Booking, Kind, LicenceKind, Message, Order, OrderItem, Traveller, User } from '@/lib/types';

// Demo data layer. Everything lives in this browser (localStorage) so the whole front end can be tried without a server.
// When the backend exists, replace the actions below with API calls and keep the same shapes (see docs/BACKEND.md).

const KEY = 'th-demo-v2';

export type CartItem = { photo: string; licence: LicenceKind };

export type DemoState = {
  users: User[];
  session: string | null;
  admin: boolean;
  bookings: Booking[];
  orders: Order[];
  cart: CartItem[];
  messages: Message[];
  activity: Activity[];
  consent: { at: string; what: string }[];
};

const iso = (d: Date) => d.toISOString();
const ago = (ms: number, now: number) => iso(new Date(now - ms));
const H = 3600 * 1000;

const emptyTraveller = (first: string, last: string, email: string): Traveller => ({
  firstName: first,
  lastName: last,
  email,
  whatsapp: '+212 000 000 000',
  nationality: 'Morocco',
  emergencyName: '[Full name]',
  emergencyPhone: '[Phone number]',
  dietary: '',
  notes: '',
});

export function seed(now: number = Date.parse('2026-11-14T18:00:00Z')): DemoState {
  const demo = brand.demoUser;
  const mk = (id: string, first: string, last: string, country: string, email: string, seen: number): User => ({
    id,
    name: `${first} ${last}`,
    firstName: first,
    lastName: last,
    email,
    password: id === 'u1' ? demo.password : 'TravelPass-2026',
    country,
    whatsapp: '+212 000 000 000',
    createdAt: ago(60 * 24 * H, now),
    newsletter: true,
    lastSeen: ago(seen, now),
  });
  const users = [
    mk('u1', 'Imane', 'Berrada', 'Morocco', demo.email, 2 * H),
    mk('u2', 'Ahmed', 'Lahlou', 'Morocco', 'ahmed@example.test', 5 * H),
    mk('u3', 'Sam', 'Whitfield', 'United Kingdom', 'sam@example.test', 26 * H),
    mk('u4', 'Marie', 'Lefèvre', 'France', 'marie@example.test', 48 * H),
    mk('u5', 'Jonas', 'Keller', 'Germany', 'jonas@example.test', 72 * H),
    mk('u6', 'Lea', 'Dubois', 'France', 'lea@example.test', 4 * H),
    mk('u7', 'Omar', 'Tazi', 'Morocco', 'omar@example.test', 168 * H),
    mk('u8', 'Chloe', 'Park', 'United States', 'chloe@example.test', 336 * H),
    mk('u9', 'Nina', 'Rossi', 'Italy', 'nina@example.test', 504 * H),
  ];
  const u = (id: string) => users.find((x) => x.id === id)!;
  const mkBooking = (ref: string, uid: string, journey: string, kind: Kind, party: number, status: Booking['status'], seat: number | undefined, created: number, holdLeft?: number): Booking => {
    const j = journeys.find((x) => x.slug === journey)!;
    const price = priceBooking(j, kind, party);
    const user = u(uid);
    return {
      ref,
      userId: uid,
      journey,
      kind,
      party,
      seat,
      status,
      total: price.total,
      deposit: price.deposit,
      createdAt: ago(created, now),
      holdExpiresAt: status === 'held' && holdLeft !== undefined ? iso(new Date(now + holdLeft)) : undefined,
      depositPaidAt: status === 'confirmed' || status === 'completed' ? ago(created - H, now) : undefined,
      traveller: emptyTraveller(user.firstName, user.lastName, user.email),
      history: [{ at: ago(created, now), text: 'Booking created' }],
    };
  };
  const bookings: Booking[] = [
    mkBooking('TH-TM-1112-07', 'u1', 'tangier-merzouga', 'seat', 1, 'held', 4, 2 * H, 47 * H + 58 * 60 * 1000),
    mkBooking('TH-TM-1112-06', 'u2', 'tangier-merzouga', 'seat', 2, 'held', 5, 43 * H, 5 * H + 2 * 60 * 1000),
    mkBooking('TH-TM-1110-05', 'u3', 'tangier-merzouga', 'seat', 1, 'confirmed', 7, 96 * H),
    mkBooking('TH-TM-1108-04', 'u4', 'tangier-merzouga', 'own_vehicle', 2, 'confirmed', undefined, 144 * H),
    mkBooking('TH-BC-1110-03', 'u1', 'blue-city-rif', 'seat', 1, 'confirmed', 9, 96 * H),
    mkBooking('TH-BC-1108-02', 'u5', 'blue-city-rif', 'seat', 1, 'confirmed', 8, 120 * H),
    mkBooking('TH-HA-1107-01', 'u6', 'high-atlas-kasbahs', 'seat', 2, 'held', 3, 30 * H, 36 * H),
    mkBooking('TH-AA-0905-01', 'u1', 'anti-atlas-loop', 'seat', 1, 'completed', 2, 2400 * H),
    mkBooking('TH-RA-1003-09', 'u7', 'rif-autumn', 'seat', 1, 'completed', 3, 1800 * H),
    mkBooking('TH-RA-1003-08', 'u8', 'rif-autumn', 'own_vehicle', 1, 'cancelled', undefined, 1900 * H),
  ];
  const orders: Order[] = [
    { ref: 'TH-P-0045', email: users[0].email, name: users[0].name, items: [{ photo: 'blue-alley', licence: 'personal', price: brand.licences.personal }], status: 'waiting', createdAt: ago(3 * H, now), downloadsUsed: 0 },
    { ref: 'TH-P-0044', email: users[2].email, name: users[2].name, items: [{ photo: 'kasbah-road', licence: 'personal', price: brand.licences.personal }, { photo: 'blue-staircase', licence: 'personal', price: brand.licences.personal }], status: 'paid', createdAt: ago(30 * H, now), linkExpiresAt: iso(new Date(now + 12 * 24 * H)), downloadsUsed: 0 },
    { ref: 'TH-P-0042', email: users[0].email, name: users[0].name, items: [{ photo: 'dunes-last-light', licence: 'personal', price: brand.licences.personal }, { photo: 'dune-pink-dawn', licence: 'personal', price: brand.licences.personal }], status: 'paid', createdAt: ago(48 * H, now), linkExpiresAt: iso(new Date(now + 12 * 24 * H)), downloadsUsed: 2 },
  ];
  const messages: Message[] = [
    { id: 'm1', name: 'Lea Dubois', email: users[5].email, topic: 'A question about a journey', body: 'Hello Theo, I would like to know if the January route is suitable for a first-time solo traveller. I am 29, I speak French and English, and I would love to join a small group.', at: ago(2 * H, now), read: false, replied: false },
    { id: 'm2', name: 'Sam Whitfield', email: users[2].email, topic: 'Payment', body: 'Thanks, the transfer is sent.', at: ago(5 * H, now), read: false, replied: false },
    { id: 'm3', name: 'Imane Berrada', email: users[0].email, topic: 'A question about a journey', body: 'Can I change to seat 9?', at: ago(26 * H, now), read: true, replied: false },
    { id: 'm4', name: 'Studio Lune', email: 'studio@example.test', topic: 'A question about a photograph', body: 'Does the commercial licence cover a printed catalogue?', at: ago(50 * H, now), read: true, replied: false },
  ];
  const activity: Activity[] = [
    { id: 'a1', at: ago(2 * H, now), who: 'Imane B.', role: 'Customer', action: 'Created hold', object: 'TH-TM-1112-07', detail: 'Seat 4, 48 h' },
    { id: 'a2', at: ago(6 * H, now), who: 'Theo', role: 'Owner', action: 'Confirmed booking', object: 'TH-TM-1110-05', detail: 'Deposit received' },
    { id: 'a3', at: ago(9 * H, now), who: 'System', role: 'Job', action: 'Expired hold', object: 'TH-TM-1109-12', detail: 'Seat released' },
    { id: 'a4', at: ago(21 * H, now), who: 'Theo', role: 'Owner', action: 'Edited journey', object: 'Tangier to Merzouga', detail: 'Price 850 → 890' },
    { id: 'a5', at: ago(22 * H, now), who: 'Theo', role: 'Owner', action: 'Uploaded photo', object: 'Plate 41', detail: 'Watermark applied' },
    { id: 'a6', at: ago(25 * H, now), who: 'Sam W.', role: 'Customer', action: 'Downloaded file', object: 'TH-P-0044', detail: 'Download 1 of 5' },
    { id: 'a7', at: ago(48 * H, now), who: 'Theo', role: 'Owner', action: 'Overrode limit', object: 'Omar T.', detail: 'Note: returning guest' },
    { id: 'a8', at: ago(54 * H, now), who: 'Imane B.', role: 'Customer', action: 'Accepted terms', object: 'Terms of travel v1.2', detail: '—' },
    { id: 'a9', at: ago(58 * H, now), who: '[Staff]', role: 'Staff', action: 'Marked order paid', object: 'TH-P-0042', detail: '€28' },
    { id: 'a10', at: ago(75 * H, now), who: 'System', role: 'Job', action: 'Regenerated previews', object: '48 photos', detail: 'Watermark v3' },
  ];
  return { users, session: null, admin: false, bookings, orders, cart: [], messages, activity, consent: [] };
}

const SERVER_STATE = seed();
let state: DemoState = SERVER_STATE;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === 'undefined') return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      state = JSON.parse(raw) as DemoState;
      return;
    }
  } catch {
    /* private mode or blocked storage: keep the seed in memory */
  }
  state = seed(Date.now());
  persist();
}

function persist() {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage unavailable */
  }
}

function emit() {
  persist();
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  load();
  listeners.add(listener);
  // The first subscription may have replaced the seed with the saved state.
  queueMicrotask(listener);
  return () => listeners.delete(listener);
}

const getSnapshot = () => state;
const getServerSnapshot = () => SERVER_STATE;

export function useDemo(): DemoState {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

function update(fn: (s: DemoState) => DemoState) {
  load();
  state = fn(state);
  emit();
}

const logEntry = (who: string, role: string, action: string, object: string, detail: string): Activity => ({
  id: `a${Date.now()}${Math.random().toString(16).slice(2, 6)}`,
  at: iso(new Date()),
  who,
  role,
  action,
  object,
  detail,
});

// ------------------------------------------------------------------ selectors
export const currentUser = (s: DemoState) => s.users.find((u) => u.id === s.session) ?? null;
export const myBookings = (s: DemoState) => s.bookings.filter((b) => b.userId === s.session);
export const getBooking = (s: DemoState, ref: string) => s.bookings.find((b) => b.ref === ref);

export function limitFor(s: DemoState, userId: string | null, now: Date = new Date()): LimitResult {
  const mine = s.bookings.filter((b) => b.userId === userId).map((b) => (isHoldExpired(b, now) ? { ...b, status: 'expired' as const } : b));
  return evaluateBookingLimit(mine, journeys, now);
}

export function seatsFor(s: DemoState, slug: string) {
  const j = journeys.find((x) => x.slug === slug)!;
  const mine = s.bookings.filter((b) => b.journey === slug && !isHoldExpired(b, new Date()));
  return { seats: seatsLeft(j, mine), own: ownSpotsLeft(j, mine) };
}

/** Seat numbers that are taken on the bus: the first `taken` seats plus seats chosen by demo bookings. */
export function takenSeats(s: DemoState, slug: string): number[] {
  const j = journeys.find((x) => x.slug === slug)!;
  const base = Array.from({ length: j.taken }, (_, i) => i + 1);
  const mine = s.bookings.filter((b) => b.journey === slug && b.kind === 'seat' && b.seat && (b.status === 'held' || b.status === 'confirmed') && !isHoldExpired(b, new Date()));
  mine.forEach((b) => {
    for (let k = 0; k < b.party; k += 1) {
      const seat = (b.seat ?? 0) + k;
      if (!base.includes(seat)) base.push(seat);
    }
  });
  return base;
}

// ------------------------------------------------------------------ actions
export type ActionResult<T = void> = { ok: true; value: T } | { ok: false; error: string };

export function signUp(input: { firstName: string; lastName: string; email: string; password: string; newsletter: boolean }): ActionResult<User> {
  load();
  if (state.users.some((u) => u.email.toLowerCase() === input.email.toLowerCase())) return { ok: false, error: 'exists' };
  const user: User = {
    id: `u${Date.now()}`,
    name: `${input.firstName} ${input.lastName}`.trim(),
    firstName: input.firstName,
    lastName: input.lastName,
    email: input.email,
    password: input.password,
    country: '',
    whatsapp: '',
    createdAt: iso(new Date()),
    newsletter: input.newsletter,
    lastSeen: iso(new Date()),
  };
  update((s) => ({
    ...s,
    users: [...s.users, user],
    session: user.id,
    consent: [...s.consent, { at: iso(new Date()), what: 'Terms of travel v1.2' }, { at: iso(new Date()), what: 'Privacy policy v1.0' }],
  }));
  return { ok: true, value: user };
}

export function signIn(email: string, password: string): ActionResult<User> {
  load();
  const user = state.users.find((u) => u.email.toLowerCase() === email.toLowerCase() && u.password === password);
  if (!user) return { ok: false, error: 'invalid' };
  update((s) => ({ ...s, session: user.id }));
  return { ok: true, value: user };
}

export const signOut = () => update((s) => ({ ...s, session: null }));

export function updateProfile(patch: Partial<Pick<User, 'firstName' | 'lastName' | 'email' | 'whatsapp' | 'newsletter'>>) {
  update((s) => ({
    ...s,
    users: s.users.map((u) => (u.id === s.session ? { ...u, ...patch, name: `${patch.firstName ?? u.firstName} ${patch.lastName ?? u.lastName}` } : u)),
  }));
}

export function deleteAccount() {
  update((s) => ({
    ...s,
    users: s.users.filter((u) => u.id !== s.session),
    bookings: s.bookings.filter((b) => b.userId !== s.session),
    session: null,
  }));
}

export function createHold(input: { slug: string; kind: Kind; party: number; seat?: number; traveller: Traveller }): ActionResult<Booking> {
  load();
  const user = currentUser(state);
  if (!user) return { ok: false, error: 'signin' };
  const journey = journeys.find((j) => j.slug === input.slug);
  if (!journey || journey.status !== 'open') return { ok: false, error: 'closed' };
  const limit = limitFor(state, user.id);
  if (limit.state === 'cool_off') return { ok: false, error: 'cool_off' };
  if (limit.state === 'at_limit') return { ok: false, error: 'at_limit' };
  const left = seatsFor(state, input.slug);
  if (input.kind === 'seat' ? left.seats < input.party : left.own < input.party) return { ok: false, error: 'no_seats' };
  if (!brand.acceptOrders) return { ok: false, error: 'just_taken' };
  const now = new Date();
  const price = priceBooking(journey, input.kind, input.party);
  const booking: Booking = {
    ref: bookingRef(journey.slug, state.bookings.length + 1, now),
    userId: user.id,
    journey: journey.slug,
    kind: input.kind,
    party: input.party,
    seat: input.kind === 'seat' ? input.seat : undefined,
    status: 'held',
    total: price.total,
    deposit: price.deposit,
    createdAt: iso(now),
    holdExpiresAt: iso(holdExpiry(now)),
    traveller: input.traveller,
    history: [
      { at: iso(now), text: 'Terms of travel accepted' },
      { at: iso(now), text: `Hold created for ${brand.booking.holdHours} hours` },
    ],
  };
  update((s) => ({
    ...s,
    bookings: [booking, ...s.bookings],
    activity: [logEntry(user.name, 'Customer', 'Created hold', booking.ref, `${input.kind === 'seat' ? 'Seat ' + (input.seat ?? '-') : 'Own vehicle'}, ${brand.booking.holdHours} h`), ...s.activity],
  }));
  return { ok: true, value: booking };
}

const patchBooking = (ref: string, patch: Partial<Booking>, note: string, who = 'Theo', role = 'Owner') =>
  update((s) => ({
    ...s,
    bookings: s.bookings.map((b) => (b.ref === ref ? { ...b, ...patch, history: [{ at: iso(new Date()), text: note }, ...b.history] } : b)),
    activity: [logEntry(who, role, note, ref, ''), ...s.activity],
  }));

export const cancelBooking = (ref: string, byAdmin = false) => patchBooking(ref, { status: 'cancelled', holdExpiresAt: undefined }, 'Booking cancelled', byAdmin ? 'Theo' : 'Customer', byAdmin ? 'Owner' : 'Customer');
export const confirmDeposit = (ref: string) => patchBooking(ref, { status: 'confirmed', holdExpiresAt: undefined, depositPaidAt: iso(new Date()) }, 'Deposit marked as paid');
export const extendHold = (ref: string, hours = 24) =>
  update((s) => ({
    ...s,
    bookings: s.bookings.map((b) => (b.ref === ref && b.holdExpiresAt ? { ...b, holdExpiresAt: iso(new Date(new Date(b.holdExpiresAt).getTime() + hours * H)), history: [{ at: iso(new Date()), text: `Hold extended by ${hours} h` }, ...b.history] } : b)),
  }));
export const setAdminNote = (ref: string, note: string) => update((s) => ({ ...s, bookings: s.bookings.map((b) => (b.ref === ref ? { ...b, adminNote: note } : b)) }));

export function addToCart(item: CartItem) {
  update((s) => (s.cart.some((c) => c.photo === item.photo) ? { ...s, cart: s.cart.map((c) => (c.photo === item.photo ? item : c)) } : { ...s, cart: [...s.cart, item] }));
}
export const removeFromCart = (photo: string) => update((s) => ({ ...s, cart: s.cart.filter((c) => c.photo !== photo) }));
export const clearCart = () => update((s) => ({ ...s, cart: [] }));

export function placeOrder(name: string, email: string): Order | null {
  load();
  if (state.cart.length === 0) return null;
  const items: OrderItem[] = state.cart.map((c) => ({ photo: c.photo, licence: c.licence, price: c.licence === 'personal' ? brand.licences.personal : brand.licences.commercial }));
  const order: Order = { ref: `TH-P-${String(46 + state.orders.length).padStart(4, '0')}`, email, name, items, status: 'waiting', createdAt: iso(new Date()), downloadsUsed: 0 };
  update((s) => ({ ...s, orders: [order, ...s.orders], cart: [], activity: [logEntry(name, 'Customer', 'Placed order', order.ref, `${items.length} files`), ...s.activity] }));
  return order;
}

export const markOrderPaid = (ref: string) =>
  update((s) => ({
    ...s,
    orders: s.orders.map((o) => (o.ref === ref ? { ...o, status: 'paid', linkExpiresAt: iso(new Date(Date.now() + brand.downloadDays * 24 * H)) } : o)),
    activity: [logEntry('Theo', 'Owner', 'Marked order paid', ref, ''), ...s.activity],
  }));

export function sendMessage(m: Pick<Message, 'name' | 'email' | 'topic' | 'body'>) {
  update((s) => ({ ...s, messages: [{ id: `m${Date.now()}`, ...m, at: iso(new Date()), read: false, replied: false }, ...s.messages] }));
}
export const markMessage = (id: string, patch: Partial<Message>) => update((s) => ({ ...s, messages: s.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)) }));

export const adminSignIn = () => update((s) => ({ ...s, admin: true }));
export const adminSignOut = () => update((s) => ({ ...s, admin: false }));
export function resetDemo() {
  state = seed(Date.now());
  emit();
}
