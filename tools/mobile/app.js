// Phone-specific layout. Reuse the watch controller for commands, gestures and reports.
const $=q=>document.querySelector(q), all=q=>[...document.querySelectorAll(q)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const paths={
 calendar:'M6 4h12q3 0 3 3v11q0 3-3 3H6q-3 0-3-3V7q0-3 3-3 M7 2v4 M17 2v4 M3 9h18 M8 14l3 3 5-5',
 plus:'M4 12h16 M12 4v16',
 house:'M3 10L12 3 21 10V20Q21 21 20 21H15V14H9V21H4Q3 21 3 20Z', 
 sync:'M20 5v5h-5 M4 19v-5h5 M19.7 10a8 8 0 0 0-15-2 M4.3 14a8 8 0 0 0 15 2',
 back:'M20 12H4m7-7-7 7 7 7',right:'M9 5l7 7-7 7',
 sliders:'M3 7h3m5 0h10M3 17h10m5 0h3 M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0 M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0',
 grid:'M4 3h6v7H3V4z M14 3h6l1 1v6h-7z M3 14h7v7H4l-1-1z M14 14h7v6l-1 1h-6z',
 update:'M5 10v10h15V4H10 M14 2h8v8 M22 2 11 13',
 intensity:'M4 20v-4m5 4v-8m6 8V8m5 12V4',
 nightSpeed:'M15 5a7 7 0 1 1-10 9A7 7 0 0 0 15 5z M3 5h6M3 9h4'
};
const icon=k=>'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>';
all('[data-icon]').forEach(n=>n.innerHTML=icon(n.dataset.icon));
const img=k=>'<img alt="" src="'+assets[art+k+'.png']+'">';
const ink=(k,v)=>({'#00b377':'#47dfa1','#eb933d':'#ffb553','#e64548':'#ff626f'})[quality(k,v)]||gray;
let frame=0,noticeTimer,tab=0,screenKey='',dataKey='',chartKey='',sourceInfo='',acChart=null;
let routeLabel='Поиск',paused=false,roomTemp=-1000,resuming=0;
const lastShown=new Map();
let stopped=!simulated&&AirBallu.stopped?.();
let startIndex=simulated?-1:AirBallu.roomIndex(),roomDrag=null,ignoreTap=0;
const vm=Object.assign({},controller,controller.data);
const timerPage=createSchedulePage();
const turboClock=$('#turboClock');
let turboUntil=0,turboTimer;
// Update just this label locally. Never wake the bridge to tick the clock.
function setTurbo(seconds){
 clearTimeout(turboTimer);
 if(paused||!Number.isInteger(seconds)||seconds<0||seconds>900){
  turboUntil=0;turboClock.hidden=true;return;
 }
 turboUntil=Date.now()+seconds*1000;
 tickTurbo();
}
function tickTurbo(){
 const ms=turboUntil-Date.now(),left=Math.max(0,Math.ceil(ms/1000));
 turboClock.textContent=String(Math.floor(left/60)).padStart(2,'0')+':'+String(left%60).padStart(2,'0');
 if(left)turboTimer=setTimeout(tickTurbo,ms-(left-1)*1000);
}
function repaint(){if(!frame)frame=requestAnimationFrame(paint)}
function toast(msg){
 const t=$('#toast');t.hidden=false;t.textContent=msg;
 clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{t.hidden=true},2600);
}
function native(action){
 if(typeof AirBallu!=='undefined'&&AirBallu.navigate)AirBallu.navigate(action);
 else if(action==='options')catalogScreen();
 else if(action==='close')toast('Демонстрационный режим');
}
vm.rotateTemps=()=>{}; // The larger screen can show both readings at once.
vm.render=function(){controller.render.call(this);repaint()};
vm.ask=function(q){
 if(paused)return;
 if(selected){
  q.f=1;
  if(q.op==='get'&&(!until||!cached||Date.now()>=until||q.j===2)){
   q.h=1;delete q.c;
  }
 }
 controller.ask.call(this,q);
};
vm.schedule=function(c,ms){
 if(paused||stopped)return;
 const waiting=selected?current?.[2]<0:rows.concat(other).some(r=>r[2]<0);
 controller.schedule.call(this,c,waiting?Math.min(ms,1400):ms);
};
vm.receive=function(raw){
 let a;try{a=JSON.parse(raw)}catch(e){return}
 if(!a||a.id!==ticket||a.v!==1)return;
 finishPull();
 if(a.link)routeLabel=a.link;
 if(timerPage.active())timerPage.update();
 if(a.u&&a.u===selected&&Number.isFinite(a.roomTemp))roomTemp=a.roomTemp;
 // A sleeping LAN needs a short time to send its first complete reports.
 // Keep the frame visible and block edits until an authoritative sample arrives.
 if(resuming>Date.now()&&current&&a.u===selected&&!writing&&a.r?.length){
  const next=a.r[0];
  if(next[2]<0||next[2]>0&&(next[3]<0&&current[3]>=0||next[4]<0&&current[4]>0)){
   vm.dropRead();writable=false;vm.status='Подключение…';vm.schedule(0,600);repaint();return;
  }
  resuming=0;
 }
 if(a.u&&a.u===selected&&Array.isArray(a.f))extras=a.f;
 if(a.u&&a.u===selected&&a.info!==undefined)sourceInfo=a.info;
 if(a.u&&a.u===selected&&a.acChart){acChart=a.acChart;until=Date.now()+300000;cached=[]}
 if(a.u&&a.u===selected&&vm.ac&&!acChart&&simulated){cached=[];until=Date.now()+300000}
 controller.receive.call(this,a);
 if(a.u&&a.u===selected&&!vm.ac&&a.r?.length)setTurbo(current?.[2]===4?a.turbo:-1);
 if(a.e)toast(errors[a.e]||'Нет ответа');
 if(vm.ac&&extras[11]>0&&a.u===selected)vm.status='Ошибка · '+extras[11];
 if(startIndex>=0&&this.rooms.length){
  const first=this.rooms[startIndex];startIndex=-1;
  if(first)this.open(first.id);
 }
 if(!a.n)repaint();
};
vm.note=function(msg,color,keep){
 controller.note.call(this,msg,color,keep);repaint();
 if(!keep)setTimeout(repaint,2350);
};
vm.fail=function(msg){
 finishPull();
 if(!simulated&&online&&rows.length){
  writing=false;writable=false;this.dropRead();this.render();this.schedule(0,1300);
 }else controller.fail.call(this,msg);
 toast(msg);repaint();
};
vm.chart=function(index){if(!this.ac){tab=index===7?2:0;renderPlot();$('#graph').scrollIntoView({behavior:'smooth'})}};
vm.swipe=function(e){if(e.direction==='right')goBack()};
function goBack(){
 if(selected||!$('.shade').hidden||!$('#models').hidden)native('stepBack');
 if(!$('.shade').hidden){dismiss();return}
 if(timerPage.active()){timerPage.back();return}
 if(!$('#models').hidden){$('#models').hidden=true;$('#home').hidden=false;window.scrollTo(0,0);repaint();return}
 if(!selected){native('close');return}
 if(writing){toast('Ждём подтверждения');return}
 if(draft)vm.cancel();
 setTurbo();
 clearTimeout(choiceTimer);pendingChoice=null;
 if(!simulated&&AirBallu.navigate&&AirBallu.roomIndex()>=0){native('close');return}
 vm.back();shownHistory=acChart=null;roomTemp=-1000;sourceInfo='';tab=0;
}
window.airBack=goBack;
all('.back').forEach(n=>n.onclick=goBack);
$('.gear').onclick=()=>native('options');
$('#vendor').onclick=()=>native(vm.ac?'hommyn':'firmware/'+selected);
function manualRefresh(){
 if(stopped){native('connect');return}
 if(!simulated)native('refresh');
 vm.dropRead();vm.refresh();
}
const canRefresh=()=>!paused&&!writing&&!pendingChoice&&!draft;
$('#detail .refresh').onclick=e=>{
 if(!canRefresh())return;
 manualRefresh();
 e.currentTarget.animate?.([{transform:'rotate(0)'},{transform:'rotate(360deg)'}],{duration:420});
};
const home=$('#home'),spinner=$('#pullRefresh'),pullThreshold=76;
let pull=null,pullTimer,pullStarted=0;
function resetPull(){
 clearTimeout(pullTimer);
 if(pull?.dy)repaint();
 pull=null;pullStarted=0;
 spinner.className='';
 spinner.setAttribute('aria-hidden','true');
}
function finishPull(){
 if(!pullStarted)return;
 clearTimeout(pullTimer);
 pullTimer=setTimeout(resetPull,Math.max(0,420-(performance.now()-pullStarted)));
}
function atListTop(){
 return !home.hidden&&!selected&&scrollY<=0&&$('.shade').hidden&&canRefresh();
}
home.addEventListener('touchstart',e=>{
 if(pull)resetPull();
 if(pullStarted||e.touches.length!==1||!atListTop())return;
 const p=e.touches[0];
 pull={x:p.clientX,y:p.clientY,dy:0};
},{passive:true});
home.addEventListener('touchmove',e=>{
 if(!pull)return;
 if(roomDrag?.ready||e.defaultPrevented||!e.cancelable||e.touches.length!==1||!atListTop())return resetPull();
 const p=e.touches[0],dy=p.clientY-pull.y,dx=Math.abs(p.clientX-pull.x);
 if(!pull.dy&&Math.max(dx,Math.abs(dy))<=8)return;
 if(dy<=dx)return resetPull();
 e.preventDefault();
 pull.dy=dy;
 const progress=Math.min(1,dy/pullThreshold);
 const extra=Math.min(12,Math.max(0,dy-pullThreshold)*.15);
 spinner.className=progress===1?'pulling ready':'pulling';
 spinner.style.setProperty('--offset',(-48+64*progress+extra)+'px');
 spinner.firstElementChild.style.transform='rotate('+progress*270+'deg)';
},{passive:false});
home.addEventListener('touchcancel',()=>{if(pull)resetPull()});
home.addEventListener('touchend',()=>{
 if(!pull)return;
 const ready=pull.dy>=pullThreshold&&atListTop();
 resetPull();
 if(!ready)return;
 pullStarted=performance.now();
 spinner.className='busy';
 spinner.firstElementChild.style.transform='';
 spinner.setAttribute('aria-hidden','false');
 pullTimer=setTimeout(resetPull,10000);
 manualRefresh();
});
window.airConnected=live=>{
 finishPull();
 stopped=!live;
 if(!live)writable=false;
 if(timerPage.active())timerPage.update();
 window.airRefresh();repaint();
};
window.airRefresh=()=>{if(!writing&&!draft&&!pendingChoice){vm.dropRead();vm.ask({op:'get'})}};
window.airPause=()=>{
 if(paused)return;
 resetPull();
 paused=true;writable=false;clearTimeout(poll);clearTimeout(noteTimer);clearTimeout(choiceTimer);
 setTurbo();
 pendingChoice=null;drag=draft=null;gesture=null;cleanupDrag();vm.dropRead();
};
window.airResume=()=>{
 if(!paused)return;
 paused=false;resuming=Date.now()+6500;
 if(timerPage.active())timerPage.update();
 if(!writing){vm.render();window.airRefresh()}
};
const featureNames={ions:'Ионизация',sun:'УФ',music:'Мелодия',moon:'Ночной',turbo:'Турбо',
 leaf:'Экономия',shield:'Защита от грибка',quiet:'Тихий режим',swingBoth:'Обе оси',swingH:'Влево-вправо',swingV:'Вверх-вниз'};
function cardValue(r,ac,live){
 if(r[2]<=0)return '';
 if(ac)return r[4]>0?r[4]+'°<small>Цель</small>':'–';
 const temp=Number.isFinite(r[15])&&r[15]!==-1000?Math.round(r[15]/10)+'°':'–';
 const ppm=Number.isInteger(r[5])&&r[5]>0&&r[5]<65535?r[5]:null;
 const color=live&&ppm?ink(0,ppm):'var(--muted)';
 const reading=ppm?ppm+' ppm':'–';
 return temp+'<small class="co2" role="img" aria-label="CO₂ '+reading+'" style="color:'+color+'">'+reading+'</small>';
}
function card(r,ac){
 const live=r[2]>=0,known=lastShown.get(r[0]);
 if(live){
  if(known&&r[2]>0&&known[2]>0&&(r[3]<0||(ac?r[4]<0:r[15]===-1000))){
   r=r.slice();
   if(r[3]<0)r[3]=known[3];
   if(ac&&r[4]<0)r[4]=known[4];
   if(!ac&&r[15]===-1000)r[15]=known[15];
  }
  lastShown.set(r[0],r);
 }else if(known)r=known;
 const on=r[2]>0,mode=r[2],state=indicators(r,ac);
 const desc=!live?(known?'Ранее':'Нет связи'):ac?acModes[mode]:modes[mode];
 const marks=state.extra,active=live&&on,compact=active&&marks.length+(state.direction?1:0)>3;
 const path=!ac&&r[7]>=0?(mode<=2?' · ':' ')+(r[7]?'рециркуляция':'с улицы'):'';
 const spoken=active?[state.fan,desc+path,...marks.map(k=>featureNames[k])].join(' '):desc;
 const speed=on?'<span class="fan">'+state.fan+img('fan')+'</span><i></i>':'';
 const status=active?img(state.icon)+(state.direction?img(state.direction):'')+marks.map(img).join('')
  :'<span class="flow">'+esc(desc)+'</span>';
 return '<button class="room '+(on&&live?'':'off ')+(ac?'split':'')+'" data-id="'+esc(r[0])+'" data-ac="'+Number(ac)+'">'+
 '<div class="devices"><svg class="product"><use href="#'+(ac?'split':'asp')+'"/></svg><div class="value">'+
 cardValue(r,ac,live)+'</div></div><div class="name">'+esc(grouped?(ac?'Сплит':'Бризер'):r[1])+'</div>'+
 '<div class="state'+(compact?' compact':'')+'" role="img" aria-label="'+esc(spoken)+'">'+speed+status+'</div></button>';
}
function group(data,ac){
 if(!data.length)return '';
 const running=data.filter(r=>r[2]>0).length;
 return '<div class="sect"><h3 class="heading">'+(ac?'Сплиты':'Бризеры')+'</h3><span>Включено '+running+' из '+data.length+'</span></div><div class="grid">'+data.map(r=>card(r,ac)).join('')+'</div>';
}
let grouped=!!window.AirBallu?.grouped?.();
// Native RoomOrder owns group membership and order. The demo has no Java bridge.
function roomGroups(br,ac){
 if(!simulated&&window.AirBallu?.order)return JSON.parse(AirBallu.order());
 const groups=new Map();
 for(const r of br.concat(ac)){
  if(!groups.has(r[1]))groups.set(r[1],[]);
  groups.get(r[1]).push(r[0]);
 }
 return [...groups.values()];
}
function groupedRooms(br,ac,groups){
 const rowsById=new Map(),seen=new Set();
 for(const [list,kind] of [[br,false],[ac,true]])for(const item of list)rowsById.set(item[0],[item,kind]);
 const render=ids=>{
  const items=ids.map(id=>rowsById.get(id)).filter(Boolean);
  if(!items.length)return '';
  ids.forEach(id=>seen.add(id));
  const title=items[0][0][1];
  items.sort((a,b)=>a[1]-b[1]);
  return '<div class="sect"><h3 class="heading">'+esc(title)+'</h3></div><div class="grid">'+items.map(([r,k])=>card(r,k)).join('')+'</div>';
 };
 let result=groups.map(render).join('');
 for(const id of rowsById.keys())if(!seen.has(id))result+=render([id]);
 return result;
}
function groupingButton(){
 const button=$('#grouping');
 const action=grouped?'Группировать по типу':'Группировать по комнате';
 button.innerHTML=icon(grouped?'grid':'house');button.title=action;
 button.setAttribute('aria-label',action);button.setAttribute('aria-pressed',String(grouped));
}
$('#grouping').onclick=()=>{
 grouped=!grouped;window.AirBallu?.setGrouped?.(grouped);
 dataKey='';groupingButton();renderHome();
};
groupingButton();
function renderHome(){
 if(roomDrag||pull?.dy)return;
 const br=vm.ac?other:rows,air=vm.ac?rows:other;
 const allRows=br.concat(air),total=allRows.length,live=allRows.filter(r=>r[2]>=0).length;
 $('#connection').innerHTML='<i class="dot" style="background:'+(live?'var(--ice)':'var(--hot)')+'"></i>'+
 (stopped?'Сохранено · ':simulated?'Демо · ':esc(routeLabel)+' · ')+(total?(stopped?String(total):live+' из '+total+' на связи'):esc(vm.info||'Подключение…'));
 const groups=grouped?roomGroups(br,air):null;
 const key=JSON.stringify([br,air,groups]);
 if(key!==dataKey){dataKey=key;$('#sections').innerHTML=grouped?groupedRooms(br,air,groups):group(br,false)+group(air,true)}
 $('.brand').hidden=true;
}
$('#sections').onclick=e=>{
 const b=e.target.closest('.room');
 if(!b||roomDrag||Date.now()<ignoreTap)return;
 if(stopped){native('connect');return}
 if(vm.ac!==!!+b.dataset.ac)vm.otherList();
 vm.open(b.dataset.id);
};
function cleanupDrag(){
 if(roomDrag){clearTimeout(roomDrag.delay);roomDrag=null}
 all('.moving,.destination').forEach(n=>n.classList.remove('moving','destination'));repaint();
}
$('#sections').addEventListener('touchstart',e=>{
 cleanupDrag();const b=e.target.closest('.room');
 if(!b||e.touches.length!==1)return;
 const p=e.touches[0],d=roomDrag={b,x:p.clientX,y:p.clientY};
 d.delay=setTimeout(()=>{d.ready=true;b.classList.add('moving')},390);
},{passive:true});
$('#sections').addEventListener('touchmove',e=>{
 const d=roomDrag;if(!d)return;
 const p=e.touches[0];
 if(!d.ready){if(Math.hypot(p.clientX-d.x,p.clientY-d.y)>8)cleanupDrag();return}
 e.preventDefault();
 const b=document.elementFromPoint(p.clientX,p.clientY)?.closest('.room');
 if(d.to)d.to.classList.remove('destination');
 d.to=b&&b!==d.b&&(grouped||b.dataset.ac===d.b.dataset.ac)?b:null;
 if(d.to)d.to.classList.add('destination');
},{passive:false});
$('#sections').addEventListener('touchend',()=>{
 const d=roomDrag;cleanupDrag();
 if(!d||!d.ready)return;
 ignoreTap=Date.now()+450;
 if(!d.to)return;
 const src=d.b.dataset.id,dst=d.to.dataset.id;
 if(!simulated){AirBallu.reorder(src,dst);return}
 const keys=roomGroups(devices,conditioners);
 const at=id=>keys.findIndex(group=>group.includes(id));
 const i=at(src),j=at(dst);keys.splice(j,0,keys.splice(i,1)[0]);
 for(const [a,flags] of [[devices,supplies],[conditioners,acFlags]]){
  const entries=a.map((r,i)=>[r,flags[i]]).sort((a,b)=>at(a[0][0])-at(b[0][0]));
  entries.forEach(([r,f],i)=>{a[i]=r;flags[i]=f});
 }
 window.airRefresh();
});
$('#sections').ontouchcancel=cleanupDrag;
$('#sections').oncontextmenu=e=>e.preventDefault();
function ring(name,stroke){
 const path=$('#'+name+'Path'),arc=$('#'+name+'Arc'),knob=$('#'+name+'Knob'),length=path.getTotalLength();
 path.setAttribute('stroke','inherit');path.parentElement.setAttribute('stroke','none');
 const base=path.cloneNode();base.removeAttribute('id');base.setAttribute('stroke',name==='fan'?'#243747':'#403536');
 path.before(base);arc.setAttribute('stroke','url(#'+stroke+')');
 
 const ticks=document.createElementNS(path.namespaceURI,'g');
 $('#ticks').append(ticks);
 let divisions=0;
 return (fraction,valid,count)=>{
  if(divisions!==count){
   divisions=count;ticks.replaceChildren();
   for(let i=0;i<=count;i++){
    const p=path.getPointAtLength(length*i/count),mark=document.createElementNS(path.namespaceURI,'path');
    const major=count<=8||i%4===0||i===count;
    const k=major ? .878 : .9;
    mark.setAttribute('d','M'+(170+.924*(p.x-170))+' '+(170+.924*(p.y-170))+'L'+(170+k*(p.x-170))+' '+(170+k*(p.y-170)));
    mark.setAttribute('stroke',major?'#71849c':'#465465');mark.setAttribute('stroke-width',major?'2':'1.25');
    ticks.append(mark);
   }
  }
  const pos=Math.max(0,Math.min(fraction,1))*length;
  const p=path.getPointAtLength(pos);arc.setAttribute('stroke-dasharray',pos+' '+(length+1));
  knob.setAttribute('cx',p.x);knob.setAttribute('cy',p.y);knob.style.opacity=valid?1:0;arc.style.opacity=valid&&pos?1:0;
 };
}
let fanRing,heatRing,gesture;
const bezel=$('#bezel');
function scale(fan){
 if(!vm.ac)return fan?[1,9]:[5,25];
 if(!fan)return [16,32];
 const mode=current[2]||pendingChoice?.x||(draft&&+draft.k[1])||current[5];
 return [mode===5?1:0,3];
}
function dialValue(fan){
 return fan?(vm.speed==='Авто'?0:Number(vm.speed)):Number(vm.target);
}
function position(fan){
 const [min,max]=scale(fan);
 const value=dialValue(fan);
 return Number.isFinite(value)?Math.max(0,Math.min(1,(value-min)/(max-min))):0;
}
const halfArc=Math.asin(155/159);
const arcCenter=(135+Math.sqrt(159*159-155*155))/340;
function coords(e,b){
 return {globalX:(e.clientX-b.left)*466/b.width,globalY:(e.clientY-b.top)*466/b.height};
}
const radiusOf=p=>Math.hypot(p.globalX-233,p.globalY-233);
const gripRadius=148;
function angle(p,fan){
 const x=p.globalX/466,y=p.globalY/466;
 return .5+Math.atan2(.5-y,Math.max(.001,fan?arcCenter-x:x+arcCenter-1))/(2*halfArc);
}
bezel.onpointerdown=e=>{
 if(!e.isPrimary||e.target.closest('button,.reading,.metric')||e.button!==0||writing||paused||!current)return;
 const b=bezel.getBoundingClientRect(),p=coords(e,b),fan=p.globalX<233;
 const radius=radiusOf(p);
 if(radius<gripRadius||radius>276)return;
 if(songPreview()>=0)return;
 if(pendingChoice&&pendingChoice.k!=='A'){
  clearTimeout(choiceTimer);pendingChoice=null;vm.render();
 }
 const [min,max]=scale(fan);
 vm.begin(fan?'s':'t',p);
 if(!drag)return;
 const origin=angle(p,fan),span=max-min;
 const onArc=radius>=181&&radius<=247&&Math.abs(p.globalX-233)>=32;
 const tap=onArc?min+Math.round(Math.max(0,Math.min(1,origin))*span):null;
 gesture={id:e.pointerId,b,fan,span,origin,step:0,bend:0,tap,start:e.timeStamp,mode:current[2]};
 bezel.setPointerCapture(e.pointerId);
};
function track(e,release){
 const g=gesture;
 if(!g||e.pointerId!==g.id)return;
 const p=coords(e,g.b),delta=(angle(p,g.fan)-g.origin)*g.span;
 // Hysteresis keeps the selected notch stable under a resting finger.
 if(Math.abs(delta-g.step)>=.6)g.step=Math.round(delta);
 p.steps=g.step;
 if(release){
  if(drag&&!drag.axis&&g.tap!==null){
   vm.move(p);
   if(!drag.axis){
    drag.axis='v';
    const old=dialValue(g.fan);
    p.steps=e.timeStamp-g.start<500&&current?.[2]===g.mode&&g.mode>0&&Number.isFinite(old)?g.tap-old:0;
   }
  }
  gesture=null;vm.finish(p);repaint();return;
 }
 vm.move(p);
 if(!drag||drag.axis!=='v'||!writable)return;
 g.bend=(delta-g.step)*Math.min(.2/g.span,.044);
 repaint();
}
bezel.onpointermove=e=>track(e,false);
bezel.onpointerup=e=>track(e,true);
bezel.onpointercancel=bezel.onlostpointercapture=e=>{
 if(gesture?.id===e.pointerId){gesture=null;vm.cancel();repaint()}
};
$('.cycle').onclick=()=>vm.cycle();
$('.bl img').src=assets[art+'fan.png'];
$('.br img').src=assets[art+'heat.png'];
$('.powerKey img').src=assets[art+'power.png'];
$('.powerKey').onclick=()=>vm.power();
$('.tl').onclick=$('.tr').onclick=e=>{
 if(e.target.closest('.reading,.metric')||radiusOf(coords(e,bezel.getBoundingClientRect()))<gripRadius)
  vm.chart(e.currentTarget.classList.contains('tl')?6:7);
};
function number(selector,value,color){
 const n=$(selector);
 n.textContent=value;n.style.color=color;
 n.classList.toggle('wide',value.length>4);
}
function dial(){
 if(!fanRing){fanRing=ring('fan','cool');heatRing=ring('temp','warm')}
 const ac=vm.ac,c=current,mode=c[2];
 $('.roomTitle').textContent=c[1];
 $('.model').textContent=(ac?'Ballu Olympio Legend':'Ballu ONEAIR ASP-200S')+(simulated?' · Демо':'');
 $('.status').textContent=vm.status;
 $('.status').style.color=vm.statusColor;
 $('.tl .reading').hidden=$('.tl .metric').hidden=ac;
 const power=$('.powerKey');
 power.hidden=!ac;power.disabled=mode<0;
 if(ac){
  power.style.backgroundColor=vm.powerFill;
  power.setAttribute('aria-pressed',String(mode>0));
  $('.powerText').textContent=vm.powerText;
 }else number('.tl .reading',vm.ppm,ink(0,mode<0?-1:c[5]));
 number('.tr .reading',vm.pm,ac?vm.pmColor:ink(1,mode<0?-1:c[6]));
 $('.tr .metric').textContent=vm.upperLabel;
 $('.cycle').disabled=!vm.showFlow;
 if($('.cycle img').getAttribute('src')!==assets[vm.flowIcon])$('.cycle img').src=assets[vm.flowIcon];
 number('.speed',vm.speed,vm.speedColor);
 turboClock.hidden=ac||!turboUntil||mode!==4||vm.speed!=='9';
 $('.speed').classList.toggle('word',vm.speed==='Авто');
 const changing=draft&&draft.k[0]==='t',target=ac||changing||vm.temperature==='–';
 $('#tempLabel').textContent=target?'Цель °C':'Приток °C';
 const value=target?vm.target:vm.temperature;
 number('.temperature',value,value==='–'?gray:amber);
 $('.target').textContent=ac||vm.target==='–'||vm.temperature==='–'?'':changing?'Приток '+vm.temperature+'°':'Цель '+vm.target+'°';
 for(const fan of [true,false]){
  const [min,max]=scale(fan);
  const bend=gesture?.fan===fan?gesture.bend:0;
  (fan?fanRing:heatRing)(position(fan)+bend,(fan?vm.speed:vm.target)!=='–',max-min);
 }
}
let actions=[],confirmAction=null;
// The dial already owns fan speed, target, airflow/mode and split power.
const dialKeys=new Set(['s','t','f','r','M','O','A','L']);
const quickLabels=[['Ночной','Турбо','Ионизация','УФ'],['Влево-вправо','Вверх-вниз','Турбо','Ночной']];
function actionIcon(a){
 // Keep the snowflake, wind and automatic mode symbols reserved for the dial.
 if(!vm.ac&&(a.key==='n'||a.key==='a'))
  return icon(a.key==='n'?'nightSpeed':'intensity')+'<b>'+esc(a.mark)+'</b>';
 return '<img alt="" src="'+assets[a.icon]+'">';
}
function action(a){
 const i=actions.indexOf(a),on=a.key==='p'?!!current[2]:a.color==='#103b3b';
 const name=a.key==='p'?'Питание':a.name==='Автооткл. дисплея'?'Автооткл. экрана':a.name;
 return '<button class="action '+(on?'on':'')+'" data-index="'+i+'" '+(!a.key||!writable?'disabled':'')+'><span class="disc">'+actionIcon(a)+'</span><span class="actionName">'+esc(name)+'</span>'+(a.key==='l'&&!vm.ac?'<small>'+esc(a.mark)+'</small>':'')+'</button>';
}
function controls(){
 const c=current,ac=vm.ac;
 // Telemetry changes should not replace a button under a finger.
 const k=JSON.stringify([selected,writable,songPreview(),c[2],ac?null:c.slice(8,15),extras,sourceInfo]);
 if(dataKey===k)return;
 dataKey=k;
 const unique=new Map();
 for(const a of ac?acOptions(c[2]):options(c)){
  if(dialKeys.has(a.key)||(ac&&a.key==='p'))continue;
  unique.set(a.name,a);
 }
 actions=[...unique.values()];
 const filters=actions.filter(a=>a.filter);
 const quick=quickLabels[+ac].map(name=>unique.get(name)).filter(Boolean);
 const normal=actions.filter(a=>!a.filter&&!quick.includes(a));
 $('#quick').innerHTML=quick.map(action).join('');$('#quick').hidden=!quick.length;
 $('#functions').innerHTML=normal.map(action).join('');$('#functions').hidden=!normal.length;
 $('#functions').classList.toggle('five',normal.length===5);
 $('#filters').hidden=!filters.length;
 $('#filters').innerHTML='<h3>Ресурс фильтров</h3>'+filters.map(a=>'<div class="line"><div class="grow"><span class="percent">'+a.mark+'</span>'+a.name+'<div class="track"><div class="fill" style="background:'+a.ink+';width:'+a.level+'%"></div></div></div><button class="reset" data-index="'+actions.indexOf(a)+'" aria-label="Сбросить '+a.name+'" '+(a.enabled?'':'disabled')+'>'+icon('sync')+'</button></div>').join('');
 $('.deviceMeta').textContent=simulated?'Демонстрационные данные':sourceInfo;
 $('#vendor').hidden=simulated;
 $('#vendorLabel').textContent=ac?'Открыть Hommyn':'Прошивка бризера';
}
function dismiss(){confirmAction=null;$('.shade').hidden=true}
function sendAction(a){
 if(a?.key==='l'){vm.melody();return}
 if(!a||writing||draft||pendingChoice||!writable||!current||!a.key)return;
 vm.dropRead();
 vm.ask({op:'set',d:selected,k:a.key,old:a.old,x:a.filter?100:a.value});
}
$('#cancel').onclick=dismiss;
$('.confirmReset').onclick=()=>{
 const a=confirmAction;dismiss();
 if(!a||a.room!==selected||!actions.some(x=>x.key===a.key&&x.old===a.old&&x.enabled)){toast('Данные изменились');return}
 sendAction(a);
};
$('#detail').addEventListener('click',e=>{
 const b=e.target.closest('[data-index]');if(!b||b.disabled)return;
 const a=actions[+b.dataset.index];if(!a)return;
 if(!a.filter){sendAction(a);return}
 confirmAction={...a,room:selected};
 $('.sheet h3').textContent=a.name+' · '+a.mark;
 $('.sheet p').textContent='Сбросить ресурс до 100% после замены фильтра?';
 $('.shade').hidden=false;
});
const chartColors=['#45dcb6','#ffaf63','#75afff'];
function plot(history,labels,units,colors,live){
 const now=Date.now();
 // Copy the bins. Only the rightmost point is a live observation.
 const series=history.map((line,i)=>{
  const data=line.slice();if(live[i]!=null)data[23]=live[i];return data;
 });
 const values=series.flat().filter(x=>x!==-1000&&Number.isFinite(x));
 if(!values.length)return '<p class="empty">Нет замеров за последние сутки</p>';
 const min=Math.min(...values),max=Math.max(...values);
 const rough=Math.max(units==='°C' ? .5 : 1,(max-min)/3);
 const base=10**Math.floor(Math.log10(rough));
 const step=base*[1,2,2.5,5,10].find(n=>n*base>=rough);
 let low=Math.floor(min/step)*step,high=Math.ceil(max/step)*step;
 if(high-low<2*step){if(low>=step||units==='°C')low-=step;high+=step}
 if(high-low<2*step)high+=step;
 const ticks=Math.round((high-low)/step);
 const width=Math.max(210,$('#plot').clientWidth),left=38,end=width-6;
 const y=n=>(118-106*(n-low)/(high-low)).toFixed(2),x=i=>(left+i*(end-left)/23).toFixed(2);
 let graph='<svg viewBox="0 0 '+width+' 132" role="img" aria-label="График за сутки, '+units+'"><defs><linearGradient id="tint" x1="0" x2="0" y1="0" y2="1"><stop stop-color="'+colors[0]+'" stop-opacity=".3"/><stop offset="1" stop-color="'+colors[0]+'" stop-opacity=".01"/></linearGradient></defs>';
 for(let n=0;n<=ticks;n++){
  const value=low+n*step,h=y(value);
  graph+='<text x="31" y="'+h+'" dy=".34em" text-anchor="end" fill="#a1afc2" font-size="10.5">'+String(+value.toFixed(2)).replace('.',',')+'</text><path stroke="#8193ab" opacity=".22" stroke-dasharray="3 4" d="M'+left+' '+h+'H'+end+'"/>';
 }
 let legend='';
 series.forEach((s,j)=>{
  let run=[],latest=-1000,last=-1;
  for(let i=0;i<=24;i++){
   const v=s[i];
   if(Number.isFinite(v)&&v!==-1000){run.push(x(i)+','+y(v));latest=v;last=i;continue}
   if(!run.length)continue;
   if(run.length===1)graph+='<circle r="3" cx="'+x(i-1)+'" cy="'+y(latest)+'" fill="'+colors[j]+'"/>';
   else{
    if(!j)graph+='<polygon points="'+x(i-run.length)+',118 '+run.join(' ')+' '+x(i-1)+',118" fill="url(#tint)"/>';
    graph+='<polyline class="curve" points="'+run.join(' ')+'" fill="none" stroke="'+colors[j]+'" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>';
   }
   run=[];
  }
  if(last>=0){
   const color=vm.ac||tab===1?'#f4f7ff':ink(tab===0?0:j===2?10:1,latest);
   graph+='<circle class="tip" r="4.3" stroke="#1b2432" stroke-width="1.8" cx="'+x(last)+'" cy="'+y(latest)+'" fill="'+colors[j]+'"/>';
   legend+='<span><i class="dot" style="background:'+colors[j]+'"></i>'+labels[j]+(live[j]==null?' · сред.':'')+' <b style="color:'+color+'">'+String(latest).replace('.',',')+'</b> <small>'+units+'</small></span>';
  }
 });
 return '<div class="legend">'+legend+'</div>'+graph+'</svg><div class="axis">'+[24,18,12,6,0].map(h=>'<span>'+chartHour(now,h)+'</span>').join('')+'</div>';
}
let shownHistory;
const emptyHours=()=>Array(24).fill(-1000);
function renderPlot(){
 const ac=vm.ac,c=current;if(!c)return;
 const valid=c[2]>=0;
 const outdoor=i=>{
  const [v,age]=String(cached?.[i]??'').split(',');
  return v!==''&&+age>=0&&+age<90&&Number.isFinite(+v)?+v:null;
 };
 const live=ac?[valid&&roomTemp!==-1000?roomTemp/10:null,valid&&c[4]>0?c[4]:null]:
  tab===0?[valid&&c[5]>0?c[5]:null]:tab===1?[valid&&c[15]!==-1000?c[15]/10:null]:
  [valid&&c[6]>=0?c[6]:null,outdoor(3),outdoor(4)];
 $('#graph').hidden=false;
 const id=[selected,tab,ac,chartHour(Date.now(),0),live.join(','),$('#plot').clientWidth].join('|');
 const history=ac?acChart:cached;
 if(id===chartKey&&history===shownHistory)return;
 chartKey=id;shownHistory=history;
 $('#graphTitle').textContent=ac?'Температура':'Воздух';
 $('#tabs').hidden=ac;
 $('#tabs').innerHTML=['CO₂','Приток','Частицы'].map((n,i)=>'<button data-tab="'+i+'" class="'+(i===tab?'on':'')+'">'+n+'</button>').join('');
 if(ac){$('#plot').innerHTML=plot(acChart||[emptyHours(),emptyHours()],['В комнате','Цель'],'°C',chartColors,live);return}
 const data=cached?cached.slice(0,5).map(s=>String(s).split(',').slice(2).map(v=>v===''?-1000:+v)):Array.from({length:5},emptyHours);
 let html=tab===0?plot([data[0]],['CO₂'],'ppm',chartColors,live):tab===1?plot([data[1]],['Приток'],'°C',[chartColors[1]],live):
  plot(data.slice(2),['PM2.5 дома','PM2.5 снаружи','PM10 снаружи'],'мкг/м³',chartColors,live);
 if(tab===2&&cached?.[5])html+='<p class="subtitle">'+(cached[5]===2?'Улица · станция Sensor.Community':'Улица · модель Open-Meteo / CAMS')+'</p>';
 $('#plot').innerHTML=html;
}
window.addEventListener('resize',()=>{if(current)repaint()});
$('#tabs').onclick=e=>{if(e.target.dataset.tab!==undefined){tab=+e.target.dataset.tab;renderPlot()}};
const labels={program:'Режимы',backlight:'Подсветка',ioniser:'Ионизация',child_lock:'Блокировка',speed:'Скорость',current_co2:'CO₂',current_pm2:'PM2.5',ultraviolet:'УФ',expendables:'Фильтры',schedule:'Расписание',temperature:'Цель',current_temperature:'Температура',volume:'Звук',damper:'Заслонка',turbo:'Турбо',timer:'Таймер',night:'Ночной режим',current_humidity:'Влажность',humidity:'Целевая влажность',water_tank:'Бак',keep_warm:'Поддержание тепла',smart_mode:'Умный режим',power_consume:'Энергопотребление',battery:'Батарея',current_power:'Мощность',current_amperage:'Ток',current_voltage:'Напряжение'};
// Manual adjustment ranges in the vendor's sliders, not the wider telemetry bounds.
const fanLimits={3:8,30:8,59:8,32:7,69:7,102:5,105:5,106:5,107:5,126:9};
function preview(t){
 const max=fanLimits[t];if(!max)return '';
 const sensor=[3,30,59,126].includes(t);
 const side=(right,pct,value,label)=>'<path d="M'+(right?'174 233A108 108 0 0 0 174':'126 233A108 108 0 0 1 126')+' 23" stroke="'+(right?'url(#warm)':'url(#cool)')+'" pathLength="100" stroke-dasharray="'+pct+' 100" class="adjust"/>'+
  '<text x="'+(right?197:103)+'" y="169" class="settingValue">'+value+'</text><text x="'+(right?197:103)+'" y="189">'+label+'</text>';
 return '<div class="try"><div class="trialTitle"><span>Проверка циферблата</span><i>Демо</i></div>'+
  '<svg viewBox="0 0 300 255" role="img" aria-label="Пример с условными показаниями"><g fill="none" stroke="#334154" stroke-width="9" stroke-linecap="round"><path d="M126 233A108 108 0 0 1 126 23M174 233A108 108 0 0 0 174 23"/></g>'+
  '<path d="M150 40V216M64 128H236" stroke="#ffffff22"/><text x="103" y="91" class="green">682</text><text x="103" y="109">CO₂ · ppm</text><text x="197" y="91" class="green">'+(sensor?'6':'18°')+'</text><text x="197" y="109">'+(sensor?'PM2.5':'Приток')+'</text>'+
  side(false,200/(max-1),'3','Скорость')+side(true,80,'21°','Цель')+'<circle cx="150" cy="128" r="20" fill="#204340"/><text x="150" y="134" style="fill:#6de3ce;font-size:18px">A</text></svg>'+
  '<div class="tryInputs"><label>Скорость<input type="range" min="1" max="'+max+'" value="3"></label><label>Температура<input type="range" min="5" max="25" value="21"></label></div>'+
  '<small>Пример без связи с прибором.'+(!sensor?' CO₂ зависит от комплектации.':'')+'</small></div>';
}
$('#matches').oninput=e=>{
 const slider=e.target;if(slider.type!=='range')return;
 const demo=slider.closest('.try'),i=Number(slider.min==='5');
 demo.querySelectorAll('.adjust')[i].setAttribute('stroke-dasharray',(slider.value-slider.min)*100/(slider.max-slider.min)+' 100');
 demo.querySelectorAll('.settingValue')[i].textContent=slider.value+(i?'°':'');
};
function lookup(){
 const q=$('#query').value.toLowerCase().trim();
 const list=catalog.filter(([type,name])=>/^\d+$/.test(q)?String(type)===q:name.toLowerCase().includes(q));
 $('#total').textContent=list.length+' из '+catalog.length;
 $('#matches').innerHTML=list.map(([t,name,kind,features,temp,speed])=>{
  const live=t===59||t===20,f=features.map(k=>labels[k]).filter(Boolean);
  if(temp)f.push(temp.join('…')+' °C');
  if(speed)f.push('Скорости '+(fanLimits[t]?'1…'+fanLimits[t]:speed.join('…')));
  return '<details><summary>'+esc(name)+'<small class="'+(live?'live':'')+'">Тип '+t+' · '+(live?'Управление':fanLimits[t]?'Пример управления':'Только справка')+'</small></summary>'+preview(t)+'<p>'+esc(f.join(' · ')||'Нет описания функций')+'</p></details>';
 }).join('')||'<p class="empty">Модель не найдена</p>';
}
function catalogScreen(){
 resetPull();
 $('#home').hidden=true;$('#models').hidden=false;$('#query').value='';window.scrollTo(0,0);lookup();
}
$('#query').oninput=lookup;
$('#catalogOpen').onclick=catalogScreen;
function paint(){
 frame=0;if(!$('#models').hidden||timerPage.active())return;
 const show=!!(current&&selected);
 const key=show?selected:'home';
 if(screenKey!==key){resetPull();screenKey=key;dataKey=chartKey='';window.scrollTo(0,0)}
 $('#home').hidden=show;$('#detail').hidden=!show;
 if(show){dial();controls();renderPlot()}else renderHome();
}
vm.onShow();
// Fill all saved rooms in their actual order before the first frame.
if(!simulated&&AirBallu.initial){
 const body=AirBallu.initial();
 if(body){
  const init=JSON.parse(body);
  rows=vm.ac?init.o:init.r;other=vm.ac?init.r:init.o;routeLabel=init.link;
  vm.both=!!(rows.length&&other.length);vm.render();paint();
 }
}
window.addEventListener('pagehide',()=>{setTurbo();vm.onHide()});
