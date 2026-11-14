import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));

// A production build must never ship the example domain, phone, WhatsApp or e-mail (they end up in canonical
// links, structured data and the WhatsApp buttons). Set them in apps/web/.env.production, or build a preview
// with ALLOW_PLACEHOLDER_BUILD=1.
// On Vercel the site is deployed from the repository, so the build must not stop: the address falls back to the Vercel
// domain and missing details only produce a warning. Set the variables in the Vercel project settings before launch.
const onVercel = Boolean(process.env.VERCEL);
if (onVercel && !process.env.NEXT_PUBLIC_SITE_URL && process.env.VERCEL_PROJECT_PRODUCTION_URL) {
  process.env.NEXT_PUBLIC_SITE_URL = 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL;
}

if (process.argv.includes('build') && !process.env.ALLOW_PLACEHOLDER_BUILD) {
  const problems = [];
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? '';
  if (!/^https:\/\//.test(site) || /example\.|localhost/.test(site)) {
    problems.push('NEXT_PUBLIC_SITE_URL must be the real https address, for example https://www.your-tours.com');
  }
  const wa = process.env.NEXT_PUBLIC_WHATSAPP ?? '';
  if (!/^\d{8,15}$/.test(wa) || /^2126{1}0{8,}$/.test(wa)) {
    problems.push('NEXT_PUBLIC_WHATSAPP must be digits only with the country code, for example 212612345678');
  }
  if (!process.env.NEXT_PUBLIC_PHONE) problems.push('NEXT_PUBLIC_PHONE is missing');
  const email = process.env.NEXT_PUBLIC_EMAIL ?? '';
  if (!email || /example\./.test(email)) problems.push('NEXT_PUBLIC_EMAIL must be the real contact address');
  if (problems.length && onVercel) {
    console.warn('WARNING: placeholder business details in this build:\n - ' + problems.join('\n - '));
  } else if (problems.length) {
    throw new Error('Cannot build with placeholder business details:\n - ' + problems.join('\n - ') + '\nSee apps/web/.env.example.');
  }
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export', // fully static site: no server needed for the front end
  trailingSlash: true,
  images: { unoptimized: true }, // images are already responsive WebP (npm run images)
  reactStrictMode: true,
  poweredByHeader: false,
  compiler: { removeConsole: { exclude: ['error', 'warn'] } },
  experimental: { globalNotFound: true },
  outputFileTracingRoot: path.join(root, '../..'),
  sassOptions: { quietDeps: true },
};
export default nextConfig;
