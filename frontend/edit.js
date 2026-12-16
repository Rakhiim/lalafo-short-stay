renderHeader('host');
const id=Number(getParams().id)||null;
const fields=['title','district','rooms','maxGuests','weekdayPrice','weekendPrice','details','photo'];
let selection=null,timer;
async function init(){
  if(!id)return;
  $('save').disabled=true;
  const entry=(await api('/api/host/listings')).find(a=>a.listing.id===id);
  if(!entry)throw Error('Объявление недоступно');
  const l=entry.listing;
  document.querySelector('h1').textContent='Редактировать объявление';
  for(const key of fields)$(key).value=l[key]??'';
  if(l.photos[0].startsWith('https://'))$('photo').value=l.photos[0];
  for(const key of ['workspace','docsForAccounting'])$(key).checked=l[key];
  selection=entry.home.place;
  $('address').value=selection?.name||'';
  $('details').value=entry.home.details;
  $('save').textContent='Сохранить изменения';
  $('save').disabled=false;
}
$('address').oninput=()=>{
  selection=null;
  clearTimeout(timer);
  $('places').replaceChildren();
  const q=$('address').value.trim();
  $('hint').textContent='Введите улицу и номер дома';
  if(q.length<2)return;
  timer=setTimeout(async()=>{
    try{
      const data=await api('/api/places?buildings=true&q='+encodeURIComponent(q));
      if(q!==$('address').value.trim()||selection)return;
      $('hint').textContent=(data.connected?'2ГИС':'Демоадреса')+' · '+(data.items.length?'Выберите дом':'Дом не найден, уточните запрос');
      for(const p of data.items){
        const b=document.createElement('button');
        b.type='button';b.textContent=p.name;
        b.onclick=()=>{selection=p;$('address').value=p.name;$('places').replaceChildren();$('hint').textContent='✓ Дом выбран'};
        $('places').append(b);
      }
    }catch(e){$('hint').textContent=e.message}
  },400);
};
$('editor').onsubmit=async e=>{
  e.preventDefault();
  if(!selection){$('error').textContent='Выберите точный адрес дома из списка';$('address').focus();return}
  $('save').disabled=true;
  try{
    const body={id,placeId:selection.id,workspace:$('workspace').checked,docsForAccounting:$('docsForAccounting').checked};
    for(const k of fields)body[k]=$(k).type==='number'?+$(k).value:$(k).value;
    const l=await sendJson('/api/host/listings',body);
    location.href=route('host',{id:l.id});
  }catch(e){$('error').textContent=e.message;$('save').disabled=false}
};
init().catch(e=>$('error').textContent=e.message);
