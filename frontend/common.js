// Общие функции для всех страниц: запросы к API, даты, деньги, календарь, карточка.

const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const DOW = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const DOW_SHORT = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];

const $ = id => document.getElementById(id);

/** Запрос к API. При ошибке бросает Error с текстом от сервера ("Эти даты уже заняты"). */
async function api(path, options = {}) {
  let res;
  try {
    res = await fetch(window.API_BASE + path, { headers: { 'Content-Type': 'application/json' }, ...options });
  } catch (e) {
    throw new Error('Сервер недоступен. Запущен ли бэкенд? (' + window.API_BASE + ')');
  }
  if (!res.ok) {
    let text = 'Ошибка ' + res.status;
    try { const j = await res.json(); text = j.message || j.error || text; } catch (_) {}
    throw new Error(text);
  }
  return res.status === 204 ? null : res.json();
}

// ---------- даты ----------
function iso(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function parseIso(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
function addDays(d, n) { const r = new Date(d); r.setDate(r.getDate() + n); return r; }
function today() { const t = new Date(); t.setHours(0, 0, 0, 0); return t; }
/** "20 янв" / "ср, 20 января" */
function fmtDate(s, withDow = false) {
  const d = typeof s === 'string' ? parseIso(s) : s;
  const base = `${d.getDate()} ${MONTHS_GEN[d.getMonth()]}`;
  return withDow ? `${DOW_SHORT[d.getDay()]}, ${base}` : base;
}
function fmtRange(a, b) { return `${fmtDate(a, true)} → ${fmtDate(b, true)}`; }
function nightsWord(n) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return 'ночь';
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'ночи';
  return 'ночей';
}
function money(n) { return Number(n).toLocaleString('ru-RU').replace(/,/g, ' ') + ' сом'; }

/** Экранирование, чтобы имя гостя вроде <img onerror=...> не выполнилось (XSS). */
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---------- параметры поиска в адресе страницы ----------
function getParams() { return Object.fromEntries(new URLSearchParams(location.search)); }
function qs(obj) {
  const p = new URLSearchParams();
  Object.entries(obj).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '' && v !== false) p.set(k, v); });
  return p.toString();
}

// ---------- карточка объявления ----------
function cardHtml(card, params) {
  const l = card.listing;
  const link = 'listing.html?' + qs({ id: l.id, checkIn: params.checkIn, checkOut: params.checkOut, guests: params.guests });
  const dates = params.checkIn && params.checkOut && card.total != null
    ? `<span class="pill ok">Свободно ${fmtDate(params.checkIn)} – ${fmtDate(params.checkOut)}</span>
       <span class="total-line">${card.nights} ${nightsWord(card.nights)} = ${money(card.total)}</span>`
    : '<span class="muted small">Выберите даты — покажем итог</span>';
  return `
    <a class="card" href="${link}">
      <div class="card-photo" style="background-image:url('${esc(l.photos[0])}')">
        <span class="badge vip">VIP</span><span class="badge online">⚡ Бронь онлайн</span>
      </div>
      <div class="card-body">
        <div class="price">${l.weekdayPrice.toLocaleString('ru-RU')} KGS</div>
        <div class="muted small">за сутки · выходные ${l.weekendPrice.toLocaleString('ru-RU')}</div>
        <div class="title">${esc(l.title)}</div>
        <div class="row-gap">${dates}</div>
        <div class="card-foot">
          ${l.docsForAccounting ? '<span class="pill blue">📄 Документы для бухгалтерии</span>' : ''}
          <span class="muted small">📍 ${String(l.distanceKm).replace('.', ',')} км до центра · ${l.walkMinutes} мин пешком</span>
        </div>
      </div>
    </a>`;
}

/**
 * Календарь одного месяца. days: Map iso -> {price, busy, weekend}.
 * opts: { year, month, days, start, end, onPick(dateIso) }
 */
function renderMonth(el, opts) {
  const { year, month, days } = opts;
  let html = `<div class="cal-title">${MONTHS[month]} ${year}</div><div class="cal">`;
  html += DOW.map(d => `<div class="dow">${d}</div>`).join('');
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  html += '<div class="day empty"></div>'.repeat(offset);
  const t = today();
  const n = new Date(year, month + 1, 0).getDate();
  for (let i = 1; i <= n; i++) {
    const d = new Date(year, month, i), key = iso(d), info = days.get(key);
    const cls = ['day'];
    if (d < t) cls.push('past');
    else if (info && info.busy) cls.push('busy');
    if (info && info.weekend) cls.push('weekend');
    if (opts.start && key === opts.start) cls.push('selected');
    if (opts.end && key === opts.end) cls.push('selected');
    if (opts.start && opts.end && key > opts.start && key < opts.end) cls.push('inrange');
    const price = info && d >= t ? `<small>${(info.price / 1000).toFixed(1).replace('.0', '').replace('.', ',')}к</small>` : '';
    html += `<div class="${cls.join(' ')}" data-date="${key}">${i}${price}</div>`;
  }
  html += '</div>';
  el.innerHTML = html;
  el.querySelectorAll('.day[data-date]').forEach(c => {
    if (!c.classList.contains('past')) c.addEventListener('click', () => opts.onPick(c.dataset.date));
  });
}

const STATUS_RU = {
  PENDING: 'Ждёт ответа хозяина', CONFIRMED: 'Подтверждена', DECLINED: 'Хозяин отклонил',
  EXPIRED: 'Хозяин не ответил', CANCELLED: 'Вы отменили',
};
function fmtTimer(sec) { const m = Math.floor(sec / 60), s = sec % 60; return `${m}:${String(s).padStart(2, '0')}`; }

/** Шапка в стиле Lalafo — одна на все страницы. */
function renderHeader(active) {
  const h = document.createElement('header');
  h.className = 'topbar';
  h.innerHTML = `
    <div class="wrap topbar-in">
      <a class="logo" href="index.html">lalafo</a>
      <span class="muted small hide-m">Посуточная аренда · прототип HACK BISHKEK</span>
      <nav>
        <a href="index.html" class="${active === 'guest' ? 'on' : ''}">Найти жильё</a>
        <a href="host.html" class="${active === 'host' ? 'on' : ''}">Кабинет хозяина</a>
      </nav>
      <a class="btn-pink hide-m" href="host.html">Разместить объявление</a>
    </div>`;
  document.body.prepend(h);
}
