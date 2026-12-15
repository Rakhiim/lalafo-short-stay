// Кабинет хозяина (веб-версия того, что делает Telegram-бот).
renderHeader('host');

const st = { listings: [], id: Number(getParams().id || 1), view: null, days: new Map(), first: null, last: null, bookings: [] };
const t0 = today();
st.view = new Date(t0.getFullYear(), t0.getMonth(), 1);

const note = (el, text, ok) => { $(el).innerHTML = text ? `<div class="msg ${ok ? 'ok' : 'err'}">${esc(text)}</div>` : ''; };

async function init() {
  st.listings = (await api('/api/listings')).map(c => c.listing);
  $('listing').innerHTML = st.listings.map(l => `<option value="${l.id}">#${l.id} · ${esc(l.title)}</option>`).join('');
  $('listing').value = st.id;
  await refresh();
  setInterval(loadBookings, 4000); // новые заявки появляются сами
  setInterval(tickTimers, 1000);
}

async function refresh() {
  const l = st.listings.find(x => x.id === st.id) || (await api('/api/listings/' + st.id));
  $('wd').value = l.weekdayPrice; $('we').value = l.weekendPrice;
  await Promise.all([loadBookings(), loadCalendar()]);
}

async function loadBookings() {
  st.bookings = await api(`/api/host/listings/${st.id}/bookings`);
  const now = Date.now();
  $('requests').innerHTML = st.bookings.length ? st.bookings.map(b => {
    const left = Math.max(0, Math.round((new Date(b.expiresAt).getTime() - now) / 1000));
    return `<div class="req ${b.status === 'PENDING' ? 'pending' : ''}">
      <div class="req-head"><b>№ ${esc(b.id)} · ${esc(b.guestName)}</b><span class="st ${b.status}">${STATUS_RU[b.status]}</span></div>
      <div class="small" style="margin:6px 0">${fmtDate(b.checkIn, true)} → ${fmtDate(b.checkOut, true)} · ${b.nights} ${nightsWord(b.nights)} · ${b.guests} гост. · <b>${money(b.totalPrice)}</b></div>
      <div class="small muted">📞 ${esc(b.guestPhone)}${b.needDocs ? ' · 📄 нужны документы' : ''}</div>
      ${b.comment ? `<div class="small" style="margin-top:4px">💬 ${esc(b.comment)}</div>` : ''}
      ${b.status === 'PENDING' ? `
        <div class="actions"><button class="small" data-act="confirm" data-id="${esc(b.id)}">✓ Подтвердить</button>
          <button class="small grey" data-act="decline" data-id="${esc(b.id)}">✕ Отклонить</button></div>
        <div class="small muted" style="margin-top:6px">Ответьте за <b class="htimer" data-exp="${esc(b.expiresAt)}">${fmtTimer(left)}</b>, иначе даты освободятся</div>` : ''}
    </div>`;
  }).join('') : '<p class="muted">Заявок пока нет. Откройте объявление как гость и отправьте запрос — он появится здесь.</p>';
  $('requests').querySelectorAll('button[data-act]').forEach(btn => btn.onclick = () => decide(btn.dataset.id, btn.dataset.act));
}

function tickTimers() {
  document.querySelectorAll('.htimer').forEach(el => {
    el.textContent = fmtTimer(Math.max(0, Math.round((new Date(el.dataset.exp).getTime() - Date.now()) / 1000)));
  });
}

async function decide(id, act) {
  try { await api(`/api/host/bookings/${id}/${act}`, { method: 'POST' }); await refresh(); }
  catch (e) { alert(e.message); await refresh(); }
}

async function loadCalendar() {
  const from = st.view, to = new Date(from.getFullYear(), from.getMonth() + 1, 1);
  const days = await api(`/api/listings/${st.id}/calendar?from=${iso(from)}&to=${iso(to)}`);
  st.days = new Map(days.map(d => [d.date, d]));
  drawCal();
}

function drawCal() {
  // для хозяина выделяем ночи включительно: first..last
  const endExclusive = st.last ? iso(addDays(parseIso(st.last), 1)) : null;
  renderMonth($('m1'), { year: st.view.getFullYear(), month: st.view.getMonth(), days: st.days,
    start: st.first, end: st.last ? st.last : null, onPick: pick });
  const ready = st.first && st.last;
  $('block').disabled = $('unblock').disabled = !ready;
  $('range').textContent = ready ? `Ночи ${fmtDate(st.first)} – ${fmtDate(st.last)} (выезд ${fmtDate(endExclusive)})`
    : st.first ? 'Теперь выберите последнюю ночь' : 'Выберите первую ночь';
}

function pick(date) {
  note('calMsg', '');
  if (!st.first || st.last || date < st.first) { st.first = date; st.last = null; }
  else st.last = date;
  drawCal();
}

async function change(kind) {
  const from = st.first, to = iso(addDays(parseIso(st.last), 1)); // to не включается
  try {
    if (kind === 'block') await api(`/api/host/listings/${st.id}/block`, { method: 'POST', body: JSON.stringify({ from, to }) });
    else await api(`/api/host/listings/${st.id}/block?from=${from}&to=${to}`, { method: 'DELETE' });
    note('calMsg', kind === 'block' ? 'Даты закрыты — гости их не выберут' : 'Даты открыты (кроме занятых заявками)', true);
    st.first = st.last = null;
    await loadCalendar();
  } catch (e) { note('calMsg', e.message); }
}

async function savePrices() {
  try {
    const l = await api(`/api/host/listings/${st.id}/prices`, { method: 'PUT',
      body: JSON.stringify({ weekdayPrice: Number($('wd').value), weekendPrice: Number($('we').value) }) });
    st.listings = st.listings.map(x => x.id === l.id ? l : x);
    note('priceMsg', 'Цены обновлены — гости уже видят новый итог', true);
    await loadCalendar();
  } catch (e) { note('priceMsg', e.message); }
}

$('listing').onchange = e => { st.id = Number(e.target.value); st.first = st.last = null; history.replaceState(null, '', '?id=' + st.id); refresh(); };
$('prev').onclick = () => { const p = new Date(st.view.getFullYear(), st.view.getMonth() - 1, 1); if (p >= new Date(t0.getFullYear(), t0.getMonth(), 1)) { st.view = p; loadCalendar(); } };
$('next').onclick = () => { st.view = new Date(st.view.getFullYear(), st.view.getMonth() + 1, 1); loadCalendar(); };
$('block').onclick = () => change('block');
$('unblock').onclick = () => change('unblock');
$('savePrices').onclick = savePrices;
init().catch(e => { $('requests').innerHTML = `<div class="msg err">${esc(e.message)}</div>`; });
