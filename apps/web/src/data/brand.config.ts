// ONE file to rebrand the template: names, contact details, numbers and rules.
// Colours and fonts live in src/styles/base/_root.scss. Photographs live in scripts/photos.json.
// Components never contain brand values: they read them from here.

const env = (value: string | undefined, fallback: string) => (value && value.length > 0 ? value : fallback);

export type Locale = 'en' | 'fr';
export type Currency = 'EUR' | 'MAD' | 'GBP' | 'USD';

export const brand = {
  name: 'Theo Hartley',
  firstName: 'Theo',
  initials: 'TH',
  legalName: '[Legal business name]',
  tagline: 'Small-group journeys across Morocco, by bus or in convoy.',
  base: 'Tangier, Morocco',

  // Contact details. Set the real ones in apps/web/.env.production (see .env.example).
  siteUrl: env(process.env.NEXT_PUBLIC_SITE_URL, 'https://www.theo-hartley.example'),
  whatsapp: env(process.env.NEXT_PUBLIC_WHATSAPP, '212600000000'),
  phone: env(process.env.NEXT_PUBLIC_PHONE, '+212 6 00 00 00 00'),
  email: env(process.env.NEXT_PUBLIC_EMAIL, 'hello@theo-hartley.example'),
  social: {
    instagram: 'https://www.instagram.com/',
    youtube: 'https://www.youtube.com/',
  },

  // Languages. Add 'ar' here and a src/i18n/ar folder to enable Arabic (RTL is already supported by the styles).
  locales: ['en', 'fr'] as Locale[],
  defaultLocale: 'en' as Locale,
  rtlLocales: [] as Locale[],

  // Money: prices are stored in minor units (cents) in EUR. Rates are display-only demo values: set your own.
  currency: 'EUR' as Currency,
  currencies: ['EUR', 'MAD', 'GBP', 'USD'] as Currency[],
  rates: { EUR: 1, MAD: 10.8, GBP: 0.86, USD: 1.08 } as Record<Currency, number>,
  timeZone: 'Africa/Casablanca',

  // Booking rules (the same numbers the backend will enforce later)
  booking: {
    seatsTotal: 12,
    ownVehicleCap: 10,
    maxParty: 4,
    holdHours: 48,
    depositPercent: 30,
    balanceDueDays: 30,
    maxActive: 3, // active bookings per account
    breakAfter: 3, // completed journeys in a row ...
    breakMonths: 3, // ... then a break of this many months
  },

  // Photo shop licences (minor units)
  licences: { personal: 1400, commercial: 5900 },
  downloadDays: 14,
  downloadLimit: 5,

  // Demo mode: data is kept in the browser. Set to false when a backend is connected.
  demoMode: true,
  demoUser: { email: 'imane@example.test', password: 'DemoPass-2026' },
  demoAdmin: { email: 'theo@example.test', password: 'DemoAdmin-2026', code: '482913' },
} as const;

export const isRtl = (locale: Locale) => (brand.rtlLocales as readonly Locale[]).includes(locale);
