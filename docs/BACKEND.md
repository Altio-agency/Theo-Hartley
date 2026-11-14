# Connecting a backend (next stage)

The demo data layer is `apps/web/src/lib/store.ts`. Every action there (`signUp`, `signIn`, `createHold`, `cancelBooking`, `confirmDeposit`, `placeOrder`, `markOrderPaid`, `sendMessage`) has the shape an API call will have. The pure rules in `src/lib/booking` (booking limit, hold expiry, pricing) are reused on the server.

Plan, in order:

1. Accounts: email and password with a strong hash, email verification, server sessions in httpOnly cookies.
2. Booking: one transaction that checks seats and inserts the booking (no overbooking), hold expiry job, owner confirmation.
3. Photo shop: private storage for originals, automatic watermark at upload for public previews, signed expiring download links.
4. Contact and data requests: store messages, send the email.
5. Owner area: replace the browser-stored data with the same API and add roles (owner, staff).

When the backend is live set `NEXT_PUBLIC_DEMO_MODE=false` (hides the demo banner and sign-in hints) and replace the store actions with API calls. A backend cannot run on a static-only host: use a small VPS or a Node host, and keep the front end static or move it to the same server.
