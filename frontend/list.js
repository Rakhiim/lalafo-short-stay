// Список квартир с фильтром «свободно на мои даты». Фильтры хранятся в адресе страницы —
// ссылку можно отправить другу, и он увидит то же самое.
renderHeader('guest');

const p = getParams();
let guests = Number(p.guests || 1);

function fillForm() {
  $('checkIn').min = $('checkOut').min = iso(today());
  $('checkIn').value = p.checkIn || '';
  $('checkOut').value = p.checkOut || '';
  $('guestsLbl').textContent = guests;
  $('maxPrice').value = p.maxPrice || '';
  $('docs').checked = p.docs === 'true';
  $('workspace').checked = p.workspace === 'true';
  $('near').checked = p.maxKm === '2';
  $('sort').value = p.sort || 'price';
}

function apply() {
  const checkIn = $('checkIn').value, checkOut = $('checkOut').value;
  if ((checkIn && !checkOut) || (!checkIn && checkOut)) return alertBox('Выберите и заезд, и выезд');
  if (checkIn && checkOut && checkOut <= checkIn) return alertBox('Выезд должен быть позже заезда');
  location.search = qs({
    checkIn, checkOut, guests: guests > 1 ? guests : '',
    maxPrice: $('maxPrice').value, docs: $('docs').checked, workspace: $('workspace').checked,
    maxKm: $('near').checked ? 2 : '', sort: $('sort').value,
  });
}

function alertBox(text) {
  $('cards').innerHTML = `<div class="msg err">${esc(text)}</div>`;
}

async function load() {
  try {
    const query = qs({
      checkIn: p.checkIn, checkOut: p.checkOut, guests: p.guests, docs: p.docs, workspace: p.workspace,
      maxKm: p.maxKm, maxPrice: p.maxPrice, sort: p.sort || 'price',
    });
    const cards = await api('/api/listings?' + query);
    const hasDates = p.checkIn && p.checkOut;
    $('count').textContent = hasDates
      ? `${cards.length} квартир свободны ${fmtDate(p.checkIn)} – ${fmtDate(p.checkOut)}`
      : `${cards.length} квартир · выберите даты, чтобы увидеть свободные и итог`;
    $('cards').innerHTML = cards.length
      ? cards.map(c => cardHtml(c, { ...p, guests: p.guests })).join('')
      : `<div class="box empty-state"><h2>На эти даты всё занято</h2>
         <p class="muted">Попробуйте другие даты или уберите фильтры</p></div>`;
  } catch (e) { alertBox(e.message); }
}

$('gMinus').onclick = () => { guests = Math.max(1, guests - 1); $('guestsLbl').textContent = guests; };
$('gPlus').onclick = () => { guests = Math.min(8, guests + 1); $('guestsLbl').textContent = guests; };
$('apply').onclick = apply;
$('sort').onchange = apply;
fillForm();
load();
