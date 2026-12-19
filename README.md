# ASMM / MIMESISS

Website and event platform for ASMM, a military medicine student association, and its MIMESISS congress: public pages, online ticket sales, workshop registration with seat limits, QR tickets and a staff scanner for the door.

Live at **[asmm.ro](https://asmm.ro)**. The interface is in Romanian.

![Home page of asmm.ro](docs/screenshots/home.jpg)

## What it does

**Visitors**
- Association pages, a projects section with a page per project, and the congress area: presentation, schedule, workshops, past editions and photo galleries.
- Contact form; messages land in an admin inbox.

**Participants**
- Sign up with email or Google, then complete a profile that is validated and stored in the database.
- Buy tickets by card through an embedded Stripe payment form. Prices, sale windows, stock and per-person limits are all decided on the server.
- Register for workshops within each workshop's seat limit, the registration window and a per-person workshop limit.
- Get a numbered ticket with a QR code for each purchase, plus a personal attendance QR code, in a wallet-style view in the account area.

**Staff at the door (moderators)**
- Scan QR codes from a phone browser. The scanner uses the native `BarcodeDetector` API and loads `jsqr` only on browsers that lack it; manual lookup is always available.
- A scanned ticket shows as valid, already used or cancelled. Marking a ticket used is an atomic transition, so the same ticket cannot be admitted twice.
- Confirm workshop attendance per participant.

**Admins**
- Manage workshops, ticket types, payments, users and roles.
- Edit project pages from a block editor, and manage galleries, partners and contact messages.
- Switch payments, registration, event mode and sale windows from a settings page, without a deploy.
- Export participants as CSV (formula injection is neutralised) and download a workshop report.

## Screenshots

| Congress landing page | Congress schedule |
|---|---|
| ![MIMESISS congress landing page](docs/screenshots/congress.jpg) | ![Congress schedule timeline](docs/screenshots/congress-program.jpg) |

| Projects | Home, "what we do" section |
|---|---|
| ![Projects listing](docs/screenshots/projects.jpg) | ![Home page section with three activity cards](docs/screenshots/home-what-we-do.jpg) |

## Tech stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript 5 |
| Styling | Tailwind CSS 3, CSS modules |
| Auth | Clerk (`@clerk/nextjs` 6); roles (user, moderator, admin) live in MongoDB and are checked on the server |
| Database | MongoDB with Mongoose 9, multi-document transactions |
| Payments | Stripe (`stripe` 19, `@stripe/react-stripe-js` 5): PaymentIntents and a signed webhook |
| Validation | Zod 4 |
| QR | `qrcode` to generate; `BarcodeDetector` with a `jsqr` fallback to scan |
| 3D | three.js for the scene on the MIMESISS project page |
| Images | `sharp`, `next/image` |
| Tests | Vitest 5, Testing Library, Playwright with axe, `node --test` scripts, in-memory MongoDB replica set |
| Monitoring | Vercel Analytics and Speed Insights, Lighthouse CI budgets |
| CI | GitHub Actions |

Node.js 22 or newer is required (see `.nvmrc` and `engines` in `package.json`).

## Architecture in brief

```
src/
  app/            routes: public pages, congres/, proiecte/, payment/, dashboard/, admin/, api/
  components/     UI by area: asociatie, path, payments, wallet, moderator, admin, project-stories
  lib/            domain logic: registration, payments, ticket stock, settings, auth, validation
  models/         Mongoose schemas
  proxy.ts        Clerk middleware, same-origin check for API writes
tests/            unit, component, integration (Vitest) and e2e (Playwright)
scripts/          node --test suites, stress test, staging and migration helpers
docs/             testing, performance, security and load notes
```

**Authorization.** `src/proxy.ts` protects `/dashboard`, `/admin` and `/api/admin`. It only proves that someone is signed in; every server action and route handler then calls `requireRole` in `src/lib/auth.ts`, which reads the role from MongoDB rather than from client-editable Clerk metadata.

**Buying a ticket.**

1. The payment page lists tickets through `getPublicTickets` in `src/app/payment/actions.ts`. Stock numbers stay on the server; the client only learns whether a ticket is sold out.
2. `POST /api/payments/create-payment-intent` (`src/app/api/payments/create-payment-intent/route.ts`) checks same origin, the session and a rate limit, validates the body, then calls `reservePayment` in `src/lib/payment-attempts.ts`.
3. `reservePayment` runs in a MongoDB transaction. It rebuilds the price from the database, applies `purchasePolicy` (`src/lib/payment-policy.ts`), counts paid and held units with `ticketsTaken` (`src/lib/ticket-stock.ts`) and writes a pending `PaymentAttempt` that holds the stock. A hold left idle for 30 minutes can be released for another buyer.
4. The browser confirms the payment in the embedded form (`src/components/payments/EmbeddedCheckout.tsx`).
5. Stripe calls `POST /api/payments/webhook` (`src/app/api/payments/webhook/route.ts`). The handler verifies the signature and that the event matches the key mode (test or live), then calls `fulfillPayment` in `src/lib/payment-fulfillment.ts`.
6. `fulfillPayment` writes the `Payment`, the numbered `IssuedTicket` records and the completed attempt in one transaction. A repeated webhook delivery issues nothing twice; a failure returns a non-2xx response so Stripe retries. Full refunds and lost disputes void the tickets.

**Registering for a workshop.** The server action `registerForWorkshop` in `src/app/congres/workshops/actions.ts` calls `registerUserForWorkshop` in `src/lib/registration.ts`. Inside one transaction it claims a seat with a conditional update (`currentParticipants < maxParticipants`), checks for a duplicate, a time clash and the per-person limit, then writes the `Registration` and an audit log entry. Any rejection rolls the seat back. A unique index on user and workshop is the second line of defence.

**Checking in.** A ticket QR points to `/ticket/<id>` and a personal QR to `/qr/<userId>` (`src/app/ticket/[id]/route.ts`, `src/app/qr/[userId]/route.ts`). Both routes check the role: staff are redirected to the validation page, everyone else to their own account. The in-app scanner (`src/components/QRScanner.tsx`, `src/lib/scan-target.ts`) parses the same links.

## Running locally

Prerequisites: Node.js 22+, a MongoDB database, a Clerk application and a Stripe account in test mode.

Registration and payments use MongoDB transactions, which need a replica set (MongoDB Atlas or a single-node replica set). A standalone `mongod` is enough for the public pages.

```bash
npm install
# create .env.local with the variables below
npm run dev          # http://localhost:3000
```

| Variable | Required | Purpose |
|---|---|---|
| `MONGODB_URI` | yes | MongoDB connection string |
| `MONGODB_DB_NAME` | no | Database name, if not part of the URI |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | yes | Clerk authentication |
| `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | yes | Stripe API keys |
| `STRIPE_WEBHOOK_SECRET` | for payments | Webhook signing secret |
| `NEXT_PUBLIC_SITE_URL` | no | Site origin for previews or staging; defaults to the production origin |
| `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED` | no | Set to `true` to show the Google sign-in button |

Never commit real keys. `npm run security:secrets` scans tracked files for secret patterns and runs in CI.

To receive Stripe webhooks locally, forward them with the Stripe CLI (details in [STRIPE_SETUP.md](STRIPE_SETUP.md)):

```bash
stripe listen --forward-to localhost:3000/api/payments/webhook
```

Useful scripts:

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build`, `npm start` | Production build and server |
| `npm run lint`, `npm run typecheck` | ESLint and TypeScript |
| `npm run dev:staging` | Local staging run against a temporary in-memory database, configured from `.env.staging.local` (template: [docs/staging.env.example](docs/staging.env.example)) |

## Tests and quality gates

| Command | Scope |
|---|---|
| `npm run test:unit` | Vitest: unit, component and route-handler tests in `tests/unit`, `tests/component`, `tests/integration` |
| `npm run test:security` | Registration profile, authorization, validation and webhook signature regressions |
| `npm run test:payments` | Payment reservation, rollback and idempotent fulfillment against an in-memory MongoDB replica set |
| `npm run test:stress` | Concurrent registration and ticket issuing against a local temporary database |
| `npm run test:stories`, `npm run test:startup` | Project story routes and assets; public startup and session isolation |
| `npm run test:e2e` | Playwright on Chromium, WebKit and mobile WebKit (iPhone 14): navigation, routes, accessibility (axe), API boundaries and behaviour without WebGL |

Playwright needs `E2E_BASE_URL` and only accepts a local production build or a `*.vercel.app` preview; production hosts are rejected before a browser starts. Retries are disabled, so a flaky test shows up as a failure.

GitHub Actions (`.github/workflows/`) runs on pull requests and on pushes to `main`: ESLint, TypeScript, the security suite, the secret scan, `npm audit`, the Vitest suite, the payment transaction tests, a small concurrency run, a production build against a MongoDB service and a smoke test that requests nine public routes from the built app.

Performance budgets live in `lighthouserc.cjs` and run with `npx lhci autorun`: three mobile runs per route on `/`, `/despre`, `/proiecte`, `/contact` and `/congres`, failing on a median LCP above 2500 ms, CLS above 0.1 or total blocking time above 200 ms.

What is and is not covered is written down in [docs/testing.md](docs/testing.md). Sign-up, a real Stripe card payment and ticket delivery are not covered by automated browser tests.

## Results

Lab measurements from [docs/project-story-performance.md](docs/project-story-performance.md): Lighthouse mobile profile with CPU and network throttling, median of three runs, local production builds before and after the optimisation work on the animated project pages.

| Route | LCP before | LCP after | CLS before | CLS after | Transfer before | Transfer after |
|---|---:|---:|---:|---:|---:|---:|
| `/proiecte/balul-bobocilor` | 7856 ms | 3883 ms | 0.209 | 0.000 | 2.85 MB | 1.08 MB |
| `/proiecte/cortul-imm` | 8115 ms | 3771 ms | 0.169 | 0.000 | 3.01 MB | 1.14 MB |
| `/proiecte` | 3798 ms | 3829 ms | 0.000 | 0.000 | 4.27 MB | 1.81 MB |

On `/proiecte`, total blocking time fell from 3061 ms to 1092 ms. These are throttled lab numbers, not field data; under this profile the pages are still above the 2500 ms LCP budget.

Local concurrency tests, from [docs/load-readiness.md](docs/load-readiness.md): with 1,000 simultaneous requests for the last seat of a workshop, exactly one registration succeeded and 999 were told the workshop is full. Runs at 500, 750 and 1,000 simultaneous operations produced no overbooking, no duplicate registrations and no duplicate tickets on webhook replay. Latency at those burst sizes was above target, and the runs were local, so they do not validate the hosted site.

## License

[MIT](LICENSE)
