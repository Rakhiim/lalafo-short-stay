// Кабинет хозяина: отметить занятые даты одним действием и увидеть брони.

const st = {
  listings: [], listingId: null,
  year: today().getFullYear(), month: today().getMonth(),
  busy: new Set(), first: null, last: null, // выбранные ночи (включительно)
};
const $ = id => document.getElementById(id);
const msg = (t, ok) => { $('msg').innerHTML = t ? `<div class="msg ${ok ? 'ok' : 'err'}">${t}</div>` : ''; };

async function init() {
  st.listings = await api('/api/listings');
  $('listingSelect').innerHTML = st.listings.map(l => `<option value="${l.id}">${l.title}</option>`).join('');
  st.listingId = st.listings[0].id;
  await refresh();
}

async function refresh() {
  const from = new Date(st.year, st.month, 1), to = new Date(st.year, st.month + 1, 1);
  const cal = await api(`/api/listings/${st.listingId}/calendar?from=${iso(from)}&to=${iso(to)}`);
  st.busy = new Set(cal.busy);
  const bookings = await api(`/api/listings/${st.listingId}/bookings`);
  $('bookings').innerHTML = bookings.length
    ? bookings.map(b => `<tr><td>${b.id}</td><td>${b.checkIn} → ${b.checkOut}</td><td>${b.guestName}<br><span class="muted">${b.guestPhone}</span></td><td>${b.totalPrice.toLocaleString('ru-RU')}</td></tr>`).join('')
    : '<tr><td colspan="4" class="muted">Пока нет броней</td></tr>';
  draw();
}

function draw() {
  $('monthLabel').textContent = `${MONTHS[st.month]} ${st.year}`;
  // для подсветки диапазона передаём end = последняя ночь
  renderMonth($('calendar'), {
    year: st.year, month: st.month, busy: st.busy,
    start: st.first, end: st.last, onPick: pick,
  });
  const ready = st.first && st.last;
  $('blockBtn').disabled = !ready;
  $('unblockBtn').disabled = !ready;
  $('rangeLabel').textContent = ready
    ? `Ночи: ${st.first.toLocaleDateString('ru-RU')} — ${st.last.toLocaleDateString('ru-RU')}`
    : st.first ? 'Теперь выберите последнюю ночь' : 'Выберите первую и последнюю ночь.';
}

function pick(d) {
  msg('');
  if (!st.first || st.last || d < st.first) { st.first = d; st.last = null; }
  else { st.last = d; }
  draw();
}

async function change(method) {
  const from = iso(st.first), to = iso(addDays(st.last, 1)); // to не включается
  try {
    if (method === 'block') {
      await api(`/api/listings/${st.listingId}/block`, { method: 'POST', body: JSON.stringify({ from, to }) });
      msg('Даты отмечены занятыми — гости их больше не смогут выбрать', true);
    } else {
      await api(`/api/listings/${st.listingId}/block?from=${from}&to=${to}`, { method: 'DELETE' });
      msg('Даты освобождены', true);
    }
    st.first = st.last = null;
    await refresh();
  } catch (e) { msg(e.message, false); }
}

$('listingSelect').addEventListener('change', e => { st.listingId = Number(e.target.value); st.first = st.last = null; refresh(); });
$('prev').addEventListener('click', () => { if (--st.month < 0) { st.month = 11; st.year--; } refresh(); });
$('next').addEventListener('click', () => { if (++st.month > 11) { st.month = 0; st.year++; } refresh(); });
$('blockBtn').addEventListener('click', () => change('block'));
$('unblockBtn').addEventListener('click', () => change('unblock'));

init().catch(e => msg('Не удалось подключиться к серверу: ' + e.message, false));
