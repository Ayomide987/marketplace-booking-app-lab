# Marketplace Booking App Lab — HomeHelp Ibadan

**Lab project** by **Ayomide Titus Alonge** (Ibadan, Nigeria) · Mobile / full-stack track · Portfolio Lab #23

A mobile-first, installable PWA for a **fictional** home-services marketplace in Ibadan — plumbing, cleaning, electrical, AC repair, carpentry and painting — with a zero-dependency Node API behind it. Every provider, customer, booking and price (₦) is **synthetic demo data**, labelled in the UI. No real bookings, payments or people.

## The problem

Marketplaces live or die on trust and scheduling correctness. Two customers must never book the same provider at overlapping times; a provider must not "complete" a job that hasn't started; cancellation money must follow a published policy, not vibes; and reviews must only come from jobs that actually happened. This lab implements those rules server-side, where they can't be bypassed by a tampered client, and proves them with tests.

## What it does

- **Provider discovery** — 8 fictional providers with category, area (Bodija, Agodi GRA, Challenge…), verified badge, rating, jobs done, response time and "from" price. Search, category/area filters, max-price slider, sorting by rating/price/response/jobs.
- **Availability calendar** — each provider has working days/hours; slots start hourly and are only offered if the whole service duration fits, the time is in the future, and no active booking overlaps.
- **Double-booking prevention** — overlap is checked on time ranges, not identical start times, at booking creation on the server. A clash returns `409` with a "pick another time" message; the UI refreshes slots. Cancelled bookings free their slot; adjacent (back-to-back) bookings are allowed.
- **Booking state machine** — `requested → confirmed → completed`, plus `cancelled` and `no-show`, with actor rules (only the provider confirms/completes/marks no-show), time guards (no completing before start; no-show only 30+ minutes after start) and a full history log per booking.
- **Cancellation policy with fee logic** — customer cancellation: free ≥24h before, 20% fee at 12–24h, 50% at 4–12h, 80% under 4h, 100% after start. Provider cancellation is always free to the customer. Fee and refund are computed in NGN and stored on the booking.
- **Reviews after completion only** — one review per booking, only by the booking customer, 1–5 stars; the provider's rating aggregate and job count update immediately.
- **In-app message thread (mock)** — per-booking thread; only that booking's customer and provider can read/write via the API rules.
- **Customer + provider views** — toggle roles in the header; as provider you confirm, complete, mark no-show or cancel, and reply to messages.
- **PWA shell** — manifest + service worker caching the app shell for offline launch; API responses are never cached.

Seeded demo state: another customer's confirmed booking already occupies a slot tomorrow, the demo customer has an upcoming requested booking, and a completed AC job waiting for a review — so every flow is exercisable immediately.

## Architecture

```
public/            PWA shell (vanilla HTML/CSS/JS, mobile-first, no CDN)
  index.html  styles.css  app.js  manifest.webmanifest  sw.js  icon.svg
server.js          Zero-dependency Node HTTP server: static files + JSON API
src/core.js        Domain logic: providers, search, slots, state machine,
                   cancellation fees, reviews, messages, in-memory store
test/run-tests.js  32 checks: domain rules + live API integration
```

The domain core (`src/core.js`) is framework-free and clock-injectable, which is what makes the time-based rules (fees, no-show windows, past slots) deterministically testable. The server is a thin adapter: parse, delegate, map `LabError` statuses to HTTP.

### API

| Endpoint | Purpose |
|---|---|
| `GET /api/health` | Liveness + synthetic flag |
| `GET /api/meta` | Categories, areas, demo customer |
| `GET /api/providers?q=&category=&area=&maxPrice=&minRating=&sort=` | Search/filter/sort |
| `GET /api/providers/:id/slots?serviceId=&date=YYYY-MM-DD` | Available slots |
| `POST /api/bookings` | Create booking (409 on slot clash) |
| `GET /api/bookings?role=customer\|provider&id=` | Booking lists |
| `POST /api/bookings/:id/transition` | `{action, actorRole}` — confirm/cancel/complete/no-show |
| `POST /api/bookings/:id/review` | Review a completed booking |
| `GET/POST /api/bookings/:id/messages` | Message thread |

## Trust & safety decisions

- **Server is the referee.** Slot conflicts, state transitions, fee calculation and review eligibility are all enforced in `src/core.js`; the UI only reflects them. Hiding a button is not a security control.
- **Price and policy snapshots.** The booking stores the price at booking time, so later price changes can't rewrite what a customer agreed to; cancellation outcome (fee %, fee, refund, who cancelled) is stored, not recomputed.
- **Reviews are earned.** Completion-gated, one per booking, owner-only — the standard defence against review farming and competitor sabotage.
- **Verified badge is shown honestly** — some fictional providers are "not yet verified", because a marketplace that badges everyone teaches users to ignore badges.
- **Messages are scoped to the booking**, keeping contact inside the platform where disputes can be evidenced (production would add moderation and contact-detail filtering).

## Run it

```bash
cd ~/workspace/portfolio/labs/marketplace-booking-app-lab
npm start          # http://127.0.0.1:4183
npm test           # 32 checks
```

Try: search "plumbing" → open TundeFix → pick a service/day/time → request booking → switch to **Provider** view → confirm → switch back and message. Then cancel a booking inside 24 hours and watch the fee logic, and review the seeded completed AC job.

## Tests

`npm test` — **32 passed, 0 failed**, covering: search/filter/sort combinations; slot generation (working hours, closed days, past exclusion, duration fit); double-booking and overlap rejection, adjacent-slot allowance, cancelled-slot reuse; every legal/illegal state transition with actor and time guards; cancellation fee boundaries at exactly 24/12/4 hours and provider-free cancellation; review eligibility (before completion, duplicate, non-owner, rating bounds) and rating aggregate updates; message participant rules; seed integrity; and live API integration (health, search, create-then-conflict `409`, static shell, path-traversal block).

## Limitations

- **In-memory store** — restarting resets all data; no database, no transactions. Real double-booking prevention under concurrency needs a DB constraint/exclusion range or serializable transaction, not just an in-process check.
- **No auth** — customer/provider identity is a demo toggle; actor checks show the shape of authorization, not proof of identity.
- **No payments/escrow** — fees and refunds are computed and displayed, not moved. A real marketplace needs payment holds, payout rules and dispute handling.
- **Single timezone, hourly starts, fixed weekly schedules** — no holidays, travel time between jobs, or provider-set custom hours yet.
- **Ratings are simple averages** — production would weight recency and detect review manipulation.

## Production next steps

Postgres with a range-exclusion constraint on `(provider_id, time_range)` for active bookings; real auth (phone OTP fits this market) and provider KYC; payment escrow with cancellation-fee settlement; push/SMS notifications for confirmations and reminders; provider calendar sync and travel-time buffers; dispute flow with message-thread evidence; analytics on funnel drop-off per category/area.

## Interview talking points

- Why overlap checks must be range-based and server-side, and how you'd make them race-proof in Postgres.
- Designing a booking state machine with actor + time guards, and why terminal states must reject everything.
- Cancellation policy as a product lever: protecting provider time without punishing honest changes, and why provider-initiated cancellation is always free.
- Review integrity: completion-gating, one-per-booking, and what you'd add against farming.
- Clock injection for deterministic tests of time-based business rules.

---

*Lab work, labelled as lab work. Fictional marketplace, synthetic data, no client results claimed.*
