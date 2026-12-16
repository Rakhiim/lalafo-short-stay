const {code}=getParams();
const url='/api/bookings/'+encodeURIComponent(code)+'/chat';
let room, count=-1, sending=false;
const line=$('line'), thread=$('thread');
const role=host=>host?'Арендодатель':'Гость';
const nameFor=host=>(host?room.hostName:room.guestName)?.trim()||role(host);
function paint(lines){
  if(lines.length<=count)return;
  const follow=count<0 || thread.scrollHeight-thread.clientHeight-thread.scrollTop<60 || sending;
  count=lines.length;
  let last='';
  thread.innerHTML=lines.map(m=>{
    const date=new Date(m.time);
    const day=date.toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'});
    const divider=last===day?'':'<div class="divider">'+day+'</div>';
    last=day;
    const own=room.readOnly?!m.host:m.host===room.host;
    const name=room.readOnly&&m.host?'Прежний арендодатель':nameFor(m.host);
    const author=room.readOnly||name===role(m.host)?name:name+' · '+role(m.host);
    return divider+`<div class="bubble ${own?'self':''}">
      <small>${esc(author)}${own?' · Вы':''}</small>
      <div>${esc(m.text)}</div><time>${date.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})}</time></div>`;
  }).join('')||'<p class="empty-state muted">Здесь можно обсудить время заезда и условия проживания.</p>';
  if(follow)thread.scrollTop=thread.scrollHeight;
}
function canSend(){$('sendLine').disabled=!room||sending||!line.value.trim()}
line.oninput=canSend;
line.onkeydown=e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('write').requestSubmit()}
};
$('write').onsubmit=async e=>{
  e.preventDefault();
  const draft=line.value;
  if(sending||!room||room.readOnly||!draft.trim())return;
  sending=true;canSend();
  try{
    paint(await sendJson(url,{text:draft.trim()}));
    if(line.value===draft)line.value='';
    $('error').textContent='';
    line.focus();
  }catch(err){$('error').textContent=err.message}
  finally{sending=false;canSend()}
};
async function refresh(){
  try{
    if(!room){
      room=await api(url+'/info');
      renderHeader(room.host?'host':'mine');
      const peer=room.readOnly?'История переписки':nameFor(!room.host);
      if(room.readOnly){
        $('write').hidden=true;
        $('role').textContent='Теперь вы владелец этой квартиры. Чат доступен только для чтения.';
      }
      $('peer').textContent=peer;
      document.title=peer+' · Чат по заявке · lalafo';
      $('avatar').textContent=Array.from(peer)[0].toUpperCase();
      if(!room.readOnly)$('role').textContent=peer===role(!room.host)?'Участник бронирования':role(!room.host);
      $('subject').textContent=room.title;
      $('stay').textContent=fmtRange(room.checkIn,room.checkOut);
      $('back').textContent='← К заявке № '+code;
      $('back').href=room.host?route('host',{id:room.listingId,booking:code}):route('status',{code});
      canSend();
    }
    if(!sending){
      paint(await api(url));
      if($('error').dataset.network){$('error').textContent='';delete $('error').dataset.network}
    }
  }catch(e){$('error').textContent=e.message;$('error').dataset.network='1'}
  finally{if(!room?.readOnly||count<0)setTimeout(refresh,2500)}
}
refresh();
