// Страница объявления: календарь с ценой под каждой датой, выбор дат, итог, переход к заявке.
renderHeader('guest');

const p = getParams();
const st = {
  listing: null,
  checkIn: p.checkIn || null, checkOut: p.checkOut || null,
  view: p.checkIn ? parseIso(p.checkIn) : today(), // первый показанный месяц
  days: new Map(), quote: null,
};
st.view = new Date(st.view.getFullYear(), st.view.getMonth(), 1);

function msg(text, ok) { $('msg').innerHTML = text ? `<div class="msg ${ok ? 'ok' : 'err'}">${esc(text)}</div>` : ''; }

async function init() {
  if (!p.id) { location.href = route('index'); return; }
  const l = st.listing = await api('/api/listings/' + p.id);
  document.title = l.title + ' | Lalafo';
  $('back').href = route('index',{ checkIn: st.checkIn, checkOut: st.checkOut, guests: p.guests });
  $('photos').classList.toggle('single',l.photos.length===1);
  $('photos').innerHTML = l.photos.map(u => `<div style="background-image:url('${esc(u)}')"></div>`).join('');
  $('price').innerHTML = `${l.weekdayPrice.toLocaleString('ru-RU')} сом <span class="muted small">/ сутки · выходные ${l.weekendPrice.toLocaleString('ru-RU')}</span>`;
  $('title').textContent = l.title;
  $('tags').innerHTML = `<span class="pill ok">⚡ Бронь онлайн</span>`
    + (l.docsForAccounting ? '<span class="pill blue">📄 Документы для бухгалтерии</span>' : '')
    + (l.workspace ? '<span class="pill">💻 Рабочее место</span>' : '')
    + `<span class="pill">до ${l.maxGuests} гостей</span>`;
  $('host').innerHTML = `<span class="avatar">${esc(l.hostName.slice(0,1))}</span><div><b>${esc(l.hostName)} · арендодатель</b><div class="small" style="color:var(--green-dark)">✓ Отвечает в течение 1 часа</div></div><span class="muted small">Телефон и адрес — после подтверждения</span>`;
  $('near').innerHTML = `<div>📍 <b>${String(l.distanceKm).replace('.', ',')} км до центра</b><div class="muted small">${l.walkMinutes} мин пешком · ${esc(l.district)}</div></div>`;
  $('amen').innerHTML = l.amenities.map(a => `<li>${esc(a)}</li>`).join('');
  $('sidePrice').textContent = l.weekdayPrice.toLocaleString('ru-RU') + ' сом';
  $('sideSub').textContent = '/ сутки, выходные ' + l.weekendPrice.toLocaleString('ru-RU');
  $('guests').innerHTML = Array.from({ length: l.maxGuests }, (_, i) =>
    `<option value="${i + 1}">${i + 1} ${i === 0 ? 'гость' : (i < 4 ? 'гостя' : 'гостей')}</option>`).join('');
  $('guests').value = Math.min(Number(p.guests || 1), l.maxGuests);
  loadReviews(l.id);
  await loadCalendar();
  if (st.checkIn && st.checkOut) await loadQuote();
}

async function loadCalendar() {
  const from = st.view, to = new Date(from.getFullYear(), from.getMonth() + 2, 1);
  const days = await api(`/api/listings/${p.id}/calendar?from=${iso(from)}&to=${iso(to)}`);
  st.days = new Map(days.map(d => [d.date, d]));
  draw();
}

function draw() {
  const a = st.view, b = new Date(a.getFullYear(), a.getMonth() + 1, 1);
  const opts = { days: st.days, start: st.checkIn, end: st.checkOut, onPick: pick };
  renderMonth($('m1'), { ...opts, year: a.getFullYear(), month: a.getMonth() });
  renderMonth($('m2'), { ...opts, year: b.getFullYear(), month: b.getMonth() });
  $('inLbl').textContent = st.checkIn ? fmtDate(st.checkIn, true) : '—';
  $('outLbl').textContent = st.checkOut ? fmtDate(st.checkOut, true) : '—';
  drawQuote();
}

async function pick(date) {
  msg('');
  const info = st.days.get(date);
  if (!st.checkIn || st.checkOut || date <= st.checkIn) {
    // первый клик — заезд (ночь должна быть свободна)
    if (info && info.busy) return msg('Эта ночь занята — выберите другую дату заезда');
    st.checkIn = date; st.checkOut = null; st.quote = null;
    draw();
  } else {
    st.checkOut = date; // выезд может быть в занятый день: эта ночь не входит в бронь
    await loadQuote();
  }
  history.replaceState(null, '', '?' + qs({ ui:UI, id: p.id, checkIn: st.checkIn, checkOut: st.checkOut, guests: $('guests').value }));
}

async function loadQuote() {
  try {
    st.quote = await api(`/api/listings/${p.id}/quote?checkIn=${st.checkIn}&checkOut=${st.checkOut}`);
    if (!st.quote.available) msg('Часть ночей в этом периоде занята — выберите другие даты');
  } catch (e) { msg(e.message); st.checkOut = null; st.quote = null; }
  draw();
}

function drawQuote() {
  const q = st.quote, btn = $('go');
  if (!q) {
    $('breakdown').innerHTML = st.checkIn ? '<p class="muted small">Теперь выберите дату выезда</p>' : '';
    btn.disabled = true; btn.textContent = 'Выберите даты';
    $('mTotal').textContent = st.checkIn ? 'Заезд ' + fmtDate(st.checkIn) : 'Выберите даты';
    $('mSub').textContent = st.checkIn ? 'теперь дату выезда' : 'в календаре выше';
    $('mGo').disabled = true;
    return;
  }
  // группируем: «2 500 × 2 ночи (будни)», «3 000 × 1 ночь (выходные)»
  const groups = {};
  q.breakdown.forEach(n => {
    const k = n.price + '|' + n.weekend;
    groups[k] = groups[k] || { price: n.price, weekend: n.weekend, count: 0 };
    groups[k].count++;
  });
  $('breakdown').innerHTML = Object.values(groups).map(g =>
    `<div><span>${g.price.toLocaleString('ru-RU')} × ${g.count} ${nightsWord(g.count)} (${g.weekend ? 'пт–сб' : 'будни'})</span><span>${money(g.price * g.count)}</span></div>`
  ).join('') + `<div class="total"><span>Итого за ${q.nights} ${nightsWord(q.nights)}</span><span>${money(q.total)}</span></div>`;
  btn.disabled = !q.available;
  btn.textContent = q.available ? 'Запросить бронь' : 'Даты заняты';
  $('mTotal').textContent = money(q.total);
  $('mSub').textContent = `${q.nights} ${nightsWord(q.nights)} · ${fmtDate(st.checkIn)} – ${fmtDate(st.checkOut)}`;
  $('mGo').disabled = !q.available;
}

$('go').onclick = () => {
  location.href = route('book',{ id: p.id, checkIn: st.checkIn, checkOut: st.checkOut, guests: $('guests').value });
};
$('mGo').onclick = () => $('go').click();
$('guests').onchange = () => history.replaceState(null, '', '?' + qs({ ui:UI, id: p.id, checkIn: st.checkIn, checkOut: st.checkOut, guests: $('guests').value }));
$('prev').onclick = () => {
  const t = today(), min = new Date(t.getFullYear(), t.getMonth(), 1);
  const prev = new Date(st.view.getFullYear(), st.view.getMonth() - 1, 1);
  if (prev >= min) { st.view = prev; loadCalendar(); }
};
$('next').onclick = () => { st.view = new Date(st.view.getFullYear(), st.view.getMonth() + 1, 1); loadCalendar(); };

init().catch(e => msg(e.message));

function reviewStars(score){
  const filled=Math.round(score);
  return `<span class="ratingStars" role="img" aria-label="${score.toFixed(1)} из 5">${'★'.repeat(filled)}<span>${'★'.repeat(5-filled)}</span></span>`;
}
async function loadReviews(id){
  const panel=$('reviews');
  panel.innerHTML='<h2 id="reviewsHeading">Отзывы гостей</h2>';
  try{
    const items=await api('/api/listings/'+id+'/reviews');
    const n=items.length;
    const word=new Intl.PluralRules('ru').select(n);
    const count=n+' '+({one:'отзыв',few:'отзыва',many:'отзывов'}[word]||'отзывов');
    const mean=rows=>rows.reduce((sum,r)=>sum+r.stars,0)/rows.length;
    const avg=n?mean(items):0;
    $('reviewJump').textContent=n?'★ '+avg.toFixed(1)+' · '+count:'Отзывы гостей';
    const topics=[['Чистота','clean'],['Соответствие фото','photo'],['Wi-Fi и рабочее место','wifi','desk'],['Документы для бухгалтерии','docs']];
    const bars=topics.map(([label,...keys])=>{
      const rows=items.filter(r=>keys.some(k=>r.tags.includes(k)));
      const score=rows.length?mean(rows):0;
      return `<div class="reviewMetric" title="Средняя оценка отзывов, в которых гости отметили этот пункт"><span>${label}</span><i><i style="width:${score*20}%"></i></i><b>${score?score.toFixed(1).replace('.',','):'—'}</b></div>`;
    }).join('');
    const cards=items.map(r=>{
      const month=new Intl.DateTimeFormat('ru',{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(r.month+'-01T00:00:00Z')).replace(/\s*г\.$/,'');
      return `<article class="guestReview"><div class="reviewBy"><span class="avatar">${esc(Array.from(r.name)[0].toUpperCase())}</span>
      <div><b>${esc(r.name)}</b><small>${month} · ${r.nights} ${nightsWord(r.nights)}</small></div>${reviewStars(r.stars)}</div>
      <span class="verifiedStay">✓ Бронь подтверждена через Lalafo</span><p>${esc(r.text)}</p></article>`;
    }).join('');
    panel.insertAdjacentHTML('beforeend',`<div class="reviewGrid"><div><div class="reviewScore"><strong>${n?avg.toFixed(1):'—'}</strong>
      <div>${reviewStars(avg)}<small>${count} · только после брони</small></div></div>${bars}</div>
      <div class="reviewInfo"><span aria-hidden="true">ⓘ</span><div>Отзывы оставляют только гости с подтверждённой бронью на Lalafo.<br>Одна бронь — один отзыв.</div></div></div>
      ${cards||'<p class="reviewEmpty">У этой квартиры пока нет отзывов.</p>'}`);
    if(location.hash==='#reviews')panel.scrollIntoView();
  }catch{panel.insertAdjacentHTML('beforeend','<p>Не удалось загрузить отзывы. Обновите страницу.</p>')}
}
