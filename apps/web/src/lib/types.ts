export type { Locale, Currency } from '@/data/brand.config';

export type PhotoId = string;
export type Kind = 'seat' | 'own_vehicle';
export type BookingStatus = 'held' | 'confirmed' | 'completed' | 'cancelled' | 'no_show' | 'expired';
export type JourneyStatus = 'open' | 'full' | 'draft' | 'done';
export type OrderStatus = 'waiting' | 'paid';
export type LicenceKind = 'personal' | 'commercial';

export type Stop = {
  day: string; // '01'
  key: string; // key into the journeys messages, e.g. 'tangierChefchaouen'
  km: number;
  photo: PhotoId;
  rest?: boolean;
};

export type Journey = {
  slug: string;
  start: string; // ISO date
  end: string;
  days: number;
  km: number;
  seats: number;
  taken: number; // seats already booked before any demo booking
  ownCap: number;
  ownTaken: number;
  price: number; // minor units, per seat
  ownPrice: number;
  status: JourneyStatus;
  cover: PhotoId;
  stops: Stop[];
  towns: string[]; // keys into the places messages
  plates: PhotoId[]; // photos from this road
};

export type Traveller = {
  firstName: string;
  lastName: string;
  email: string;
  whatsapp: string;
  nationality: string;
  emergencyName: string;
  emergencyPhone: string;
  dietary: string;
  notes: string;
};

export type HistoryEntry = { at: string; text: string };

export type Booking = {
  ref: string;
  userId: string;
  journey: string; // slug
  kind: Kind;
  party: number;
  seat?: number;
  status: BookingStatus;
  total: number; // minor units
  deposit: number;
  createdAt: string;
  holdExpiresAt?: string;
  depositPaidAt?: string;
  traveller: Traveller;
  adminNote?: string;
  history: HistoryEntry[];
};

export type OrderItem = { photo: PhotoId; licence: LicenceKind; price: number };

export type Order = {
  ref: string;
  email: string;
  name: string;
  items: OrderItem[];
  status: OrderStatus;
  createdAt: string;
  linkExpiresAt?: string;
  downloadsUsed: number;
};

export type User = {
  id: string;
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  password: string; // demo only: the backend will store a hash
  country: string;
  whatsapp: string;
  createdAt: string;
  newsletter: boolean;
  lastSeen: string;
};

export type Message = {
  id: string;
  name: string;
  email: string;
  topic: string;
  body: string;
  at: string;
  read: boolean;
  replied: boolean;
};

export type Activity = { id: string; at: string; who: string; role: string; action: string; object: string; detail: string };
