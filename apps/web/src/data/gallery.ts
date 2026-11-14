// The gallery is laid out around the first 40 photographs: six chapters of justified rows.
// `grow` is each photo's share of the row (about its width / height). Photos after the 40 go in `archive`.
export type GalleryItem = { id: string; grow: number };
export type GalleryRow = { h: number; items: GalleryItem[] };
export type GalleryChapter = { key: string; no: string; km: string; filter: string; rows: GalleryRow[] };

const L = 1.5; // landscape
const P = 0.75; // portrait

export const chapters: GalleryChapter[] = [
  {
    key: 'blue',
    no: '01',
    km: 'Km 0',
    filter: 'blue',
    rows: [
      { h: 340, items: [{ id: 'chefchaouen-hill', grow: L }, { id: 'blue-steps', grow: P }, { id: 'blue-oranges', grow: P }] },
      { h: 340, items: [{ id: 'blue-alley', grow: P }, { id: 'blue-courtyard', grow: L }, { id: 'blue-staircase', grow: P }] },
    ],
  },
  {
    key: 'medina',
    no: '02',
    km: 'Km 330',
    filter: 'medina',
    rows: [
      { h: 430, items: [{ id: 'souk-lanterns', grow: P }, { id: 'spice-stall', grow: P }, { id: 'market-colours', grow: P }] },
      { h: 430, items: [{ id: 'zellige-doorway', grow: P }, { id: 'brick-arches', grow: P }, { id: 'beads-market', grow: P }] },
    ],
  },
  {
    key: 'atlas',
    no: '03',
    km: 'Km 700',
    filter: 'atlas',
    rows: [
      { h: 340, items: [{ id: 'atlas-ridge', grow: L }, { id: 'snow-village', grow: P }, { id: 'first-snow', grow: P }] },
      { h: 340, items: [{ id: 'kasbah-road', grow: P }, { id: 'ait-benhaddou', grow: P }, { id: 'kasbah-awnings', grow: L }] },
      { h: 400, items: [{ id: 'valley-kasbahs', grow: L }] },
    ],
  },
  {
    key: 'desert',
    no: '04',
    km: 'Km 1,010',
    filter: 'desert',
    rows: [
      { h: 280, items: [{ id: 'dunes-last-light', grow: L }, { id: 'dune-pink-dawn', grow: P }, { id: 'camels-noon', grow: L }] },
      { h: 340, items: [{ id: 'camp-under-sky', grow: L }, { id: 'dunes-footprints', grow: L }] },
      { h: 250, items: [{ id: 'dunes-soft', grow: L }, { id: 'dunes-ripples', grow: L }, { id: 'dunes-erg-chebbi', grow: L }] },
    ],
  },
  {
    key: 'coast',
    no: '05',
    km: 'Km 1,620',
    filter: 'coast',
    rows: [
      { h: 340, items: [{ id: 'essaouira-ramparts', grow: L }, { id: 'blue-boats', grow: L }] },
      { h: 290, items: [{ id: 'old-town-lane', grow: P }, { id: 'old-fort', grow: L }, { id: 'camels-beach', grow: L }] },
    ],
  },
  {
    key: 'bus',
    no: '06',
    km: 'Km 2,040',
    filter: 'bus',
    rows: [
      { h: 460, items: [{ id: 'bus-below-hills', grow: P }, { id: 'bus-snow', grow: P }, { id: 'bus-dusk', grow: P }] },
      { h: 460, items: [{ id: 'galley-stairs', grow: P }, { id: 'bus-aisle', grow: P }, { id: 'bus-nook', grow: P }] },
      { h: 350, items: [{ id: 'campfire-rock', grow: L }, { id: 'tent-night', grow: L }] },
    ],
  },
];

export const archive: string[] = [
  'blue-town',
  'marrakech-atlas',
  'stars-camp',
  'camels-kasbah',
  'palms-mud-brick',
  'rugs-roofs',
  'mint-tea',
  'pouring-tea',
  'palm-town',
  'river-valley',
  'camp-shore',
];

export const plateCount = chapters.reduce((n, c) => n + c.rows.reduce((m, r) => m + r.items.length, 0), 0);
