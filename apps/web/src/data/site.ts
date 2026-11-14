// Structural site data (words live in src/i18n).
export const shopPhotos: string[] = [
  'kasbah-road',
  'ait-benhaddou',
  'blue-staircase',
  'dune-pink-dawn',
  'dunes-last-light',
  'spice-stall',
  'blue-alley',
  'brick-arches',
  'blue-steps',
  'old-town-lane',
  'pouring-tea',
  'snow-village',
];

/** Place and time shown under each shop photograph. */
export const shopMeta: Record<string, { place: string; time: string; chapter: 'blue' | 'medina' | 'atlas' | 'desert' | 'coast' | 'bus' }> = {
  'kasbah-road': { place: 'Skoura', time: '5:48 p.m.', chapter: 'atlas' },
  'ait-benhaddou': { place: 'Ait Benhaddou', time: '4:10 p.m.', chapter: 'atlas' },
  'blue-staircase': { place: 'Chefchaouen', time: '8:05 a.m.', chapter: 'blue' },
  'dune-pink-dawn': { place: 'Erg Chebbi', time: '6:12 a.m.', chapter: 'desert' },
  'dunes-last-light': { place: 'Erg Chebbi', time: '6:12 p.m.', chapter: 'desert' },
  'spice-stall': { place: 'Fès', time: '11:20 a.m.', chapter: 'medina' },
  'blue-alley': { place: 'Chefchaouen', time: '7:40 a.m.', chapter: 'blue' },
  'brick-arches': { place: 'Fès', time: '3:30 p.m.', chapter: 'medina' },
  'blue-steps': { place: 'Chefchaouen', time: '9:15 a.m.', chapter: 'blue' },
  'old-town-lane': { place: 'Essaouira', time: '5:20 p.m.', chapter: 'coast' },
  'pouring-tea': { place: 'Midelt', time: '4:45 p.m.', chapter: 'atlas' },
  'snow-village': { place: 'Azrou', time: '10:05 a.m.', chapter: 'atlas' },
};

/** The monthly route shown on the home page: proper names, so they are not translated. */
export const routeStops: { name: string; km: number; photo: string }[] = [
  { name: 'Tangier', km: 0, photo: 'blue-town' },
  { name: 'Chefchaouen', km: 120, photo: 'blue-steps' },
  { name: 'Fès', km: 330, photo: 'spice-stall' },
  { name: 'Midelt', km: 640, photo: 'snow-village' },
  { name: 'Merzouga', km: 1010, photo: 'dunes-erg-chebbi' },
  { name: 'Ait Benhaddou', km: 1520, photo: 'ait-benhaddou' },
  { name: 'Marrakech', km: 2040, photo: 'marrakech-atlas' },
];

/** Scrolling coordinate strip under the hero. */
export const ticker = ['Tangier 35.77°N 5.80°W', 'Chefchaouen 35.17°N 5.27°W', 'Fès 34.03°N 4.99°W', 'Midelt 32.68°N 4.74°W', 'Merzouga 31.10°N 4.01°W', 'Ait Benhaddou 31.05°N 7.13°W', 'Essaouira 31.51°N 9.77°W'];

export type PostMeta = { slug: string; date: string; category: 'build' | 'story' | 'bus' | 'photography'; cover: string; minutes: number };

export const posts: PostMeta[] = [
  { slug: 'laying-the-floor', date: '2026-11-12', category: 'build', cover: 'bus-aisle', minutes: 6 },
  { slug: 'a-morning-in-chefchaouen', date: '2026-10-20', category: 'story', cover: 'blue-courtyard', minutes: 4 },
  { slug: 'twelve-seats-not-thirteen', date: '2026-09-02', category: 'bus', cover: 'galley-stairs', minutes: 3 },
  { slug: 'waiting-for-the-light', date: '2026-08-14', category: 'photography', cover: 'dunes-last-light', minutes: 5 },
];

export const legalDocs = ['terms-of-travel', 'privacy', 'cookies', 'terms-of-sale', 'accessibility'] as const;
export type LegalDoc = (typeof legalDocs)[number];

/** Nationality list for the booking form (country names). */
export const countries: string[] = ['Morocco', 'United Kingdom', 'France', 'Spain', 'Germany', 'Netherlands', 'Belgium', 'Italy', 'Portugal', 'Switzerland', 'Ireland', 'United States', 'Canada', 'Australia', 'Other'];
