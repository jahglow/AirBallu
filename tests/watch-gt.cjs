const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=f=>fs.readFileSync(path.join(__dirname,'../watch',f),'utf8');
const files=require('../tools/watch-gt.cjs')(require('../tools/watch-i18n.cjs')(read,466),read,require('../tools/gt/lists.cjs')(466,false));
const root='entry/src/main/js/MainAbility/';
const cfg=JSON.parse(files['entry/src/main/config.json']);
const pages=cfg.module.js[0].pages;
for(const [name,size] of [['icon',104],['icon_small',41]]){
  const png=files['entry/src/main/resources/base/media/'+name+'.png'];
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[size,size]);
  const raw=require('node:zlib').inflateSync(png.subarray(41,41+png.readUInt32BE(33)));
  const pixel=(x,y)=>1+y*(size*4+1)+x*4;
  const letters=[];
  for(let y=0;y<size;y++){
    for(let x=Math.floor(size*.28);x<size*.72;x++){
      const i=pixel(x,y);
      if(raw[i+3]===255&&Math.max(raw[i],raw[i+1],raw[i+2])<155&&Math.abs(raw[i]-raw[i+1])<9){
        letters.push(y);
        break;
      }
    }
  }
  assert.ok(letters.length>=size*.1&&Math.abs(letters[0]+letters.at(-1)-(size-1))<=1,name);
  assert.ok(raw[pixel(Math.floor(size/2),Math.floor(size*.89))]>200,name);
  for(const x of [0,size-1])for(const y of [0,size-1])assert.equal(raw[pixel(x,y)+3],0);
}
assert.deepEqual(pages,['index','rooms','dial','history','settings','companion'].map(p=>'pages/'+p+'/'+p));
assert.equal(cfg.app.bundleName,'io.airballu.watch');
assert.ok(files[root+'pages/index/index.hml'].includes(cfg.app.version.name));
assert.doesNotMatch(files[root+'app.js']+files[root+'pages/index/index.js'],/getApp\(|wearengine|@system\.(device|configuration)|common\//);
for(const page of pages) {
  const js=files[root+page+'.js'];
  new vm.Script(js.replace(/^import .*$/gm,'').replace('export default','var view='));
  const hml=files[root+page+'.hml'];
  assert.doesNotMatch(hml,/on:touchcancel/);
  assert.doesNotMatch(js,/pages\/start\/start/);
  for(const [,handler] of hml.matchAll(/on:\w+="(\w+)/g))assert.match(js,new RegExp('\\b'+handler+':\\s*function'));
  for(const [,name] of hml.matchAll(/class="(\w+)"/g))assert.ok(files[root+page+'.css'].includes('.'+name+' '),name);
}
function instance(code,bindings) {
  return vm.runInNewContext('(function(){'+code.replace(/^import .*$/gm,'').replace('export default','return')+'})()',bindings);
}
{
  const dial=instance(files[root+'pages/dial/dial.js'],{});
  let cancelled=0;
  const cancel=dial.cancel;
  dial.screen=1;
  dial.cancel=function(){ cancelled++;cancel.call(this); };
  dial.leftStart({globalX:36,globalY:305});
  dial.rightStart({globalX:430,globalY:271});
  assert.equal(cancelled,1);
}
for(const lang of ['ru','en']){
  let target,clock=0,opens=0,loads=0;
  const timers=new Map();
  const context={router:{replace(r){target=r.uri}},setTimeout(fn,delay){timers.set(++clock,{fn,delay});return clock},clearTimeout(id){timers.delete(id)}};
  const page=instance(files[root+'pages/index/index.js'],{...context,require(name){
    assert.equal(name,'@system.router');loads++;return context.router;
  }});
  Object.assign(page,page.data,{$t(){return lang}});
  page.onShow();
  assert.equal(page.hint,lang==='ru'?'Загрузка устройств…':'Loading devices…');
  assert.equal(timers.size,1);
  page.connect();page.connect();
  assert.equal(timers.size,1);
  page.onHide();
  assert.equal(timers.size,0);
  page.onShow();
  assert.equal(loads,0);
  timers.get(clock).fn();
  assert.equal(loads,1);
  assert.equal(target,pages[1]);
  timers.clear();
  const app=instance(files[root+'app.js'],{});
  const list=instance(files[root+target+'.js'],{...context,getApp:()=>app,link:{start(){opens++},stop(){}}});
  Object.assign(list,list.data,{$t(){return lang}});
  list.onShow(); list.onShow();
  assert.equal(timers.size,1);
  const old=timers.get(clock);
  list.onHide();old.fn();
  assert.equal(opens,0);
  list.onShow();timers.get(clock).fn();
  assert.equal(opens,1);
  timers.get(clock).fn();
  assert.equal(list.info,lang==='ru'?'Нет связи':'Offline');
}
let version,recv,accepted=0,replies=0,failed=0;
const peer={pkg:'io.airdial.remote.personal',sha:'A'.repeat(64)};
const engine={
  getWearEngineVersion(o){version=o.complete},
  setPackageName(o){assert.equal(o.appName,peer.pkg);o.complete()},
  setFingerprint(o){assert.equal(o.appCert,peer.sha);o.complete()},
  subscribeMsg(o){recv=o.success;recv({isRegister:true})},
  unsubscribeMsg(){},
  sendMsg(o){assert.equal(o.bundleName,peer.pkg);assert.equal(JSON.parse(o.message).op,'get');o.success()}
};
const link=instance(files[root+'common/link.js'],{require(name){assert.equal(name,'@system.wearengine');return engine;},peer});
function start(){link.start(()=>replies++,()=>accepted++,()=>failed++,true)}
start();link.stop();version('5.0.4.401');assert.equal(accepted,0);
start();version('5.0.4.401');recv({isRegister:true});assert.equal(accepted,1);
link.send('{"op":"get"}',()=>failed++);assert.equal(failed,0);
recv({message:'{}'});link.stop();recv({message:'{}'});assert.equal(replies,1);
start();version('');assert.equal(failed,1);
console.log('GT startup, routes, RU/EN, transport lifecycle and offline checks passed');
for(const lang of ['ru','en']){
  const timers=new Map(),calls=[];
  let clock=0,reply,run=0;
  const app=instance(files[root+'app.js'],{});
  const list=instance(files[root+'pages/rooms/rooms.js'],{
    getApp:()=>app,
    link:{
      start(receive,registered){reply=receive;run++;registered()},
      stop(){},
      send(body,fail){calls.push({q:JSON.parse(body),fail})}
    },
    setTimeout(fn,delay){timers.set(++clock,{fn,delay});return clock},
    clearTimeout(id){timers.delete(id)}
  });
  function fire(ms){
    const t=[...timers].find(([,e])=>e.delay===ms);
    assert.ok(t,'Missing '+ms);
    timers.delete(t[0]);t[1].fn();
  }
  function answer(body){
    reply(JSON.stringify({id:calls.at(-1).q.id,v:1,...body}));
  }
  Object.assign(list,list.data,{$t(){return lang}});
  list.onShow();fire(180);
  assert.equal(list.heading,lang==='ru'?'Устройства':'Devices');
  assert.equal(calls.length,1);
  calls[0].fail();fire(1200);calls[1].fail();
  assert.equal(list.info,lang==='ru'?'Запрос не отправлен':'Request not sent');
  assert.equal(timers.size,0);
  const old=reply;
  list.refresh();fire(180);
  fire(4500);assert.deepEqual(calls[2].q,calls[3].q);
  fire(9500);
  assert.equal(list.info,lang==='ru'?'Нет ответа от AirBallu':'No AirBallu reply');
  assert.equal(timers.size,0);
  list.refresh();fire(180);
  const rows=(size,tag)=>Array.from({length:4},(_,i)=>[tag+i,tag+' '+i,0,...Array(size-3).fill(0)]);
  old(JSON.stringify({v:1,id:calls.at(-1).q.id,r:[],o:[]}));
  assert.equal(list.rooms.length,0);
  answer({r:rows(16,'b'),o:rows(8,'s'),c:4});
  assert.equal(list.rooms.length,4);assert.equal(list.rooms[3].name,'b 3');
  list.swipe({direction:'left'});assert.equal(list.rooms[0].id,'s0');
  fire(5000);answer({n:4});fire(10000);fire(4500);fire(9500);
  assert.equal(list.rooms.length,4);
  assert.ok(list.rooms.every(r=>!r.active&&r.value==='–'));
  list.open('s0');fire(180);
  assert.equal(run,4);
  answer({r:[],o:[],c:5});
  assert.equal(list.info,lang==='ru'?'Нет устройств':'No devices');
  assert.equal(list.rooms.length,0);
  list.refresh(); answer({r:[[]],o:[]});
  assert.equal(list.info,lang==='ru'?'Ошибка списка':'Invalid device list');
  list.refresh();fire(180);list.onHide();
  assert.equal(timers.size,0);
  assert.ok(calls.every(({q})=>q.op==='get'&&q.l===1&&q.b===1&&q.v===1));
}
console.log('GT automatic device lists, retries, empty/offline states and cancellation passed');
for(const width of [390,408,454,466]){
  const build=require('../tools/watch-gt.cjs')(require('../tools/watch-i18n.cjs')(read,width),read,require('../tools/gt/lists.cjs')(width,false));
  const page=(name,ext='hml')=>build[root+'pages/'+name+'/'+name+'.'+ext];
  const rooms=page('rooms'),settings=page('settings'),history=page('history');
  assert.match(rooms,/<list class="devices"/);
  assert.match(rooms,/list-item class="deviceRow" for="{{rooms}}"/);
  assert.match(rooms,/<input type="button" class="qrKey"/);
  assert.match(rooms,/<swiper class="titles"/);
  assert.match(settings,/<list-item class="menuRow"/);
  assert.match(settings,/<input class="confirmReset" type="button"/);
  assert.match(history,/<swiper class="charts".*vertical="true".*on:change="chartChanged"/);
  assert.match(history,/class="side"/);
  assert.equal((history.match(/<chart class="spark"/g)||[]).length,4);
  assert.ok(page('companion').includes('<qrcode class="code" value="https://github.com/jahglow/AirBallu/releases/latest">'));
  const [,w,h]=page('companion','css').match(/\.code \{ width:(\d+)px; height:(\d+)px/);
  assert.equal(w,h);assert.equal(Number(w)%8,0);
  for(const name of ['dial','rooms','history','settings']){
    if(name!=='rooms')assert.match(page(name),/<swiper class="panels".*on:change="turn"/);
    assert.match(page(name),/<image class="position"/);
    assert.ok(page(name,'css').includes('width:'+width+'px; height:'+width+'px;'));
  }
}
console.log('Native Lite controls, charts, QR and transition bounds passed for four round sizes');
{
  const source=files[root+'pages/rooms/rooms.js'];
  assert.match(source,/import device from '@system.device'/);
  for(const [info,flat] of [
    [{screenShape:'rect',windowWidth:408,windowHeight:408},true],
    [{screenShape:'circle',windowWidth:408,windowHeight:480},false],
    [{windowWidth:408,windowHeight:480},true],
    [{screenShape:'unknown',windowWidth:466,windowHeight:466},false],
    [{windowWidth:0,windowHeight:480},null],
    [{windowWidth:'408',windowHeight:480},null]
  ]){
    const app=instance(files[root+'app.js'],{}),requests=[];
    function show(){
      const page=instance(source,{
        getApp:()=>app,device:{getInfo(o){requests.push(o.success)}},
        setTimeout(){return 1},clearTimeout(){}
      });
      Object.assign(page,page.data,{$t(){return 'en'}});
      page.onShow();
      return page;
    }
    const page=show();
    assert.equal(page.flat,false);
    page.onHide();
    page.onShow();
    requests[0]({screenShape:'rect'});
    assert.equal(page.flat,false);
    requests[1](info);
    assert.equal(page.flat,!!flat);
    assert.equal(page.navShape,flat?'f':'r');
    assert.equal(app.data.flat,flat);
    page.onHide();
    const resumed=show();
    assert.equal(resumed.flat,!!flat);
    assert.equal(resumed.navShape,flat?'f':'r');
    assert.equal(requests.length,flat===null?3:2);
  }
}
console.log('GT and FIT screen shape, fallback dimensions, session cache and stale callbacks passed');
