'use strict';
const assert = require('node:assert');
const { createStore, searchProviders, generateSlots, cancellationFee, DEMO_CUSTOMER } = require('../src/core');

let passed = 0; let failed = 0;
function check(name, fn) {
  try { fn(); passed++; console.log(`ok - ${name}`); }
  catch (err) { failed++; console.log(`FAIL - ${name}: ${err.message}`); }
}
async function checkAsync(name, fn) {
  try { await fn(); passed++; console.log(`ok - ${name}`); }
  catch (err) { failed++; console.log(`FAIL - ${name}: ${err.message}`); }
}
function throwsWith(fn, status) {
  try { fn(); } catch (err) { assert.strictEqual(err.status, status, err.message); return; }
  throw new Error(`expected throw with status ${status}`);
}

// Fixed clock: Monday 2027-01-04 07:00 local.
const NOW = new Date(2027, 0, 4, 7, 0).getTime();
const at = (dayOffset, hour) => new Date(2027, 0, 4 + dayOffset, hour, 0).getTime();
assert.strictEqual(new Date(NOW).getDay(), 1, 'reference date must be a Monday');

function freshStore() { const s = createStore(NOW); return s; }
function book(s, overrides = {}, atTime = NOW) {
  return s.createBooking({
    providerId: 'prov-1', serviceId: 'svc-1a', customerId: DEMO_CUSTOMER.id,
    customerName: DEMO_CUSTOMER.name, startMs: at(1, 10), address: 'Bodija (synthetic)', ...overrides,
  }, atTime);
}

/* ---- search / filter ---- */
check('search: text query matches category and area', () => {
  const s = freshStore();
  assert.strictEqual(searchProviders(s.providers, { q: 'plumbing' }).length, 2);
  assert.strictEqual(searchProviders(s.providers, { q: 'bodija' }).length, 2);
  assert.strictEqual(searchProviders(s.providers, { q: 'nonexistent' }).length, 0);
});
check('search: category + area filters combine', () => {
  const s = freshStore();
  const r = searchProviders(s.providers, { category: 'Cleaning', area: 'Bodija' });
  assert.strictEqual(r.length, 1); assert.strictEqual(r[0].id, 'prov-8');
});
check('search: max starting price filter', () => {
  const s = freshStore();
  const r = searchProviders(s.providers, { maxPriceNgn: 10000 });
  assert.ok(r.length >= 3 && r.every((p) => p.priceFromNgn <= 10000));
});
check('search: min rating filter and rating sort', () => {
  const s = freshStore();
  const r = searchProviders(s.providers, { minRating: 4.6 });
  assert.ok(r.length >= 2 && r.every((p) => p.rating >= 4.6));
  assert.ok(r[0].rating >= r[r.length - 1].rating);
});
check('search: price sort ascending', () => {
  const s = freshStore();
  const r = searchProviders(s.providers, { sort: 'price' });
  for (let i = 1; i < r.length; i++) assert.ok(r[i].priceFromNgn >= r[i - 1].priceFromNgn);
});

/* ---- slots & double-booking ---- */
check('slots: working day offers hourly starts that fit the service', () => {
  const s = freshStore(); const p = s.providerById('prov-1');
  const slots = generateSlots(p, p.services[0], '2027-01-05', s.bookings, NOW); // Tue, 120-min service, 8–18
  assert.strictEqual(slots[0].label, '08:00');
  assert.strictEqual(slots[slots.length - 1].label, '16:00');
  assert.strictEqual(slots.length, 9);
});
check('slots: closed day offers nothing', () => {
  const s = freshStore(); const p = s.providerById('prov-1'); // closed Sundays
  assert.strictEqual(generateSlots(p, p.services[0], '2027-01-10', s.bookings, NOW).length, 0);
});
check('slots: past times today are excluded', () => {
  const s = freshStore(); const p = s.providerById('prov-1');
  const slots = generateSlots(p, p.services[2], '2027-01-04', s.bookings, at(0, 13));
  assert.ok(slots.every((x) => x.startMs > at(0, 13)));
});
check('booking: happy path snapshots price and requested status', () => {
  const s = freshStore(); const b = book(s);
  assert.strictEqual(b.status, 'requested'); assert.strictEqual(b.priceNgn, 25000);
  assert.strictEqual(b.endMs - b.startMs, 120 * 60000);
});
check('booking: double-booking the same slot is rejected 409', () => {
  const s = freshStore(); book(s);
  throwsWith(() => book(s, { customerId: 'cust-2', customerName: 'Other' }), 409);
});
check('booking: overlapping (not identical) start is rejected', () => {
  const s = freshStore(); book(s); // 10:00–12:00
  throwsWith(() => book(s, { startMs: at(1, 11), customerId: 'cust-2', customerName: 'Other' }), 409);
});
check('booking: adjacent slot right after is allowed', () => {
  const s = freshStore(); book(s); // 10:00–12:00
  const b2 = book(s, { startMs: at(1, 12), customerId: 'cust-2', customerName: 'Other' });
  assert.strictEqual(b2.status, 'requested');
});
check('booking: cancelled slot becomes bookable again', () => {
  const s = freshStore(); const b = book(s);
  s.transition(b.id, 'cancel', 'customer', NOW);
  assert.strictEqual(book(s, { customerId: 'cust-2', customerName: 'Other' }).status, 'requested');
});
check('booking: past slot and out-of-hours slot rejected', () => {
  const s = freshStore();
  throwsWith(() => book(s, { startMs: at(0, 6) }), 400);
  throwsWith(() => book(s, { startMs: at(1, 20) }), 400);
});
check('booking: unknown provider/service rejected', () => {
  const s = freshStore();
  throwsWith(() => book(s, { providerId: 'nope' }), 404);
  throwsWith(() => book(s, { serviceId: 'svc-2a' }), 404); // belongs to another provider
});

/* ---- state machine ---- */
check('state: provider confirms a requested booking', () => {
  const s = freshStore(); const b = book(s);
  assert.strictEqual(s.transition(b.id, 'confirm', 'provider', NOW).status, 'confirmed');
});
check('state: customer cannot confirm; double-confirm illegal', () => {
  const s = freshStore(); const b = book(s);
  throwsWith(() => s.transition(b.id, 'confirm', 'customer', NOW), 403);
  s.transition(b.id, 'confirm', 'provider', NOW);
  throwsWith(() => s.transition(b.id, 'confirm', 'provider', NOW), 409);
});
check('state: complete requires confirmed and appointment started', () => {
  const s = freshStore(); const b = book(s);
  throwsWith(() => s.transition(b.id, 'complete', 'provider', at(1, 12)), 409); // still requested
  s.transition(b.id, 'confirm', 'provider', NOW);
  throwsWith(() => s.transition(b.id, 'complete', 'provider', NOW), 409); // too early
  assert.strictEqual(s.transition(b.id, 'complete', 'provider', at(1, 12)).status, 'completed');
});
check('state: no-show only 30+ minutes after start', () => {
  const s = freshStore(); const b = book(s);
  s.transition(b.id, 'confirm', 'provider', NOW);
  throwsWith(() => s.transition(b.id, 'no-show', 'provider', at(1, 10) + 10 * 60000), 409);
  assert.strictEqual(s.transition(b.id, 'no-show', 'provider', at(1, 11)).status, 'no-show');
});
check('state: terminal bookings cannot transition further', () => {
  const s = freshStore(); const b = book(s);
  s.transition(b.id, 'cancel', 'customer', NOW);
  throwsWith(() => s.transition(b.id, 'confirm', 'provider', NOW), 409);
  throwsWith(() => s.transition(b.id, 'cancel', 'customer', NOW), 409);
});
check('state: history records every transition', () => {
  const s = freshStore(); const b = book(s);
  s.transition(b.id, 'confirm', 'provider', NOW);
  s.transition(b.id, 'complete', 'provider', at(1, 12));
  assert.deepStrictEqual(b.history.map((h) => h.status), ['requested', 'confirmed', 'completed']);
});

/* ---- cancellation fees ---- */
check('fees: free at 24h+, 20% at 12–24h, 50% at 4–12h, 80% under 4h', () => {
  const b = { startMs: at(2, 10), priceNgn: 25000 };
  assert.strictEqual(cancellationFee(b, at(1, 10), 'customer').feePct, 0); // exactly 24h
  assert.strictEqual(cancellationFee(b, at(1, 11), 'customer').feePct, 20); // 23h
  assert.strictEqual(cancellationFee(b, at(1, 22), 'customer').feePct, 20); // exactly 12h
  assert.strictEqual(cancellationFee(b, at(2, 0), 'customer').feePct, 50); // 10h
  assert.strictEqual(cancellationFee(b, at(2, 6), 'customer').feePct, 50); // exactly 4h
  assert.strictEqual(cancellationFee(b, at(2, 8), 'customer').feePct, 80); // 2h
  assert.strictEqual(cancellationFee(b, at(2, 11), 'customer').feePct, 100); // after start
});
check('fees: fee and refund amounts in NGN', () => {
  const f = cancellationFee({ startMs: at(2, 10), priceNgn: 25000 }, at(2, 0), 'customer');
  assert.strictEqual(f.feeNgn, 12500); assert.strictEqual(f.refundNgn, 12500);
});
check('fees: provider cancellation is always free', () => {
  const s = freshStore(); const b = book(s);
  const done = s.transition(b.id, 'cancel', 'provider', at(1, 9)); // 1h before
  assert.strictEqual(done.cancellation.feeNgn, 0);
  assert.strictEqual(done.cancellation.refundNgn, 25000);
});

/* ---- reviews ---- */
function completedBooking(s) {
  const b = book(s);
  s.transition(b.id, 'confirm', 'provider', NOW);
  s.transition(b.id, 'complete', 'provider', at(1, 12));
  return b;
}
check('review: allowed after completion and updates provider rating', () => {
  const s = freshStore(); const before = s.providerById('prov-1').ratingCount;
  const b = completedBooking(s);
  s.addReview(b.id, { customerId: DEMO_CUSTOMER.id, rating: 5, text: 'Great (synthetic)' });
  assert.strictEqual(b.review.rating, 5);
  assert.strictEqual(s.providerById('prov-1').ratingCount, before + 1);
});
check('review: blocked before completion', () => {
  const s = freshStore(); const b = book(s);
  throwsWith(() => s.addReview(b.id, { customerId: DEMO_CUSTOMER.id, rating: 5 }), 409);
  s.transition(b.id, 'confirm', 'provider', NOW);
  throwsWith(() => s.addReview(b.id, { customerId: DEMO_CUSTOMER.id, rating: 5 }), 409);
});
check('review: one per booking, owner only, rating 1–5', () => {
  const s = freshStore(); const b = completedBooking(s);
  throwsWith(() => s.addReview(b.id, { customerId: 'cust-2', rating: 5 }), 403);
  throwsWith(() => s.addReview(b.id, { customerId: DEMO_CUSTOMER.id, rating: 6 }), 400);
  throwsWith(() => s.addReview(b.id, { customerId: DEMO_CUSTOMER.id, rating: 4.5 }), 400);
  s.addReview(b.id, { customerId: DEMO_CUSTOMER.id, rating: 4 });
  throwsWith(() => s.addReview(b.id, { customerId: DEMO_CUSTOMER.id, rating: 5 }), 409);
});

/* ---- messages ---- */
check('messages: participants can message, outsiders cannot', () => {
  const s = freshStore(); const b = book(s);
  s.addMessage(b.id, { senderRole: 'customer', senderId: DEMO_CUSTOMER.id, text: 'Gate is blue' });
  s.addMessage(b.id, { senderRole: 'provider', senderId: 'prov-1', text: 'On my way' });
  assert.strictEqual(s.messages.filter((m) => m.bookingId === b.id).length, 2);
  throwsWith(() => s.addMessage(b.id, { senderRole: 'customer', senderId: 'cust-2', text: 'hi' }), 403);
  throwsWith(() => s.addMessage(b.id, { senderRole: 'provider', senderId: 'prov-2', text: 'hi' }), 403);
  throwsWith(() => s.addMessage(b.id, { senderRole: 'customer', senderId: DEMO_CUSTOMER.id, text: '  ' }), 400);
});

/* ---- seed + API integration ---- */
check('seed: demo data loads with occupied slot and reviewable booking', () => {
  const s = createStore(Date.now()); s.seed();
  assert.ok(s.bookings.length >= 3);
  assert.ok(s.bookings.some((b) => b.customerId === DEMO_CUSTOMER.id && b.status === 'completed' && !b.review));
});

(async () => {
  const { server } = require('../server');
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await checkAsync('api: health and providers search', async () => {
      const health = await (await fetch(`${base}/api/health`)).json();
      assert.strictEqual(health.ok, true); assert.strictEqual(health.synthetic, true);
      const { providers } = await (await fetch(`${base}/api/providers?category=Plumbing`)).json();
      assert.strictEqual(providers.length, 2);
    });
    await checkAsync('api: create booking then conflict returns 409', async () => {
      const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 2);
      while (tomorrow.getDay() === 0) tomorrow.setDate(tomorrow.getDate() + 1);
      const startMs = new Date(tomorrow.getFullYear(), tomorrow.getMonth(), tomorrow.getDate(), 14).getTime();
      const payload = { providerId: 'prov-3', serviceId: 'svc-3a', customerId: DEMO_CUSTOMER.id, customerName: DEMO_CUSTOMER.name, startMs, address: 'Challenge (synthetic)' };
      // prov-3 works Mon–Fri; skip gracefully on weekend-only windows by trying prov-2 instead
      if ([0, 6].includes(tomorrow.getDay())) { payload.providerId = 'prov-2'; payload.serviceId = 'svc-2a'; }
      const first = await fetch(`${base}/api/bookings`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      assert.strictEqual(first.status, 201);
      const second = await fetch(`${base}/api/bookings`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, customerId: 'cust-2', customerName: 'Other' }) });
      assert.strictEqual(second.status, 409);
    });
    await checkAsync('api: static shell served, traversal blocked', async () => {
      const home = await fetch(`${base}/`);
      assert.strictEqual(home.status, 200);
      assert.ok((await home.text()).includes('HomeHelp Ibadan'));
      const traversal = await fetch(`${base}/../src/core.js`);
      assert.strictEqual(traversal.status, 404);
    });
  } finally {
    server.close();
  }
  console.log(`\n${passed} passed, ${failed} failed, ${passed + failed} total`);
  process.exit(failed ? 1 : 0);
})();
