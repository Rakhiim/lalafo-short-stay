// Статус заявки: ждёт (таймер) → подтверждено / отклонено / истекло / отменено.
// Страница сама опрашивает сервер каждые 3 секунды — гостю не нужно обновлять.
renderHeader('guest');
const code = getParams().code;
let data = null, poll = null, tick = null, similarShown = false;

async function load() {
  try {
    data = await api('/api/bookings/' + encodeURIComponent(code));
    draw();
    if (data.status !== 'PENDING') { clearInterval(poll); clearInterval(tick); }
    if ((data.status === 'DECLINED' || data.status === 'EXPIRED' || data.status === 'CANCELLED') && !similarShown) showSimilar();
  } catch (e) {
    $('card').innerHTML = `<div class="msg err">${esc(e.message)}</div><p><a class="btn" href="index.html">К поиску</a></p>`;
    clearInterval(poll); clearInterval(tick);
  }
}

function summary() {
  const b = data.booking, l = data.listing.listing;
  return `<div class="summary">
    <div class="row-gap" style="margin:0 0 8px"><div class="card-photo" style="width:64px;min-height:64px;border-radius:10px;background-image:url('${esc(l.photos[0])}')"></div>
      <div><b>${esc(l.title)}</b><div class="muted small">Хозяин: ${esc(l.hostName)}</div><b>${money(b.totalPrice)}</b></div></div>
    <div class="line"><span>Заявка</span><b>№ ${esc(b.id)}</b></div>
    <div class="line"><span>Даты</span><b>${fmtDate(b.checkIn)} → ${fmtDate(b.checkOut)}</b></div>
    <div class="line"><span>Ночей</span><b>${b.nights}</b></div>
    <div class="line"><span>Гости</span><b>${b.guests}</b></div>
    <div class="line"><span>Оплата</span><b>при заселении</b></div>
    ${b.needDocs ? '<span class="pill blue">📄 Документы для бухгалтерии</span>' : ''}
    ${data.address ? `<div class="line" style="margin-top:8px"><span>📍 Адрес</span><b>${esc(data.address)}</b></div>
      <div class="line"><span>📞 Хозяин</span><b>${esc(data.hostPhone)}</b></div>` : ''}
  </div>`;
}

function draw() {
  const s = data.status, b = data.booking;
  const back = `<a class="btn ghost" href="listing.html?${qs({ id: b.listingId })}">К объявлению</a>`;
  const views = {
    PENDING: () => `
      <div class="status-icon st-pending">⏱</div><h1>Запрос отправлен</h1>
      <p class="muted">Хозяин получил заявку. Мы пришлём уведомление, как только он ответит.</p>
      <div class="banner pending"><div><b>Хозяин ответит в течение часа</b><div class="muted small">Если не ответит — даты освободятся, покажем похожие</div></div>
        <div class="timer" id="timer">${fmtTimer(data.secondsLeft)}</div></div>
      ${summary()}
      <div class="actions"><button class="ghost-pink" id="cancel">Отменить запрос</button></div>`,
    CONFIRMED: () => `
      <div class="status-icon st-ok">✓</div><h1>Бронь подтверждена!</h1>
      <p class="muted">${esc(data.listing.listing.hostName)} ждёт вас ${fmtDate(b.checkIn)} после 14:00</p>
      <div class="banner ok"><b>✓ Даты закрыты за вами</b></div>
      ${summary()}
      <div class="actions"><a class="btn pink" href="tel:${esc((data.hostPhone || '').replace(/\s/g, ''))}">Позвонить</a>${back}</div>`,
    DECLINED: () => `
      <div class="status-icon st-bad">✕</div><h1>Хозяин отклонил запрос</h1>
      <p class="muted">Даты освобождены. Ниже — похожие квартиры, свободные на ваши даты.</p>${summary()}`,
    EXPIRED: () => `
      <div class="status-icon st-bad">!</div><h1>Хозяин не ответил</h1>
      <p class="muted">Прошёл час без ответа — даты освобождены. Ниже — похожие квартиры, свободные на ваши даты.</p>${summary()}`,
    CANCELLED: () => `
      <div class="status-icon st-bad">✕</div><h1>Вы отменили запрос</h1>${summary()}
      <div class="actions">${back}</div>`,
  };
  $('card').innerHTML = views[s]();
  if (s === 'PENDING') $('cancel').onclick = cancel;
}

async function cancel() {
  try { await api(`/api/bookings/${code}/cancel`, { method: 'POST' }); load(); }
  catch (e) { alert(e.message); }
}

async function showSimilar() {
  similarShown = true;
  const b = data.booking;
  const cards = await api(`/api/bookings/${code}/similar`);
  $('similarTitle').textContent = `Свободны на ${fmtDate(b.checkIn)} – ${fmtDate(b.checkOut)} — похожие рядом`;
  $('similar').innerHTML = cards.length
    ? cards.map(c => cardHtml(c, { checkIn: b.checkIn, checkOut: b.checkOut, guests: b.guests })).join('')
    : '<p class="muted">Похожих свободных пока нет — попробуйте другие даты.</p>';
  $('similarBox').style.display = 'block';
}

if (!code) location.href = 'index.html';
load();
poll = setInterval(load, 3000);
tick = setInterval(() => {   // плавный таймер между запросами
  if (data && data.status === 'PENDING' && data.secondsLeft > 0) {
    data.secondsLeft--; const t = $('timer'); if (t) t.textContent = fmtTimer(data.secondsLeft);
  }
}, 1000);
