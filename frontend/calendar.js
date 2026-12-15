// Общий календарь для гостя и хозяина.
// Ночь = дата заезда. Выезд (checkOut) — следующий день после последней ночи.

const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const DOW = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

function iso(d) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
function addDays(d, n) { const r = new Date(d); r.setDate(r.getDate() + n); return r; }
function today() { const t = new Date(); t.setHours(0, 0, 0, 0); return t; }

async function api(path, options = {}) {
  const res = await fetch(window.API_BASE + path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    let text = 'Ошибка ' + res.status;
    try { const j = await res.json(); text = j.message || j.error || text; } catch (_) {}
    throw new Error(text);
  }
  return res.status === 204 ? null : res.json();
}

/**
 * Рисует месяц в контейнер.
 * opts: { year, month, busy:Set<iso>, start:Date|null, end:Date|null, onPick(date) }
 */
function renderMonth(container, opts) {
  container.innerHTML = '';
  DOW.forEach(d => { const el = document.createElement('div'); el.className = 'dow'; el.textContent = d; container.appendChild(el); });

  const first = new Date(opts.year, opts.month, 1);
  const offset = (first.getDay() + 6) % 7; // понедельник = 0
  for (let i = 0; i < offset; i++) { const e = document.createElement('div'); e.className = 'day empty'; container.appendChild(e); }

  const daysInMonth = new Date(opts.year, opts.month + 1, 0).getDate();
  const t = today();
  for (let n = 1; n <= daysInMonth; n++) {
    const d = new Date(opts.year, opts.month, n);
    const key = iso(d);
    const el = document.createElement('div');
    el.className = 'day';
    el.textContent = n;
    const wd = d.getDay();
    if (wd === 5 || wd === 6) el.classList.add('weekend'); // ночи пт и сб дороже
    if (d < t) el.classList.add('past');
    else if (opts.busy.has(key)) el.classList.add('busy');

    if (opts.start && iso(opts.start) === key) el.classList.add('selected');
    if (opts.end && iso(opts.end) === key) el.classList.add('selected');
    if (opts.start && opts.end && d > opts.start && d < opts.end) el.classList.add('inrange');

    if (!el.classList.contains('past')) el.addEventListener('click', () => opts.onPick(d));
    container.appendChild(el);
  }
}
