'use strict';
const $ = (id) => document.getElementById(id);
const ngn = (n) => '₦' + n.toLocaleString('en-NG');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let role = 'customer';
let demoCustomer = { id: 'cust-demo', name: 'Adaeze (demo customer)' };
let providers = [];
let current = null; // provider
let currentService = null;
let currentDate = null;
let currentSlot = null;

async function api(path, options = {}) {
  const res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...options });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body;
}

async function loadProviders() {
  const params = new URLSearchParams({
    q: $('q').value, category: $('category').value, area: $('area').value, sort: $('sort').value,
  });
  const max = Number($('maxprice').value);
  $('maxprice-out').textContent = max >= 60000 ? 'Any' : ngn(max);
  if (max < 60000) params.set('maxPrice', max);
  const { providers: list } = await api('/api/providers?' + params);
  providers = list;
  $('result-count').textContent = `${list.length} fictional provider${list.length === 1 ? '' : 's'} found`;
  $('providers').innerHTML = list.map((p) => `
    <button class="card" type="button" data-provider="${p.id}">
      <h3>${esc(p.business)}</h3>
      <div class="muted">${esc(p.name)} · ${esc(p.area)}, Ibadan</div>
      <div class="badges">
        <span class="badge">${esc(p.category)}</span>
        ${p.verified ? '<span class="badge">✓ ID verified (fictional)</span>' : '<span class="badge warn">Not yet verified</span>'}
        <span class="badge">★ ${p.rating} (${p.ratingCount})</span>
        <span class="badge">${p.jobsDone} jobs</span>
        <span class="badge">~${p.responseMins} min response</span>
      </div>
      <div class="muted">${esc(p.bio)}</div>
      <p>From <span class="price">${ngn(p.priceFromNgn)}</span></p>
    </button>`).join('') || '<p class="muted">No providers match. Try widening the filters.</p>';
  document.querySelectorAll('[data-provider]').forEach((el) =>
    el.addEventListener('click', () => openProvider(el.dataset.provider)));
}

function nextDays(n) {
  const days = [];
  for (let i = 0; i < n; i++) {
    const d = new Date(); d.setDate(d.getDate() + i);
    days.push({
      iso: d.toLocaleDateString('en-CA'),
      label: i === 0 ? 'Today' : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }),
    });
  }
  return days;
}

async function openProvider(id) {
  current = providers.find((p) => p.id === id);
  if (!current) return;
  currentService = current.services[0];
  currentDate = nextDays(7)[1].iso;
  currentSlot = null;
  $('browse').hidden = true; $('detail').hidden = false;
  $('detail-body').innerHTML = `
    <div class="card"><h3>${esc(current.business)}</h3>
    <div class="muted">${esc(current.name)} · ${esc(current.category)} · ${esc(current.area)}, Ibadan</div>
    <div class="badges"><span class="badge">★ ${current.rating} (${current.ratingCount} reviews)</span>
    <span class="badge">${current.jobsDone} jobs done</span>
    ${current.verified ? '<span class="badge">✓ ID verified (fictional)</span>' : '<span class="badge warn">Not yet verified</span>'}</div>
    <p class="muted">${esc(current.bio)}</p></div>`;
  renderServices(); renderDays(); await renderSlots();
  window.scrollTo({ top: 0 });
}

function renderServices() {
  $('services').innerHTML = current.services.map((s) => `
    <button type="button" class="chip ${s.id === currentService.id ? 'active' : ''}" data-service="${s.id}">
      ${esc(s.name)}<small>${s.durationMinutes} min · ${ngn(s.priceNgn)}</small></button>`).join('');
  document.querySelectorAll('[data-service]').forEach((el) => el.addEventListener('click', async () => {
    currentService = current.services.find((s) => s.id === el.dataset.service);
    currentSlot = null; renderServices(); await renderSlots();
  }));
}

function renderDays() {
  $('days').innerHTML = nextDays(7).map((d) =>
    `<button type="button" class="chip ${d.iso === currentDate ? 'active' : ''}" data-day="${d.iso}">${d.label}</button>`).join('');
  document.querySelectorAll('[data-day]').forEach((el) => el.addEventListener('click', async () => {
    currentDate = el.dataset.day; currentSlot = null; renderDays(); await renderSlots();
  }));
}

async function renderSlots() {
  const { slots } = await api(`/api/providers/${current.id}/slots?serviceId=${currentService.id}&date=${currentDate}`);
  $('slots').innerHTML = slots.length
    ? slots.map((s) => `<button type="button" class="chip ${currentSlot === s.startMs ? 'active' : ''}" data-slot="${s.startMs}">${s.label}</button>`).join('')
    : '<span class="muted">No availability this day — try another day or service.</span>';
  document.querySelectorAll('[data-slot]').forEach((el) => el.addEventListener('click', () => {
    currentSlot = Number(el.dataset.slot); renderSlots(); updateBookBtn();
  }));
  updateBookBtn();
}

function updateBookBtn() {
  const btn = $('book-btn');
  btn.disabled = !currentSlot;
  btn.textContent = currentSlot
    ? `Request booking · ${ngn(currentService.priceNgn)} · ${new Date(currentSlot).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`
    : 'Select a time to book';
}

$('book-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        providerId: current.id, serviceId: currentService.id,
        customerId: demoCustomer.id, customerName: $('bk-name').value,
        startMs: currentSlot, address: $('bk-address').value, note: $('bk-note').value,
      }),
    });
    $('book-msg').textContent = 'Booking requested. The provider confirms from the Provider view.';
    currentSlot = null; await renderSlots(); await loadBookings();
  } catch (err) {
    $('book-msg').textContent = err.message;
    await renderSlots(); // slot may have been taken
  }
});

function bookingActions(b) {
  const acts = [];
  if (role === 'provider' && b.status === 'requested') acts.push(['confirm', 'Confirm booking']);
  if (role === 'provider' && b.status === 'confirmed') acts.push(['complete', 'Mark completed'], ['no-show', 'Mark no-show']);
  if (['requested', 'confirmed'].includes(b.status)) acts.push(['cancel', 'Cancel booking']);
  return acts.map(([a, label]) =>
    `<button type="button" data-action="${a}" data-id="${b.id}" class="${a === 'cancel' || a === 'no-show' ? 'danger' : ''}">${label}</button>`).join('');
}

async function loadBookings() {
  const id = role === 'customer' ? demoCustomer.id : $('provider-picker').value;
  const { bookings } = await api(`/api/bookings?role=${role}&id=${encodeURIComponent(id)}`);
  $('bookings-title').textContent = role === 'customer' ? 'My bookings' : 'Provider bookings';
  $('booking-list').innerHTML = bookings.length ? bookings.map((b) => `
    <article class="card">
      <span class="status ${b.status}">${b.status}</span>
      <h3>${esc(b.serviceName)}</h3>
      <div class="muted">${esc(b.providerBusiness)} · ${esc(b.category)} · for ${esc(b.customerName)}</div>
      <p>${new Date(b.startMs).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
         · <span class="price">${ngn(b.priceNgn)}</span></p>
      ${b.address ? `<div class="muted">📍 ${esc(b.address)}</div>` : ''}
      ${b.cancellation ? `<div class="muted">Cancelled by ${b.cancellation.by}: fee ${ngn(b.cancellation.feeNgn)} (${b.cancellation.feePct}%), refund ${ngn(b.cancellation.refundNgn)}</div>` : ''}
      ${b.review ? `<div>★ ${b.review.rating}/5 — ${esc(b.review.text)}</div>` : ''}
      <div class="actions">${bookingActions(b)}</div>
      ${role === 'customer' && b.status === 'completed' && !b.review ? `
        <div class="stars" data-stars="${b.id}">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-star="${n}" aria-label="${n} stars">★</button>`).join('')}</div>
        <form class="msgform" data-review="${b.id}"><input placeholder="How was the job?" maxlength="500"><button>Post review</button></form>` : ''}
      <div class="thread" id="thread-${b.id}"></div>
      <form class="msgform" data-message="${b.id}" style="margin-top:8px">
        <input placeholder="Message ${role === 'customer' ? 'provider' : 'customer'}…" maxlength="1000" required>
        <button>Send</button></form>
    </article>`).join('')
    : '<p class="muted">No bookings yet in this view.</p>';

  document.querySelectorAll('[data-action]').forEach((el) => el.addEventListener('click', async () => {
    try {
      await api(`/api/bookings/${el.dataset.id}/transition`, {
        method: 'POST', body: JSON.stringify({ action: el.dataset.action, actorRole: role }),
      });
    } catch (err) { alert(err.message); }
    await loadBookings();
  }));
  document.querySelectorAll('[data-message]').forEach((form) => form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const booking = bookings.find((b) => b.id === form.dataset.message);
    try {
      await api(`/api/bookings/${booking.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ senderRole: role, senderId: role === 'customer' ? demoCustomer.id : booking.providerId, text: form.querySelector('input').value }),
      });
      await loadBookings();
    } catch (err) { alert(err.message); }
  }));
  document.querySelectorAll('[data-review]').forEach((form) => form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const stars = document.querySelector(`[data-stars="${form.dataset.review}"]`);
    const rating = Number(stars?.dataset.rating || 0);
    if (!rating) return alert('Tap a star rating first');
    try {
      await api(`/api/bookings/${form.dataset.review}/review`, {
        method: 'POST',
        body: JSON.stringify({ customerId: demoCustomer.id, rating, text: form.querySelector('input').value }),
      });
      await loadProviders(); await loadBookings();
    } catch (err) { alert(err.message); }
  }));
  document.querySelectorAll('[data-stars]').forEach((wrap) => {
    wrap.querySelectorAll('[data-star]').forEach((btn) => btn.addEventListener('click', () => {
      wrap.dataset.rating = btn.dataset.star;
      wrap.querySelectorAll('[data-star]').forEach((b) => b.classList.toggle('on', Number(b.dataset.star) <= Number(btn.dataset.star)));
    }));
  });
  for (const b of bookings) {
    const { messages } = await api(`/api/bookings/${b.id}/messages`);
    const el = $(`thread-${b.id}`);
    if (el) el.innerHTML = messages.map((m) =>
      `<div class="msg ${m.senderRole === role ? 'me' : ''}"><strong>${m.senderRole === 'customer' ? 'Customer' : 'Provider'}:</strong> ${esc(m.text)}</div>`).join('');
  }
}

function setRole(next) {
  role = next;
  $('role-customer').classList.toggle('active', role === 'customer');
  $('role-provider').classList.toggle('active', role === 'provider');
  $('provider-picker-wrap').hidden = role !== 'provider';
  loadBookings();
}

async function init() {
  const meta = await api('/api/meta');
  demoCustomer = meta.demoCustomer;
  $('category').innerHTML = '<option value="">All services</option>' + meta.categories.map((c) => `<option>${esc(c)}</option>`).join('');
  $('area').innerHTML = '<option value="">All areas</option>' + meta.areas.map((a) => `<option>${esc(a)}</option>`).join('');
  await loadProviders();
  $('provider-picker').innerHTML = providers.map((p) => `<option value="${p.id}">${esc(p.business)}</option>`).join('');
  await loadBookings();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}

['q', 'category', 'area', 'sort', 'maxprice'].forEach((id) =>
  $(id).addEventListener('input', () => loadProviders().catch(() => {})));
$('back').addEventListener('click', () => { $('detail').hidden = true; $('browse').hidden = false; loadProviders(); });
$('role-customer').addEventListener('click', () => setRole('customer'));
$('role-provider').addEventListener('click', () => setRole('provider'));
$('provider-picker').addEventListener('change', loadBookings);
init().catch((err) => { $('result-count').textContent = err.message; });
