renderHeader('guest');
const map=L.map('map',{minZoom:11,maxZoom:17,maxBounds:[[42.71,74.34],[43.03,74.88]]}).setView([42.854,74.602],12);
const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
  attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
}).addTo(map);
let loaded=false;
tiles.on('tileload',()=>loaded=true);
tiles.on('tileerror',()=>{if(!loaded)$('error').textContent='Подложка карты недоступна. Квартиры можно выбрать из списка.'});
const pins=L.layerGroup().addTo(map);
const colors=['#50df99','#ffda5a','#ff994d','#ff6868'];
const labels=['Ниже рынка','В рынке','Выше рынка','Подозрительно дёшево'];
const initial=getParams();
let catalog=[],points={},cards=[],selection=null,current={},sequence=0,timer,band=null,chosen=null;
const norm=s=>s.toLowerCase().replace(/микрорайон/g,'мкр').replace(/[^а-яёa-z0-9]/g,'');
const point=c=>points[c.listing.id];
const distance=(a,b)=>map.distance(a,b)/1000;
const rate=c=>c.total?Math.round(c.total/c.nights):c.listing.weekdayPrice;

// k ближайших соседей по размеру, вместимости, расположению и удобствам.
function estimate(card){
  const l=card.listing;
  const neighbors=catalog.filter(c=>c.listing.id!==l.id).map(c=>{
    const x=c.listing;
    const d=Math.abs(x.rooms-l.rooms)*5+Math.abs(x.maxGuests-l.maxGuests)+distance(point(c),point(card))*.45+
      Number(x.workspace!==l.workspace)+Number(x.docsForAccounting!==l.docsForAccounting);
    const prices=[];
    if(current.checkOut && current.checkIn)for(let day=parseIso(current.checkIn);day<parseIso(current.checkOut);day=addDays(day,1))
      prices.push([5,6].includes(day.getDay())?x.weekendPrice:x.weekdayPrice);
    return {weight:1/(1+d),price:prices.length?prices.reduce((a,b)=>a+b,0)/prices.length:x.weekdayPrice};
  }).sort((a,b)=>b.weight-a.weight).slice(0,5);
  if(!neighbors.length)return null;
  return Math.round(neighbors.reduce((sum,n)=>sum+n.weight*n.price,0)/neighbors.reduce((sum,n)=>sum+n.weight,0));
}
function classify(c){
  const ratio=rate(c)/(c.fair||rate(c));
  return ratio<.6?3:ratio<.9?0:ratio<=1.1?1:2;
}
function draw(fit=true){

  const filtered=cards.filter(c=>band===null||classify(c)===band);
  $('scale').innerHTML=labels.map((s,i)=>`<button type="button" class="${i===band?'active':''}" data-i="${i}"><i style="background:${colors[i]}"></i>${s}</button>`).join('');
  $('scale').querySelectorAll('button').forEach(b=>b.onclick=()=>{band=band===+b.dataset.i?null:+b.dataset.i;draw()});
  $('count').textContent='Найдено квартир: '+filtered.length;
  $('facets').querySelector('.full').textContent='Показать квартиры';
  $('cards').innerHTML=filtered.length?filtered.map(c=>cardHtml(c,current)).join(''):
    '<div class="box"><h2>Квартир не найдено</h2>Попробуйте соседний район или другие даты. <a href="'+route("index")+'">Сбросить фильтры</a></div>';
  const positions=filtered.map(point);
  if ($('map').closest('.geo').hidden) return;
  fitting=true;
  if(selection)positions.push([selection.lat,selection.lon]);
  if(fit)$('cards').scrollTop=0;
  if(fit && positions.length)map.fitBounds(positions,{padding:[45,38],maxZoom:selection?15:14,animate:false});
  else if(fit)map.setView([42.854,74.602],12);
  fitting=false;
  pins.clearLayers();
  if(selection)L.circle([selection.lat,selection.lon],{radius:selection.building?1500:2500,color:'#48c6ff',weight:2,fillOpacity:.10}).addTo(pins);

  const groups=new Map();
  filtered.forEach((c,index)=>{
    const pos=point(c),l=c.listing,i=classify(c);
    const row=$('cards').children[index];
    row.querySelector('.card-body').insertAdjacentHTML('beforeend',`<div class="tagline"><i style="background:${colors[i]}"></i>${labels[i]} · ${esc(l.district)}</div>`);
    const pixel=map.latLngToLayerPoint(pos);
    const key=Array.from(groups.keys()).find(k=>Math.abs(k.x-pixel.x)<80 && Math.abs(k.y-pixel.y)<42)||pixel;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push({c,row});
  });
  for(const group of groups.values()){
    group.sort((a,b)=>rate(a.c)-rate(b.c));
    const {c,row}=group[0],idx=classify(c);
    const html=`<span class="pin" style="background:${colors[idx]}">${group.length>1?'от ':''}${rate(c)}${group.length>1?' ×'+group.length:''}</span>`;
    const m=L.marker(point(c),{icon:L.divIcon({className:'priceIcon',html,iconSize:[58,38]}),title:labels[idx]+' · '+money(rate(c))}).addTo(pins);
    m.bindPopup(group.map(({c,row})=>`<a class="popup" href="${esc(row.href)}"><img src="${esc(c.listing.photos[0])}" alt="">
      <b>${esc(c.listing.title)}</b><br>${money(rate(c))} / ночь · ${labels[classify(c)]}<br>${c.fair?'Оценка '+money(c.fair):''} · Открыть →</a>`).join(''),{maxHeight:260});
    group.forEach(({row})=>{
      row.onmouseenter=()=>{m.setZIndexOffset(1000);m.getElement()?.classList.add('hot')};
      row.onmouseleave=()=>{m.setZIndexOffset(0);m.getElement()?.classList.remove('hot')};
    });
    m.on('click',()=>{chosen?.classList.remove('chosen');chosen=row;row.classList.add('chosen');
});
  }
}
let fitting=false;
map.on('zoomend',()=>{if(!fitting && cards.length)draw(false)});
async function search(){
  const seq=++sequence;
  clearTimeout(timer);
  $('places').replaceChildren();$('error').textContent='';
  const checkIn=$('checkIn').value,checkOut=$('checkOut').value;
  if(!!checkIn!==!!checkOut||checkIn&&checkOut<=checkIn){$('error').textContent='Выберите заезд и более поздний выезд';return}
  if(+$('minPrice').value>+$('maxPrice').value && $('maxPrice').value){$('error').textContent='Минимальная цена выше максимальной';return}
  const q=$('q').value.trim();
  const params={checkIn,checkOut,guests:$('guests').value,minPrice:$('minPrice').value,maxPrice:$('maxPrice').value,
    docs:$('docs').checked,workspace:$('workspace').checked,maxKm:$('near').checked?2:'',
    onlyAvailable:String($('free').checked),sort:$('sort').value};
  try{
    let result=await api('/api/listings?'+qs(params));
    if(seq!==sequence)return;
    if(q&&!selection){
      const matches=result.filter(c=>norm(c.listing.district).includes(norm(q))||norm(c.listing.title).includes(norm(q)));
      if(matches.length && (!/\d+\s*$/.test(q)||matches.some(c=>norm(c.listing.district)===norm(q))))result=matches;
      else{
        const data=await api('/api/places?q='+encodeURIComponent(q));
        if(seq!==sequence)return;
        selection=data.items[0]||null;
        if(!selection)result=matches;
        else $('q').value=selection.name;
      }
    }
    if(selection){
      if(result.some(c=>!point(c)))points=await api("/api/points");
      const origin=[selection.lat,selection.lon];
      result=result.filter(c=>distance(point(c),origin)<=(selection.building?1.5:2.5));
    }
    if(result.some(c=>!point(c))){
      [catalog,points]=await Promise.all([api('/api/listings'),api('/api/points')]);
      if(seq!==sequence)return;
    }
    current=params;
    cards=result;
    cards.forEach(c=>c.fair=estimate(c));
    history.replaceState(null,'','?'+qs({...params,q,ui:UI}));
    if(q && !mapManuallyClosed) setMap(true);
    else draw();
  }catch(e){if(seq===sequence)$('error').textContent=e.message}
}
function suggest(value,place){
  const b=document.createElement('button');
  b.type='button';b.textContent=value;
  b.onclick=()=>{selection=place;$('q').value=value;search()};
  $('places').append(b);
}
$('q').oninput=()=>{
  mapManuallyClosed=false;selection=null;clearTimeout(timer);
  const seq=++sequence,q=$('q').value.trim();
  $('places').replaceChildren();
  if(!q){search();return}
  for(const d of new Set(catalog.map(c=>c.listing.district)))if(norm(d).includes(norm(q)))suggest(d,null);
  if(q.length<2)return;
  timer=setTimeout(async()=>{
    try{
      const data=await api('/api/places?q='+encodeURIComponent(q));
      if(seq===sequence)data.items.slice(0,5).forEach(p=>suggest(p.name,p));
    }catch(e){if(seq===sequence)$('error').textContent=e.message}
  },400);
};
let mapManuallyClosed=false;
function setMap(open){
  if(!open)band=null;
  $('map').closest('.geo').hidden=!open;
  $('mapToggle').setAttribute('aria-pressed',String(open));
  $('mapToggle').querySelector('span').textContent=open?'Скрыть карту':'На карте';
  if(open) map.invalidateSize({pan:false});
  draw();
}
$('mapToggle').onclick=()=>{
  mapManuallyClosed=!$('map').closest('.geo').hidden;
  setMap(!mapManuallyClosed);
};
function toggleFilters(show){
  $('facets').classList.toggle('expanded',show);
  $('filterToggle').setAttribute('aria-expanded',String(show));
  $('filterToggle').textContent=show?'Закрыть фильтры':'Фильтры';
}
$('filterToggle').onclick=()=>toggleFilters(!$('facets').classList.contains('expanded'));
$('less').onclick=()=>{$('guests').stepDown();search()};
$('more').onclick=()=>{$('guests').stepUp();search()};
$('filters').onsubmit=e=>{e.preventDefault();toggleFilters(false);search()};
for(const key of ['docs','workspace','near','free','guests','maxPrice','minPrice','checkOut']){
  $(key).onchange=()=>{if($('filters').checkValidity())search()};
}
$('filters').addEventListener('invalid',()=>toggleFilters(true),true);
$('sort').onchange=search;
$('checkIn').min=$('checkOut').min=iso(today());
$('checkIn').onchange=()=>{if($('checkIn').value)$('checkOut').min=iso(addDays(parseIso($('checkIn').value),1))};
for(const k of ['q','checkIn','checkOut','guests','minPrice','maxPrice','sort'])if(initial[k])$(k).value=initial[k];
for(const k of ['docs','workspace'])$(k).checked=initial[k]==='true';
$('near').checked=initial.maxKm==='2';$('free').checked=initial.onlyAvailable!=='false';
Promise.all([api('/api/listings'),api('/api/points')]).then(data=>{
  [catalog,points]=data;search();
}).catch(e=>$('error').textContent=e.message);
