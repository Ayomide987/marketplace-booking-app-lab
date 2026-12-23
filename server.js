'use strict';
/* Marketplace Booking App Lab — zero-dependency Node server (static PWA + JSON API).
 * All data is synthetic and held in memory; restarting resets the demo. */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { createStore, searchProviders, publicProvider, generateSlots, DEMO_CUSTOMER, LabError } = require('./src/core');

const store = createStore();
store.seed();

const PUBLIC = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.json': 'application/json' };

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 65536) reject(new LabError(413, 'Body too large')); });
    req.on('end', () => {
      if (!data) return resolve({});
      try { resolve(JSON.parse(data)); } catch { reject(new LabError(400, 'Invalid JSON')); }
    });
    req.on('error', reject);
  });
}

function bookingView(b) {
  const p = store.providerById(b.providerId);
  return { ...b, providerBusiness: p ? p.business : '', providerName: p ? p.name : '', category: p ? p.category : '' };
}

async function handleApi(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean); // ['api', ...]
  if (url.pathname === '/api/health') return sendJson(res, 200, { ok: true, synthetic: true, providers: store.providers.length, bookings: store.bookings.length });
  if (url.pathname === '/api/meta') {
    return sendJson(res, 200, {
      synthetic: true, demoCustomer: DEMO_CUSTOMER,
      categories: [...new Set(store.providers.map((p) => p.category))].sort(),
      areas: [...new Set(store.providers.map((p) => p.area))].sort(),
    });
  }
  if (req.method === 'GET' && url.pathname === '/api/providers') {
    const q = Object.fromEntries(url.searchParams);
    return sendJson(res, 200, {
      providers: searchProviders(store.providers, {
        q: q.q || '', category: q.category || '', area: q.area || '',
        maxPriceNgn: q.maxPrice ? Number(q.maxPrice) : null,
        minRating: q.minRating ? Number(q.minRating) : null,
        sort: q.sort || 'rating',
      }),
    });
  }
  const slotsMatch = url.pathname.match(/^\/api\/providers\/([\w-]+)\/slots$/);
  if (req.method === 'GET' && slotsMatch) {
    const provider = store.providerById(slotsMatch[1]);
    if (!provider) throw new LabError(404, 'Provider not found');
    const service = provider.services.find((s) => s.id === url.searchParams.get('serviceId')) || provider.services[0];
    const date = url.searchParams.get('date');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw new LabError(400, 'date=YYYY-MM-DD is required');
    return sendJson(res, 200, { provider: publicProvider(provider), service, date, slots: generateSlots(provider, service, date, store.bookings, Date.now()) });
  }
  if (req.method === 'POST' && url.pathname === '/api/bookings') {
    const body = await readBody(req);
    const booking = store.createBooking(body);
    return sendJson(res, 201, { booking: bookingView(booking) });
  }
  if (req.method === 'GET' && url.pathname === '/api/bookings') {
    const role = url.searchParams.get('role'); const id = url.searchParams.get('id');
    let list = store.bookings;
    if (role === 'customer') list = list.filter((b) => b.customerId === id);
    else if (role === 'provider') list = list.filter((b) => b.providerId === id);
    return sendJson(res, 200, { bookings: list.slice().sort((a, b) => a.startMs - b.startMs).map(bookingView) });
  }
  const bookingMatch = url.pathname.match(/^\/api\/bookings\/([\w-]+)\/(transition|review|messages)$/);
  if (bookingMatch) {
    const [, id, sub] = bookingMatch;
    if (sub === 'messages' && req.method === 'GET') {
      if (!store.bookingById(id)) throw new LabError(404, 'Booking not found');
      return sendJson(res, 200, { messages: store.messages.filter((m) => m.bookingId === id) });
    }
    if (req.method === 'POST') {
      const body = await readBody(req);
      if (sub === 'transition') return sendJson(res, 200, { booking: bookingView(store.transition(id, body.action, body.actorRole)) });
      if (sub === 'review') return sendJson(res, 200, { booking: bookingView(store.addReview(id, body)) });
      if (sub === 'messages') return sendJson(res, 201, { message: store.addMessage(id, body) });
    }
  }
  void parts;
  throw new LabError(404, 'Not found');
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const file = path.normalize(path.join(PUBLIC, rel));
    if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found');
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    return res.end(fs.readFileSync(file));
  } catch (err) {
    return sendJson(res, err.status || 500, { error: err.message || 'Server error' });
  }
});

if (require.main === module) {
  const port = Number(process.env.PORT || 4183);
  server.listen(port, '127.0.0.1', () => console.log(`Marketplace Booking Lab (synthetic data) at http://127.0.0.1:${port}`));
}
module.exports = { server, store };
