// Страница гостя: видит свободные даты, итоговую цену и бронирует без звонка.

const state = {
  listings: [],
  listing: null,
  year: today().getFullYear(),
  month: today().getMonth(),
  busy: new Set(),
  checkIn: null,
  checkOut: null,
  quote: null,
};

const $ = id => document.getElementById(id);

function showMsg(text, ok) {
  $('msg').innerHTML = text ? `<div class="msg ${ok ? 'ok' : 'err'}">${text}</div>` : '';
}

async function loadListings() {
  state.listings = await api('/api/listings');
  $('listingSelect').innerHTML = state.listings
    .map(l => `<option value="${l.id}">${l.title}</option>`).join('');
  await selectListing(state.listings[0].id);
}

async function selectListing(id) {
  state.listing = state.listings.find(l => l.id === Number(id));
  state.checkIn = state.checkOut = state.quote = null;
  const l = state.listing;
  $('photo').src = l.photoUrl;
  $('title').textContent = l.title;
  $('meta').textContent = `${l.district} · ${l.rooms}-комн. · хозяин ${l.hostName}`;
  $('basePrice').textContent = `${l.basePrice.toLocaleString('ru-RU')} сом`;
  showMsg('');
  await loadCalendar();
}

async function loadCalendar() {
  const from = new Date(state.year, state.month, 1);
  const to = new Date(state.year, state.month + 1, 1);
  const data = await api(`/api/listings/${state.listing.id}/calendar?from=${iso(from)}&to=${iso(to)}`);
  state.busy = new Set(data.busy);
  draw();
}

function draw() {
  $('monthLabel').textContent = `${MONTHS[state.month]} ${state.year}`;
  renderMonth($('calendar'), {
    year: state.year, month: state.month, busy: state.busy,
    start: state.checkIn, end: state.checkOut, onPick: pickDate,
  });
  drawQuote();
}

async function pickDate(d) {
  showMsg('');
  // первый клик — заезд, второй — выезд
  if (!state.checkIn || state.checkOut || d <= state.checkIn) {
    if (state.busy.has(iso(d))) return showMsg('Эта ночь уже занята', false);
    state.checkIn = d; state.checkOut = null; state.quote = null;
  } else {
    state.checkOut = d;
    try {
      state.quote = await api(`/api/listings/${state.listing.id}/quote?checkIn=${iso(state.checkIn)}&checkOut=${iso(state.checkOut)}`);
    } catch (e) { showMsg(e.message, false); state.checkOut = null; }
  }
  draw();
}

function drawQuote() {
  const q = state.quote;
  const btn = $('bookBtn');
  if (!q) {
    $('quoteBox').innerHTML = state.checkIn ? `<p class="muted">Заезд ${state.checkIn.toLocaleDateString('ru-RU')} — выберите дату выезда</p>` : '';
    btn.disabled = true; btn.textContent = 'Выберите даты';
    return;
  }
  const rows = q.breakdown.map(n =>
    `<div><span>${new Date(n.date).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', weekday: 'short' })}${n.weekend ? ' · выходной' : ''}</span><span>${n.price.toLocaleString('ru-RU')} сом</span></div>`
  ).join('');
  $('quoteBox').innerHTML = rows + `<div class="total"><span>Итого за ${q.nights} ноч.</span><span>${q.total.toLocaleString('ru-RU')} сом</span></div>`;
  if (!q.available) {
    btn.disabled = true; btn.textContent = 'В эти даты занято';
  } else {
    btn.disabled = false; btn.textContent = `Забронировать за ${q.total.toLocaleString('ru-RU')} сом`;
  }
}

async function book() {
  const name = $('guestName').value.trim(), phone = $('guestPhone').value.trim();
  if (!name || !phone) return showMsg('Укажите имя и телефон', false);
  try {
    const b = await api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        listingId: state.listing.id, checkIn: iso(state.checkIn), checkOut: iso(state.checkOut),
        guestName: name, guestPhone: phone,
      }),
    });
    showMsg(`Бронь №${b.id} отправлена хозяину. ${state.checkIn.toLocaleDateString('ru-RU')} — ${state.checkOut.toLocaleDateString('ru-RU')}, ${b.totalPrice.toLocaleString('ru-RU')} сом.`, true);
    state.checkIn = state.checkOut = state.quote = null;
    await loadCalendar();
  } catch (e) { showMsg(e.message, false); }
}

$('listingSelect').addEventListener('change', e => selectListing(e.target.value));
$('prev').addEventListener('click', () => { if (--state.month < 0) { state.month = 11; state.year--; } loadCalendar(); });
$('next').addEventListener('click', () => { if (++state.month > 11) { state.month = 0; state.year++; } loadCalendar(); });
$('bookBtn').addEventListener('click', book);

loadListings().catch(e => showMsg('Не удалось подключиться к серверу: ' + e.message, false));
