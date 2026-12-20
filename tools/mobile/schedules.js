// Phone only. Read the channel's existing reports, never poll the appliance here.
function createSchedulePage(){
 const root=$('#timers'),overview=$('#timerOverview'),form=$('#timerForm'),rows=$('#timerRows');
 const dayNames=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
 const presets=all('#timerPresets button'),pad=n=>String(n).padStart(2,'0');
 const demos=new Map();
 let device,ac,scroll,items=[],used=[],before,id,mask,last,pending=0,sequence=0,timeout;
 const active=()=>!root.hidden;
 const modesForUnit=()=>ac?acModes:modes;
 function dayMask(days){return days.reduce((sum,on,i)=>on?sum|(1<<i):sum,0)}
 function daysText(days){
  const n=dayMask(days),preset=presets.find(b=>+b.dataset.mask===n);
  return preset?preset.textContent:dayNames.filter((_,i)=>days[i]).join(', ');
 }
 function summary(s){
  const text=[modesForUnit()[s.mode]];
  if(!s.mode)return 'Выключить';
  if(!ac&&s.mode===1)text.push(flowNames[s.damper?1:2]);
  if((ac&&s.mode!==5)||(!ac&&s.mode!==4))text.push(s.temperature+'°');
  if(ac||s.mode===1)text.push(s.speed?'Скорость\u00a0'+s.speed:'Авто');
  if(s.night)text.push('Ночь');
  if(s.ionizer)text.push('Ионизация');
  if(s.uv)text.push('УФ');
  return text.join(' · ');
 }
 function card(item){
  const clock=pad(item.hour)+':'+pad(item.minute);
  return '<div class="panel timerCard'+(item.enable?'':' muted')+'"><button class="grow" data-edit="'+item.id+'">'+
   '<strong>'+clock+'</strong><b>'+daysText(item.repeat)+'</b>'+
   (item.name?'<div>'+esc(item.name)+'</div>':'')+'<small>'+summary(item.state)+'</small></button>'+
   '<button class="toggle" role="switch" aria-label="'+clock+' '+esc(item.name)+'" aria-checked="'+item.enable+'" data-toggle="'+item.id+'"></button></div>';
 }
 function update(){
  if(!active()||!form.hidden||pending||paused)return;
  const demo=demos.get(device)||[];
  const result=simulated?JSON.stringify({items:demo,used:demo.map(r=>r.id)}):AirBallu.timers(device);
  if(last===result)return;
  last=result;
  const ready=result?.startsWith('{');
  const data=ready?JSON.parse(result):{items:[],used:[]};
  items=data.items.sort((a,b)=>a.hour-b.hour||a.minute-b.minute||a.id-b.id);
  used=data.used;
  $('#timerAdd').disabled=!ready||!!data.full;
  rows.innerHTML=items.map(card).join('')||'<div class="timerEmpty"><span>'+icon('calendar')+'</span>'+
   (ready?(used.length?'Нет доступных расписаний':'Расписаний пока нет'):result==='loading'?'Подключение…':'Нет связи')+'</div>';
  $('#timerHint').textContent=simulated?'Демонстрационный режим':
   !ready?'Ожидаем данные прибора':(used.length!==items.length?'Часть расписаний не поддерживается. ':'')+
   (data.full?'Список заполнен. ':'')+'Расписание хранится на приборе. Укажите местное время прибора.';
 }
 function list(){
  form.hidden=true;overview.hidden=false;
  $('#timerTitle').textContent='Расписание';
  last=null;update();window.scrollTo(0,0);
 }
 function back(){
  if(pending){toast('Ждём подтверждения');return}
  if(!$('#timerConfirm').hidden){confirmDelete(false);return}
  if(!form.hidden){list();return}
  root.hidden=true;$('#detail').hidden=false;repaint();window.scrollTo(0,scroll);
 }
 $('#openTimers').onclick=()=>{
  if(writing||pendingChoice||draft||!current){toast('Подождите');return}
  device=selected;ac=vm.ac;scroll=window.scrollY;
  $('#timerRoom').textContent=current[1]+(ac?' · Сплит':' · Бризер');
  $('#detail').hidden=true;root.hidden=false;list();
 };
 function pick(value){
  mask=value;
  all('#timerDays button').forEach((b,i)=>b.setAttribute('aria-pressed',String(!!(mask&(1<<i)))));
  presets.forEach(b=>b.setAttribute('aria-pressed',String(mask===+b.dataset.mask)));
 }
 $('#timerDays').innerHTML=dayNames.map(d=>'<button>'+d+'</button>').join('');
 all('#timerDays button').forEach((b,i)=>b.onclick=()=>pick(mask^(1<<i)));
 presets.forEach(b=>b.onclick=()=>pick(+b.dataset.mask));
 const field=key=>$('#timer'+key);
 const range=(from,to)=>Array.from({length:to-from+1},(_,i)=>i+from);
 function options(key,values,selectedValue,label=String){
  const el=field(key);el.innerHTML='';
  for(const n of values)el.add(new Option(label(n),String(n)));
  el.value=String(values.includes(selectedValue)?selectedValue:values[0]);
 }
 function modeFields(){
  const m=+field('Mode').value,on=m!==0;
  const show=(key,visible)=>field(key).parentNode.hidden=!visible;
  show('Temp',on&&(ac?m!==5:m!==4));
  show('Speed',on&&(ac||m===1));
  show('Air',!ac&&m===1);
  show('Night',ac&&on);
  for(const k of ['Ion','UV','Music'])show(k,!ac&&on);
  if(ac)options('Speed',range(m===5?1:0,3),+field('Speed').value,v=>v||'Авто');
 }
 field('Mode').onchange=modeFields;
 function confirmDelete(ask){
  field('Confirm').hidden=!ask;
  field('Delete').hidden=ask||!before;
  field('Save').hidden=ask;
  if(ask)field('Confirm').scrollIntoView({block:'nearest'});
 }
 field('Delete').onclick=()=>confirmDelete(true);
 field('Keep').onclick=()=>confirmDelete(false);
 field('Remove').onclick=()=>submit(id,before,null);
 function edit(row){
  before=row?body(row):null;
  if(row)id=row.id;
  else do{id=Math.floor(Math.random()*10000)}while(used.includes(id));
  const now=new Date(Date.now()+3600000);
  const s=row?.state||{mode:2,temperature:ac?22:18,speed:ac?0:3};
  options('Hour',range(0,23),row?row.hour:now.getHours(),pad);
  options('Minute',range(0,59),row?row.minute:0,pad);
  pick(row?dayMask(row.repeat):0);
  field('Name').value=row?.name||'';
  field('Enabled').checked=row?row.enable:true;
  options('Mode',range(0,ac?5:4),s.mode,n=>n?modesForUnit()[n]:'Выключить');
  options('Temp',ac?range(16,32):range(5,25),s.temperature||(ac?22:18),v=>v+' °C');
  options('Air',[0,1],Number(!!s.damper),n=>flowNames[2-n]);
  options('Speed',ac?range(0,3):range(1,8),s.speed,v=>v||'Авто');
  field('Night').checked=!!s.night;field('Ion').checked=!!s.ionizer;field('UV').checked=!!s.uv;
  options('Music',s.amount===1?[0,1,2,3,4,5]:[0,2,3,4,5],s.amount||0,n=>music[n]||'Без изменений');
  modeFields();confirmDelete(false);
  field('Title').textContent=row?'Расписание':'Новое расписание';
  overview.hidden=true;form.hidden=false;window.scrollTo(0,0);
 }
 function body(row){const {id,...value}=row;return value}
 $('#timerAdd').onclick=()=>edit(null);
 rows.onclick=e=>{
  const b=e.target.closest('button');
  if(!b||pending)return;
  const row=items.find(r=>r.id===+(b.dataset.edit??b.dataset.toggle));
  if(!row)return;
  if(b.hasAttribute('data-edit'))edit(row);
  else submit(row.id,body(row),{...body(row),enable:!row.enable});
 };
 field('Save').onclick=()=>{
  const name=field('Name').value.trim(),mode=+field('Mode').value;
  if(new TextEncoder().encode(name).length>64){toast('Сократите название');field('Name').focus();return}
  const state={mode,temperature:+field('Temp').value,speed:+field('Speed').value};
  if(ac)state.night=mode>0&&field('Night').checked;
  else{
   state.damper=mode===1&&field('Air').value==='1';
   state.ionizer=mode>0&&field('Ion').checked;state.uv=mode>0&&field('UV').checked;
   state.amount=mode?+field('Music').value:0;
   if(mode!==1)state.speed=mode===4?9:0;
   if(!mode)state.temperature=0;
  }
  // An edit to the name or time alone must leave hidden device fields intact.
  if(before&&before.state.mode===mode){
   if(!mode)Object.assign(state,before.state);
   if(!ac&&mode!==1)state.damper=before.state.damper;
  }
  submit(id,before,{name,enable:field('Enabled').checked,hour:+field('Hour').value,minute:+field('Minute').value,
   repeat:dayNames.map((_,i)=>!!(mask&(1<<i))),state});
 };
 function submit(slot,old,next){
  if(pending||paused||selected!==device)return;
  if(simulated){
   const keep=items.filter(t=>t.id!==slot);
   if(next)keep.push({...next,id:slot});
   demos.set(device,keep);confirmDelete(false);list();return;
  }
  const serial=++sequence;
  pending=serial;root.setAttribute('aria-busy','true');
  if(!AirBallu.editTimer(device,JSON.stringify({id:slot,before:old,after:next}),serial)){
   window.timerResult(serial,'offline');return;
  }
  timeout=setTimeout(()=>window.timerResult(serial,'unconfirmed'),11000);
 }
 window.timerResult=(serial,error)=>{
  if(serial!==pending)return;
  pending=0;clearTimeout(timeout);root.removeAttribute('aria-busy');
  confirmDelete(false);
  if(!error||error==='stale'||error==='unconfirmed'||!overview.hidden)list();
  if(error)toast(error==='unconfirmed'?'Прибор не подтвердил изменение. Проверьте расписание.':errors[error]||'Нет ответа');
 };
 return {active,update,back};
}
