'use strict';
/*
 * Marketplace Booking App Lab — core domain logic.
 * Fictional home-services marketplace in Ibadan. All providers, customers,
 * bookings and prices are synthetic demo data.
 */

const ACTIVE_STATUSES = ['requested', 'confirmed'];
const STATUSES = ['requested', 'confirmed', 'completed', 'cancelled', 'no-show'];

/* Cancellation policy (customer-initiated), by hours before start:
 *   >= 24h: free | 12–24h: 20% | 4–12h: 50% | < 4h: 80% | after start: 100%
 * Provider-initiated cancellation is always free to the customer. */
const CANCELLATION_POLICY = [
  { minHoursBefore: 24, feePct: 0 },
  { minHoursBefore: 12, feePct: 20 },
  { minHoursBefore: 4, feePct: 50 },
  { minHoursBefore: 0, feePct: 80 },
  { minHoursBefore: -Infinity, feePct: 100 },
];

function cancellationFee(booking, now, actorRole) {
  if (actorRole === 'provider') return { feePct: 0, feeNgn: 0, refundNgn: booking.priceNgn };
  const hoursBefore = (booking.startMs - now) / 3600000;
  const tier = CANCELLATION_POLICY.find((t) => hoursBefore >= t.minHoursBefore);
  const feeNgn = Math.round((booking.priceNgn * tier.feePct) / 100);
  return { feePct: tier.feePct, feeNgn, refundNgn: booking.priceNgn - feeNgn, hoursBefore: Math.round(hoursBefore * 10) / 10 };
}

const PROVIDERS = [
  { id: 'prov-1', name: 'Tunde Adeyemi', business: 'TundeFix Plumbing', category: 'Plumbing', area: 'Bodija', verified: true, ratingSum: 231, ratingCount: 50, jobsDone: 214, responseMins: 35, bio: 'Leak repair, water heaters and full bathroom plumbing. Fictional provider.', services: [
    { id: 'svc-1a', name: 'Leak detection & repair', durationMinutes: 120, priceNgn: 25000 },
    { id: 'svc-1b', name: 'Water heater install', durationMinutes: 180, priceNgn: 45000 },
    { id: 'svc-1c', name: 'Blocked drain clearing', durationMinutes: 60, priceNgn: 15000 } ],
    schedule: { days: [1, 2, 3, 4, 5, 6], startHour: 8, endHour: 18 } },
  { id: 'prov-2', name: 'Funke Oyelaran', business: 'SparkleNest Cleaning', category: 'Cleaning', area: 'Agodi GRA', verified: true, ratingSum: 460, ratingCount: 100, jobsDone: 402, responseMins: 20, bio: 'Deep cleaning for homes and short-let apartments. Fictional provider.', services: [
    { id: 'svc-2a', name: 'Standard home clean (3-bed)', durationMinutes: 180, priceNgn: 30000 },
    { id: 'svc-2b', name: 'Move-in deep clean', durationMinutes: 240, priceNgn: 55000 } ],
    schedule: { days: [1, 2, 3, 4, 5, 6, 0], startHour: 8, endHour: 18 } },
  { id: 'prov-3', name: 'Ibrahim Sule', business: 'Sule Power Works', category: 'Electrical', area: 'Challenge', verified: true, ratingSum: 176, ratingCount: 40, jobsDone: 167, responseMins: 50, bio: 'Inverter installs, fault finding and rewiring. Fictional provider.', services: [
    { id: 'svc-3a', name: 'Electrical fault diagnosis', durationMinutes: 60, priceNgn: 12000 },
    { id: 'svc-3b', name: 'Inverter installation', durationMinutes: 240, priceNgn: 80000 } ],
    schedule: { days: [1, 2, 3, 4, 5], startHour: 9, endHour: 17 } },
  { id: 'prov-4', name: 'Chiamaka Eze', business: 'CoolAir Ibadan', category: 'AC Repair', area: 'Ring Road', verified: false, ratingSum: 129, ratingCount: 30, jobsDone: 96, responseMins: 90, bio: 'AC servicing, gas refill and repairs. Fictional provider.', services: [
    { id: 'svc-4a', name: 'AC service & gas refill', durationMinutes: 90, priceNgn: 28000 },
    { id: 'svc-4b', name: 'AC repair callout', durationMinutes: 120, priceNgn: 20000 } ],
    schedule: { days: [1, 2, 3, 4, 5, 6], startHour: 9, endHour: 18 } },
  { id: 'prov-5', name: 'Segun Bakare', business: 'Bakare Carpentry', category: 'Carpentry', area: 'Sango', verified: true, ratingSum: 94, ratingCount: 20, jobsDone: 88, responseMins: 120, bio: 'Wardrobes, doors and custom furniture. Fictional provider.', services: [
    { id: 'svc-5a', name: 'Door repair & fitting', durationMinutes: 120, priceNgn: 22000 },
    { id: 'svc-5b', name: 'Wardrobe measurement & quote', durationMinutes: 60, priceNgn: 8000 } ],
    schedule: { days: [1, 2, 3, 4, 5, 6], startHour: 8, endHour: 17 } },
  { id: 'prov-6', name: 'Aisha Bello', business: 'Bello Paint Studio', category: 'Painting', area: 'Akobo', verified: true, ratingSum: 225, ratingCount: 50, jobsDone: 143, responseMins: 60, bio: 'Interior painting and decorative finishes. Fictional provider.', services: [
    { id: 'svc-6a', name: 'Single room painting', durationMinutes: 240, priceNgn: 60000 },
    { id: 'svc-6b', name: 'Paint consultation', durationMinutes: 60, priceNgn: 10000 } ],
    schedule: { days: [2, 3, 4, 5, 6], startHour: 8, endHour: 18 } },
  { id: 'prov-7', name: 'Peter Okonkwo', business: 'Okonkwo Plumbing Co.', category: 'Plumbing', area: 'Oluyole', verified: false, ratingSum: 82, ratingCount: 20, jobsDone: 61, responseMins: 75, bio: 'General plumbing and pump repairs. Fictional provider.', services: [
    { id: 'svc-7a', name: 'Pump repair', durationMinutes: 120, priceNgn: 20000 },
    { id: 'svc-7b', name: 'Tap & fixture fitting', durationMinutes: 60, priceNgn: 10000 } ],
    schedule: { days: [1, 2, 3, 4, 5, 6], startHour: 8, endHour: 18 } },
  { id: 'prov-8', name: 'Grace Adeleke', business: 'GraceClean Services', category: 'Cleaning', area: 'Bodija', verified: true, ratingSum: 144, ratingCount: 30, jobsDone: 119, responseMins: 25, bio: 'Office and home cleaning teams. Fictional provider.', services: [
    { id: 'svc-8a', name: 'Office clean (small)', durationMinutes: 120, priceNgn: 25000 },
    { id: 'svc-8b', name: 'Post-construction clean', durationMinutes: 240, priceNgn: 70000 } ],
    schedule: { days: [1, 2, 3, 4, 5, 6], startHour: 7, endHour: 18 } },
];

const DEMO_CUSTOMER = { id: 'cust-demo', name: 'Adaeze (demo customer)' };

function publicProvider(p) {
  return {
    id: p.id, name: p.name, business: p.business, category: p.category, area: p.area,
    verified: p.verified, rating: Math.round((p.ratingSum / p.ratingCount) * 10) / 10,
    ratingCount: p.ratingCount, jobsDone: p.jobsDone, responseMins: p.responseMins,
    bio: p.bio, services: p.services,
    priceFromNgn: Math.min(...p.services.map((s) => s.priceNgn)),
  };
}

function searchProviders(providers, { q = '', category = '', area = '', maxPriceNgn = null, minRating = null, sort = 'rating' } = {}) {
  const needle = q.trim().toLowerCase();
  let out = providers.map(publicProvider).filter((p) => {
    if (needle && !`${p.business} ${p.name} ${p.category} ${p.area} ${p.services.map((s) => s.name).join(' ')}`.toLowerCase().includes(needle)) return false;
    if (category && p.category !== category) return false;
    if (area && p.area !== area) return false;
    if (maxPriceNgn != null && p.priceFromNgn > maxPriceNgn) return false;
    if (minRating != null && p.rating < minRating) return false;
    return true;
  });
  const sorters = {
    rating: (a, b) => b.rating - a.rating || b.jobsDone - a.jobsDone,
    price: (a, b) => a.priceFromNgn - b.priceFromNgn,
    response: (a, b) => a.responseMins - b.responseMins,
    jobs: (a, b) => b.jobsDone - a.jobsDone,
  };
  return out.sort(sorters[sort] || sorters.rating);
}

function overlaps(aStart, aEnd, bStart, bEnd) { return aStart < bEnd && bStart < aEnd; }

/* Slots start hourly within the provider's working day; a slot is offered only
 * if the whole service fits, it is in the future, and no active booking overlaps. */
function generateSlots(provider, service, dateISO, bookings, now) {
  const slots = [];
  const [y, m, d] = dateISO.split('-').map(Number);
  const day = new Date(y, m - 1, d);
  if (!provider.schedule.days.includes(day.getDay())) return slots;
  for (let hour = provider.schedule.startHour; hour < provider.schedule.endHour; hour++) {
    const start = new Date(y, m - 1, d, hour, 0, 0, 0).getTime();
    const end = start + service.durationMinutes * 60000;
    const dayEnd = new Date(y, m - 1, d, provider.schedule.endHour, 0, 0, 0).getTime();
    if (end > dayEnd) continue;
    if (start <= now) continue;
    const clash = bookings.some((b) => b.providerId === provider.id && ACTIVE_STATUSES.includes(b.status) && overlaps(start, end, b.startMs, b.endMs));
    if (!clash) slots.push({ startMs: start, endMs: end, label: `${String(hour).padStart(2, '0')}:00` });
  }
  return slots;
}

class LabError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function createStore(now = Date.now()) {
  const providers = JSON.parse(JSON.stringify(PROVIDERS));
  const bookings = [];
  const messages = [];
  let bookingSeq = 0; let messageSeq = 0;

  function providerById(id) { return providers.find((p) => p.id === id); }
  function bookingById(id) { return bookings.find((b) => b.id === id); }

  function createBooking({ providerId, serviceId, customerId, customerName, startMs, address = '', note = '' }, at = Date.now()) {
    const provider = providerById(providerId);
    if (!provider) throw new LabError(404, 'Provider not found');
    const service = provider.services.find((s) => s.id === serviceId);
    if (!service) throw new LabError(404, 'Service not found for this provider');
    if (!customerId || !customerName) throw new LabError(400, 'Customer id and name are required');
    if (!Number.isFinite(startMs)) throw new LabError(400, 'A valid slot start is required');
    if (startMs <= at) throw new LabError(400, 'Slot is in the past');
    const endMs = startMs + service.durationMinutes * 60000;
    const dateISO = new Date(startMs).toISOString().slice(0, 10);
    const offered = generateSlots(provider, service, new Date(startMs).toLocaleDateString('en-CA'), bookings, at)
      .some((s) => s.startMs === startMs);
    if (!offered) {
      const clash = bookings.some((b) => b.providerId === providerId && ACTIVE_STATUSES.includes(b.status) && overlaps(startMs, endMs, b.startMs, b.endMs));
      if (clash) throw new LabError(409, 'That slot was just taken — please pick another time');
      throw new LabError(400, 'That time is outside the provider\'s availability');
    }
    void dateISO;
    const booking = {
      id: `bk-${++bookingSeq}`, providerId, serviceId, serviceName: service.name,
      customerId, customerName, startMs, endMs, priceNgn: service.priceNgn,
      address, note, status: 'requested', createdAt: at, history: [{ status: 'requested', at, by: 'customer' }],
      cancellation: null, review: null,
    };
    bookings.push(booking);
    return booking;
  }

  /* Booking state machine. Legal transitions:
   * requested --confirm(provider)--> confirmed
   * requested|confirmed --cancel(customer|provider)--> cancelled (fee by policy)
   * confirmed --complete(provider, at/after start)--> completed
   * confirmed --no-show(provider, 30+ min after start)--> no-show */
  function transition(bookingId, action, actorRole, at = Date.now()) {
    const b = bookingById(bookingId);
    if (!b) throw new LabError(404, 'Booking not found');
    const illegal = () => { throw new LabError(409, `Cannot ${action} a booking that is ${b.status}`); };
    if (action === 'confirm') {
      if (actorRole !== 'provider') throw new LabError(403, 'Only the provider can confirm');
      if (b.status !== 'requested') illegal();
      b.status = 'confirmed';
    } else if (action === 'cancel') {
      if (!['customer', 'provider'].includes(actorRole)) throw new LabError(403, 'Unknown actor');
      if (!ACTIVE_STATUSES.includes(b.status)) illegal();
      b.cancellation = { ...cancellationFee(b, at, actorRole), by: actorRole, at };
      b.status = 'cancelled';
    } else if (action === 'complete') {
      if (actorRole !== 'provider') throw new LabError(403, 'Only the provider can complete');
      if (b.status !== 'confirmed') illegal();
      if (at < b.startMs) throw new LabError(409, 'Cannot complete before the appointment starts');
      b.status = 'completed';
    } else if (action === 'no-show') {
      if (actorRole !== 'provider') throw new LabError(403, 'Only the provider can mark no-show');
      if (b.status !== 'confirmed') illegal();
      if (at < b.startMs + 30 * 60000) throw new LabError(409, 'No-show can only be marked 30 minutes after start');
      b.status = 'no-show';
    } else {
      throw new LabError(400, `Unknown action: ${action}`);
    }
    b.history.push({ status: b.status, at, by: actorRole });
    return b;
  }

  function addReview(bookingId, { customerId, rating, text = '' }, at = Date.now()) {
    const b = bookingById(bookingId);
    if (!b) throw new LabError(404, 'Booking not found');
    if (b.customerId !== customerId) throw new LabError(403, 'Only the booking customer can review');
    if (b.status !== 'completed') throw new LabError(409, 'Reviews open after the job is completed');
    if (b.review) throw new LabError(409, 'This booking already has a review');
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new LabError(400, 'Rating must be a whole number 1–5');
    b.review = { rating, text: String(text).slice(0, 500), at };
    const p = providerById(b.providerId);
    p.ratingSum += rating; p.ratingCount += 1; p.jobsDone += 1;
    return b;
  }

  function addMessage(bookingId, { senderRole, senderId, text }, at = Date.now()) {
    const b = bookingById(bookingId);
    if (!b) throw new LabError(404, 'Booking not found');
    const isCustomer = senderRole === 'customer' && senderId === b.customerId;
    const isProvider = senderRole === 'provider' && senderId === b.providerId;
    if (!isCustomer && !isProvider) throw new LabError(403, 'Only the booking customer and provider can message');
    if (!text || !String(text).trim()) throw new LabError(400, 'Message text is required');
    const msg = { id: `msg-${++messageSeq}`, bookingId, senderRole, senderId, text: String(text).trim().slice(0, 1000), at };
    messages.push(msg);
    return msg;
  }

  function seed() {
    const tomorrow = new Date(now); tomorrow.setDate(tomorrow.getDate() + 1);
    while (tomorrow.getDay() === 0) tomorrow.setDate(tomorrow.getDate() + 1); // prov-1 closed Sundays
    const atHour = (date, h) => new Date(date.getFullYear(), date.getMonth(), date.getDate(), h).getTime();
    // Another customer's confirmed booking occupying prov-1 tomorrow 10:00–12:00.
    const b1 = createBooking({ providerId: 'prov-1', serviceId: 'svc-1a', customerId: 'cust-other', customerName: 'Demo neighbour', startMs: atHour(tomorrow, 10), address: 'Bodija (synthetic)' }, now);
    transition(b1.id, 'confirm', 'provider', now);
    // Demo customer's upcoming requested booking.
    createBooking({ providerId: 'prov-2', serviceId: 'svc-2a', customerId: DEMO_CUSTOMER.id, customerName: DEMO_CUSTOMER.name, startMs: atHour(tomorrow, 9), address: 'Agodi GRA (synthetic)' }, now);
    // Demo customer's completed past booking, ready to review.
    const past = new Date(now); past.setDate(past.getDate() - 2);
    const b3 = {
      id: `bk-${++bookingSeq}`, providerId: 'prov-4', serviceId: 'svc-4a', serviceName: 'AC service & gas refill',
      customerId: DEMO_CUSTOMER.id, customerName: DEMO_CUSTOMER.name,
      startMs: atHour(past, 11), endMs: atHour(past, 11) + 90 * 60000, priceNgn: 28000,
      address: 'Ring Road (synthetic)', note: '', status: 'completed', createdAt: past.getTime(),
      history: [{ status: 'requested', at: past.getTime(), by: 'customer' }, { status: 'confirmed', at: past.getTime(), by: 'provider' }, { status: 'completed', at: atHour(past, 13), by: 'provider' }],
      cancellation: null, review: null,
    };
    bookings.push(b3);
    addMessage(b3.id, { senderRole: 'provider', senderId: 'prov-4', text: 'AC is cooling well now. Filter cleaned — synthetic demo message.' }, atHour(past, 13));
  }

  return { providers, bookings, messages, providerById, bookingById, createBooking, transition, addReview, addMessage, seed };
}

module.exports = { PROVIDERS, DEMO_CUSTOMER, STATUSES, ACTIVE_STATUSES, CANCELLATION_POLICY, cancellationFee, publicProvider, searchProviders, generateSlots, overlaps, createStore, LabError };
