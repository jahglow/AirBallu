// Convert the watch's own small HML subset to a standalone interactive example. No network.
const fs=require('fs'), path=require('path');
const root=path.join(__dirname,'../watch/entry/src/main/js/MainAbility');
const read=ext=>fs.readFileSync(root+'/pages/home/home.'+ext,'utf8');
const images={};
for(const name of fs.readdirSync(root+'/common/art')) {
 const key='/common/art/'+name;
 images[key]='data:image/png;base64,'+fs.readFileSync(root+key).toString('base64');
}
const page={js:read('js'),hml:read('hml')};
const hml=page.hml.replace(/<image /g,'<img ').replace(/<\/image>/g,'').replace(/ src=/g,' data-src=');
const js=page.js.replace(/^import .*$/gm,'').replace('export default','const controller =');
for(const fit of [false,true]){
const [width,height]=fit?[408,480]:[466,466];
// Select the same Lite media rule for the simulation, independent of the browser window.
const [base,override]=read('css').split('@media screen and (width: 408) and (height: 480) {');
const cssText=base+(fit?override.trim().slice(0,-1):'');
const arcs={};
for(const name of ['fanArc','heatArc']){
 const css=cssText.split('.'+name+' {').at(-1).split('}')[0];
 arcs[name]=Object.fromEntries(css.trim().split(';').filter(Boolean).map(s=>s.trim().split(':')));
}
const html=`<!DOCTYPE html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>AirBallu · Пример</title>
<style>
*{box-sizing:border-box;flex-shrink:0}body{margin:0;min-height:100vh;background:#0e1621;color:#e8f4ff;display:grid;place-items:center;font-family:Arial,sans-serif}
main{width:100%;text-align:center;display:grid;justify-items:center;gap:22px;padding:24px 0}
header{color:#eaf1fa;display:flex;align-items:center;gap:14px;font-size:23px;font-weight:bold}
small{font-size:14px;font-weight:400;color:#9eb0ca}
#bezel{width:${width}px;height:${height}px;box-shadow:0 0 0 4px #010305,0 0 0 6px #4e5e70,0 0 0 10px #212d3e,0 18px 45px #05090f;border-radius:${fit?"84px":"50%"};overflow:hidden;margin:12px auto;user-select:none;touch-action:none} .half{cursor:ns-resize} .menu{touch-action:pan-y} img{-webkit-user-drag:none}
div,stack,list-item{display:flex} stack{position:relative} stack>div,stack>canvas{position:absolute;inset:0}
chart{display:flex;align-items:end;justify-content:space-around} .strip{border-bottom-style:solid} .bar{width:9px;border-radius:2px 2px 0 0}
stack>chart,stack>img,stack>text,stack>stack{position:absolute} .curve svg{width:100%;height:100%;overflow:visible}
list{display:block;overflow-y:auto;scrollbar-width:none;overscroll-behavior:contain}
text{display:block;white-space:nowrap;overflow:hidden;align-content:center;text-align:left}
[data-hit]{cursor:pointer;-webkit-tap-highlight-color:transparent}[data-hit]:not(.room):active{filter:brightness(1.45)}
.touch .half{cursor:ns-resize}
swiper{display:block;overflow:hidden;position:relative}
.tempSlide{position:absolute;inset:0;opacity:0}
swiper[index="0"] .tempSlide:first-child,swiper[index="1"] .tempSlide:last-child{opacity:1}
.remaining{overflow:hidden}.fill{height:100%;border-radius:4px}
p{margin:0 24px;color:#a9bacd;max-width:455px;line-height:1.55;font-size:16px}
.flowButton{border-style:solid}.flowButton:active{filter:brightness(1.3)}
${cssText}</style>
<main><header>AirBallu <small>Демо · ${fit?"WATCH FIT 4":"WATCH GT 6 Pro"}</small></header>
<section id="bezel"></section>
<p>Смахните список «Бризеры» влево, чтобы открыть «Сплиты». Слева меняйте скорость, справа температуру. Центр меняет режим через 2 секунды. Выбор режима или изменение шкалы включает сплит. Смахните влево для настроек и вправо для возврата. У бризеров перед настройками есть графики.</p>
<small>Тестовые данные · Устройства не подключены</small></main>
<template id="source">${hml}</template>
<script>
const W=${width}, H=${height}, dragEnabled=true;
const assets=${JSON.stringify(images)};
const devices=[
 ['1','Малая детская',1,2,19,752,3,0,1,1,0,0,2,2,1,164],
 ['2','Большая детская',3,1,19,634,2,0,1,1,1,0,1,1,1,182],
 ['3','Гостиная',2,3,21,568,5,1,0,0,0,0,3,1,1,209],
 ['4','Кабинет',0,4,18,592,3,0,1,1,0,0,1,2,1,-1000]];
const conditioners=[['5','Большая детская',2,2,23,2,-1000],['6','Спальня',0,0,22,4,-1000]];
const acFlags=[[1,0,1,1,0,0,0,0,0,1,1,0],[0,0,0,1,0,-1,-1,0,0,1,-1,0]];
const supplies=[[73,21,1],[52,37,0],[89,76,1],[61,12,0]];
const app={terminate:()=>{}};
let receive, pendingTimer, revision=0, previous;
const turboEnds={};
function deliver(q,packet){
  if(packet.u&&!packet.a&&packet.r?.[0]?.[2]===4)
    packet.turbo=Math.max(0,Math.ceil(((turboEnds[packet.u]||Date.now())-Date.now())/1000));
  if(q.b)conditioners.forEach((unit,i)=>{
    const flags=acFlags[i];
    unit[7]=unit[2]>0 && flags?[0,1,2,3,5,6,7,8].reduce((m,k,n)=>flags[k]===1?m|(1<<n):m,0):0;
  });
  if(q.l){
    for(const unit of conditioners){
      const b=devices.find(row=>row[1]===unit[1] && row[2]>0 && row[7]===0);
      unit[6]=b?b[15]:-1000;
    }
    packet={v:1,id:q.id,w:1,r:devices,o:conditioners,e:''};
  }
  if(q.op==='get'){
    const page=JSON.stringify({...packet,id:undefined});
    if(previous!==page){previous=page;revision++}
    packet=q.c===revision?{v:1,id:q.id,n:revision}:{...packet,c:revision};
  }
  const raw=JSON.stringify(packet);
  pendingTimer=setTimeout(()=>receive(raw),q.op==='set'?165:30);
}
const link={
 start: (cb,ok)=>{receive=cb;ok()},stop:()=>clearTimeout(pendingTimer),
 send:msg=>{
   const q=JSON.parse(msg), group=q.a?conditioners:devices, r=group.find(row=>row[0]===q.d);
   if(q.a) {
     for(const unit of group){
       const match=devices.find(b=>b[1]===unit[1] && b[2]>0 && b[7]===0);
       unit[6]=match?match[15]:-1000;
     }
     if(q.op==='set'&&r) {
       if(q.k==='O')r[2]=q.x?r[5]:0;
       else if(q.k==='M'||q.k==='A')r[2]=r[5]=q.x;
       else if(/^[st][1-5]?$/.test(q.k)){
         if(q.k.length===2)r[2]=r[5]=Number(q.k[1]);
         r[q.k[0]==='s'?3:4]=q.x;
       }
       else acFlags[group.indexOf(r)]['hvegcqiundb'.indexOf(q.k)]=q.x;
     }
     const i=group.findIndex(d=>d[0]===q.u);
     const packet={v:1,a:1,id:q.id,w:1,r:i<0?group:[group[i]],u:q.u,f:q.f?acFlags[i]:undefined,e:''};
     deliver(q,packet);return;
   }
   for(const unit of devices)if(unit[2]===4&&turboEnds[unit[0]]<=Date.now()){unit[2]=1;delete turboEnds[unit[0]]}
   if(q.op==='history'||q.h) {
     const r=devices.find(row=>row[0]===(q.u||q.d));
     function history(f) {
       const now=[r[5],r[6],r[15],12,19][f];
       const h=Array.from({length:24},(_,j)=>Math.max(f===0?423:0,Math.round(now*(0.89+0.29*Math.sin(j/2)+0.13*Math.cos(j/1.26)+0.12*Math.sin(j/0.55)))));
       if(f===1)h.splice(0,23,3,2,2,3,4,3,4,6,9,7,5,4,2,1,1,2,3,5,4,6,5,4,3);
       if(f===2)h.splice(0,23,171,168,164,162,162,161,160,161,163,165,166,166,171,175,182,185,183,181,173,169,167,166,165);
       if(f===3)h.splice(0,23,9,9,9,11,11,12,15,17,17,16,14,12,11,10,9,10,13,16,21,19,17,13,12);
       if(f===4)h.splice(0,23,15,16,15,17,19,19,23,27,29,25,22,18,16,15,16,18,20,26,32,31,26,21,20);
       if(now===-1000) h.fill(-1000);
       h[23]=now;
       return {h,now,age:now===-1000?-5:f>=3?35:0,out:1};
     }
     if(q.h) {
       const b=history(2),degree=v=>v===-1000?v:Math.round(v/10);
       b.now=degree(b.now);b.h=b.h.map(degree);
       deliver(q,{v:1,id:q.id,w:1,r:[r],u:q.u,e:'',h:[history(0),b,history(1),history(3),history(4)].map(s=>[s.now,s.age,...s.h].join(',')).concat(1)});
       return;
     }
     const data=q.z===6?{a:history(0),b:history(2)}:{a:history(1),b:history(3),c:history(4)};
     pendingTimer=setTimeout(()=>receive(JSON.stringify({v:1,id:q.id,z:q.z,...data})),40);return;
   }
   if(q.op==='set'&&r&&['F','P','d'].includes(q.k)){
     supplies[devices.indexOf(r)][{F:0,P:1,d:2}[q.k]]=q.x;
   } else if(q.op==='set'&&r&&(q.k==='S0'||q.k==='S1')){
     r[2]=1;r[3]=q.x;r[7]=Number(q.k[1]);
   } else if(q.op==='set'&&r&&q.k==='f') {
     r[2]=q.x===0?2:1;
     if(q.x!==0) r[7]=q.x===1?1:0;
   } else if(q.op==='set'&&r) {
     let i={s:3,t:4,m:2,p:2,r:7,i:8,u:9,b:10,l:11,n:12,a:13}[q.k];
     if(q.k==='m'&&q.x===4)turboEnds[r[0]]=Date.now()+900000;
     if(q.k==='s'&&r[2]===4)r[2]=1;
     r[i]=q.x;
   }
   const pos=devices.findIndex(d=>d[0]===q.u);
   const packet={v:1,id:q.id,w:1,r:pos<0?devices:[devices[pos]],u:q.u,f:q.f?supplies[pos]:undefined,e:''};
   deliver(q,packet);
 }};
${js}
let state=Object.assign({},controller,controller.data), queued=false;
const bezel=document.querySelector('#bezel');
const vm=new Proxy(state,{set(o,k,v){
  o[k]=v;
  if(k==='tempPage' && !queued && slide(bezel.querySelector('.temps'),v))return true;
  if(!queued){queued=true;queueMicrotask(paint)}
  return true;
}});
function slide(reel,index){
 if(!reel)return false;
 const old=reel.getAttribute('index');
 reel.setAttribute('index',index);
 if(old!==String(index) && typeof reel.animate==='function' && !matchMedia('(prefers-reduced-motion: reduce)').matches){
   Array.from(reel.children).forEach((el,i)=>el.animate([{opacity:Number(i===Number(old))},{opacity:Number(i===Number(index))}],
     {duration:Number(reel.getAttribute('duration')),easing:'ease-in-out'}));
 }
 return true;
}
function value(expr,item){
  let s=expr.trim();
  if(s.startsWith('screen === '))return vm.screen===Number(s.slice(-1));
  if(s==='$item')return item;
  if(s.startsWith('$item.'))return item[s.slice(6)];
  return vm[s];
}
// These browser-only shims visualize Lite progress and chart. The watch uses platform components.
const arcs=${JSON.stringify(arcs)};
function drawProgress(n,percent) {
 const opts=arcs[n.className], read=k=>parseFloat(opts[k]);
 const c=document.createElement('canvas');c.width=W;c.height=H;
 const ctx=c.getContext('2d'), rad=Math.PI/180;
 const start=(read('start-angle')-90)*rad, total=read('total-angle')*rad;
 ctx.lineWidth=read('stroke-width');ctx.lineCap='round';
 function arc(ratio,ink){
    if(ratio<=0)return;
    ctx.beginPath();ctx.strokeStyle=opts[ink];
    ctx.arc(read('center-x'),read('center-y'),read('radius')-ctx.lineWidth/2,start,start+total*ratio,total<0);
    ctx.stroke();
 }
 arc(1,'background-color');arc(percent/100,'color');n.replaceWith(c);
}
function build(n,item) {
 const sub=s=>s.replace(/{{(.*?)}}/g,(_,expr)=>value(expr,item));
 if(n.nodeType===3){n.textContent=sub(n.textContent);return}
 const each=n.getAttribute('for'), show=n.getAttribute('if');
 if(each){n.removeAttribute('for');for(const x of value(each.slice(2,-2),item)){
   const clone=n.cloneNode(true);n.before(clone);build(clone,x)}n.remove();return}
 if(show && !value(show.slice(2,-2),item)){n.remove();return}
 if(n.tagName==='PROGRESS'){
   const percent=Number(sub(n.getAttribute('percent')));
   if(n.getAttribute('type')==='horizontal'){
     const track=document.createElement('div'),fill=document.createElement('div');
     track.className='remaining';fill.className='fill';fill.style.width=percent+'%';
     track.setAttribute('style',sub(n.getAttribute('style')));fill.style.background=track.style.color;
     track.appendChild(fill);n.replaceWith(track);
   }else drawProgress(n,percent);
   return;
 }
 if(n.tagName==='CHART'){
   const series=value(n.getAttribute('datasets').slice(2,-2),item);
   const opts=value(n.getAttribute('options').slice(2,-2),item);
   if(n.getAttribute('type')==='line'){
     n.setAttribute('style',sub(n.getAttribute('style')));
     const elem=tag=>document.createElementNS('http://www.w3.org/2000/svg',tag);
     const svg=elem('svg');
     svg.setAttribute('viewBox','0 0 '+(14*opts.xAxis.max+1)+' 101');
     for(const row of series) {
       const line=elem('polyline');
       line.setAttribute('points',row.data.map((v,i)=>(14*i)+','+(100-v)).join(' '));
       line.setAttribute('stroke',row.strokeColor);line.setAttribute('stroke-width',opts.series.lineStyle.width);
       line.setAttribute('fill','none');line.setAttribute('stroke-linecap','round');line.setAttribute('stroke-linejoin','round');
       svg.appendChild(line);
     }
     n.appendChild(svg);return;
   }
   const count=opts.xAxis.axisTick;
   for(let i=0;i<count;i++)for(const row of series) {
     const bar=document.createElement('div');bar.className='bar';
     bar.style.height=row.data[i]+'%';bar.style.background=row.fillColor;n.appendChild(bar);
   }
   return;
 }
 for(const a of Array.from(n.attributes)){
   if(a.name==='on:click'){
     const [fn,arg]=a.value.replace(')','').split('(');
     n.dataset.hit=fn;
     n.onclick=()=>vm[fn](arg?value(arg,item):undefined);
   } else if(a.name==='data-src') n.src=assets[sub(a.value)];
   else n.setAttribute(a.name,sub(a.value));
 }
 for(const child of Array.from(n.childNodes))build(child,item);
}
let renderedList;
function paint(){
 queued=false;
 const oldSlide=bezel.querySelector('.temps')?.getAttribute('index');
 const list=bezel.querySelector('list'), top=list?list.scrollTop:0;
 const rooms=bezel.querySelector('.rooms');
 const listKey=vm.screen===0?JSON.stringify([vm.heading,vm.both,vm.info,vm.rooms]):null;
 if(rooms && renderedList===listKey)return;
 renderedList=listKey;
 const frag=document.querySelector('#source').content.cloneNode(true);
 build(frag.firstElementChild);
 const next=frag.querySelector('.rooms');
 if(rooms && next){
   rooms.querySelector('.heading').textContent=vm.heading;
   rooms.querySelector('.devicePage').replaceWith(next.querySelector('.devicePage'));
   const oldDots=rooms.querySelector('.dots'),newDots=next.querySelector('.dots');
   if(oldDots)oldDots.remove();
   if(newDots)rooms.appendChild(newDots);
 }else bezel.replaceChildren(frag);
 const reel=bezel.querySelector('.temps');
 if(reel && oldSlide!=null && oldSlide!==reel.getAttribute('index')){
   reel.setAttribute('index',oldSlide);slide(reel,vm.tempPage);
 }
 if(top && bezel.querySelector('list'))bezel.querySelector('list').scrollTop=top;
}
let start, skipClick=false;
function point(e) {
 const b=bezel.getBoundingClientRect();
 return {globalX:(e.clientX-b.left)*W/b.width,globalY:(e.clientY-b.top)*H/b.height};
}
bezel.addEventListener('click',e=>{if(skipClick){e.stopImmediatePropagation();skipClick=false}},true);
bezel.onpointerdown=e=>{
 const a=point(e), half=e.target.closest('.half');
 start={...a,screen:vm.screen,handler:half&&half.getAttribute('on:swipe'),raw:!!(dragEnabled&&half)};skipClick=false;
 if(start.raw){bezel.setPointerCapture(e.pointerId);if(a.globalX<W/2)vm.leftStart(a);else vm.rightStart(a);}
};
bezel.onpointermove=e=>{if(start&&start.raw) vm.move(point(e));};
bezel.onpointercancel=()=>{if(start&&start.raw)vm.cancel();start=null};
bezel.onpointerup=e=>{
 if(!start)return;
 const a=point(e),x=a.globalX-start.globalX,y=a.globalY-start.globalY;
 skipClick=Math.max(Math.abs(x),Math.abs(y))>22;
 if(start.raw)vm.finish(a);
 else if(start.handler && skipClick){
   const direction=Math.abs(x)>Math.abs(y)?(x>0?'right':'left'):(y>0?'down':'up');
   vm[start.handler]({direction});
 }
 else if(Math.abs(x)>58 && Math.abs(y)<Math.abs(x)*0.8)vm.swipe({direction:x>0?'right':'left'});
 else if(start.screen===2&&Math.abs(y)>50)vm.swipe({direction:y>0?'down':'up'});
 start=null;
};
function resize(){bezel.style.zoom=Math.min(1,(innerWidth-32)/(W+24))}
resize();window.onresize=resize;vm.onShow();
document.addEventListener('visibilitychange',()=>{if(document.hidden)vm.onHide();else vm.onShow()});
</script></html>`;
const dst=path.join(__dirname,'../AirBallu'+(fit?'-Fit4':''));
fs.writeFileSync(dst+'.html',html);
const en=require('./english.cjs')(html.replace(/<p>Смахните.*?<\/p>/,'<p>Swipe left for ACs. Drag the left gauge for speed and the right for temperature. Tap the center to cycle modes and wait two seconds. Changing a setting turns the AC on. Swipe left for charts and settings, right to go back.</p>'));
fs.writeFileSync(dst+'-en.html',en);
}

