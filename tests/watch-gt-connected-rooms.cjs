const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=f=>fs.readFileSync(path.join(__dirname,'../watch',f),'utf8');
const {files}=require('../tools/watch-i18n.cjs').project(read,['--gt','--paired','--round=466']);
const root='entry/src/main/js/MainAbility/',page=root+'pages/rooms/rooms.';
assert.match(files[page+'hml'],/class="refreshKey" if="{{!trial}}" value="{{refreshLabel}}" on:click="refresh"/);
assert.doesNotMatch(files[page+'js']+files[page+'hml']+files[page+'css'],/qrOpen|qrcode|qrKey|qrLayer/);
const source=files[page+'js'].replace(/^import .*$/gm,'').replace('export default','return');
const b=['a1234567','Office',2,3,20,670,3,1,1,1,1,0,1,1,1,173],s=['c1234567','Bedroom',2,1,23,2,171,3];
const initial=JSON.stringify([[b],[s]]);
const palette=require('../tools/gt/colors.json');
const [breezers,splits]=files[page+'hml'].split('ref="sKeysList"');
assert.match(breezers,/class="roomReadings">\s*<text class="degrees">[^<]+<\/text>\s*<text class="roomPpm"/);
assert.doesNotMatch(splits,/roomReadings|roomPpm|ppmColor/);
assert.match(splits,/class="degrees"/);
function start(snapshot,trial=false,lang='ru'){
  const jobs=new Map(),routes=[],saved=[],sent=[];
  let serial=0,connection;
  const data={trial,flat:false,ac:false,get snapshot(){return snapshot;},set snapshot(value){snapshot=value;saved.push(value);}};
  const context={
    app:{terminate(){routes.push('exit')}},getApp:()=>({data}),router:{replace(r){routes.push(r.uri);}},
    require(name){assert.equal(name,'@system.storage');return {get(o){o.fail();}};},
    link:{
      start(receive,connected,fail){connection={receive,fail};connected();},
      stop(){connection=null;},
      send(body){const q=JSON.parse(body);assert.equal(q.op,'get');assert.equal(q.l,1);sent.push(q);}
    },
    setTimeout(fn,delay){jobs.set(++serial,{fn,delay});return serial;},
    clearTimeout(id){jobs.delete(id);}
  };
  const page=vm.runInNewContext('(function(){'+source+'})()',context);
  Object.assign(page,page.data,{$t:()=>lang});
  page.onShow();
  function fire(ms){
    const found=[...jobs].find(([,job])=>job.delay===ms);
    assert.ok(found,'Missing timer '+ms);
    jobs.delete(found[0]);
    found[1].fn();
    return connection;
  }
  function answer(body,id=sent.at(-1).id){
    connection.receive(JSON.stringify({v:2,id,...body}));
  }
  return {page,data,saved,sent,jobs,fire,routes,answer};
}
{
  const {routes,jobs,page,fire,saved,answer,data}=start(initial,true);
  assert.deepEqual(routes,[]);
  assert.equal(page.trial,true);
  assert.equal(page.rooms.length,0);
  fire(180);
  answer({r:[b],o:[s],c:1});
  assert.equal(page.rooms[0].name,b[1]);
  assert.equal(data.trialSnapshot,initial);
  page.refresh();
  assert.equal(data.trial,true);
  page.groupChanged({index:1});
  page.exitRooms({direction:'right'});
  assert.equal(data.trial,true);
  page.groupChanged({index:0});
  page.exitRooms({direction:'right'});
  assert.equal(data.trial,false);
  assert.equal(data.trialSnapshot,'');
  assert.equal(data.snapshot,initial);
  assert.deepEqual(saved,[]);
  assert.deepEqual(routes,['pages/index/index']);
  assert.equal(jobs.size,0);
}
{
  const {page,routes,jobs}=start(initial);
  assert.equal(page.trial,false);
  page.exitRooms({direction:'right'});
  page.exitRooms({direction:'right'});
  assert.deepEqual(routes,['exit']);
  assert.equal(jobs.size,0);
}
for(const snapshot of ['',null,'not json','[[],[[]]]']){
  const {page,routes,fire,jobs}=start(snapshot);
  assert.ok(page.info);
  fire(180).fail();
  assert.deepEqual(routes,['pages/index/index']);
  assert.equal(jobs.size,0);
}
{
  const {page,jobs,routes,sent,data}=start(initial);
  assert.equal(page.info,'');
  assert.equal(page.rooms[0].name,b[1]);
  assert.equal(page.refreshLabel,'Обновляю…');
  assert.equal(page.rooms[0].active,true);
  assert.equal(page.rooms[0].fan,3);
  assert.equal(page.rooms[0].value,'17°');
  assert.equal(page.rooms[0].ppm,'670 ppm');
  page.chooseRoom(page.bKeys[0]);
  page.chooseRoom(page.bKeys[0]);
  assert.equal(sent.length,0);
  assert.deepEqual(routes,['pages/dial/dial']);
  assert.deepEqual(JSON.parse(data.row),b);
  assert.equal(jobs.size,0);
}
for(const lang of ['ru','en']){
  const {page,fire,answer}=start(initial,false,lang);
  fire(180);
  for(const [ppm,ink] of [[799,'good'],[800,'warning'],[1199,'warning'],[1200,'danger'],[65534,'danger'],[65535,'muted'],[0,'muted'],[-1,'muted']]){
    const row=[...b];
    row[5]=ppm;
    row[15]=-1000;
    answer({r:[row],o:[s],c:ppm+2});
    const card=page.rooms[0];
    assert.equal(card.value,'–');
    assert.equal(card.ppm,ink==='muted'?'–':ppm+' ppm');
    assert.equal(card.ppmColor,palette[ink]);
    assert.equal(page.cell(page.sKeys[0],'ppm'),undefined);
    fire(5000);
  }
  answer({r:[[b[0],b[1],0,...b.slice(3)]],o:[s],c:20});
  assert.equal(page.rooms[0].ppm,'');
  assert.equal(page.rooms[0].value,'–');
  page.onHide();
}
for(const invalid of [{r:[b]},{r:[b,b],o:[s]},{r:[['bad',...b.slice(1)]],o:[s]},{r:[b],o:[s.slice(0,6)]},{r:[b],o:[[s[0],null,...s.slice(2)]]}]){
  const {page,data,saved,answer,fire,jobs}=start(initial);
  fire(180);answer(invalid);
  assert.equal(saved.length,0);
  assert.equal(data.snapshot,initial);
  assert.equal(page.rooms[0].detail,'Нет связи');
  assert.equal(page.refreshLabel,'Повторить');
  assert.equal(jobs.size,0);
}
{
  const rows=Array.from({length:4},(_,i)=>[String(10101010+i),...b.slice(1)]);
  const {page,fire,answer}=start(JSON.stringify([rows,[s]]));
  const before=page.bKeys;
  const restored=[];
  page.$refs={bKeysList:{scrollTo({index}){restored.push(index);}}};
  page.bKeysStopped(0,1);
  fire(180);
  answer({r:rows,o:[s],c:2});
  assert.equal(page.bKeys,before);
  assert.deepEqual(restored,[]);
  fire(5000);
  fire(9500);
  assert.equal(page.rooms[0].active,false);
  page.refresh();
  fire(180);
  answer({r:rows,o:[s],c:2});
  assert.equal(page.rooms[0].active,true);
  assert.deepEqual(restored,[1,1]);
  page.onHide();
}
{
  const {page,data,routes,answer,saved,sent,fire,jobs}=start(initial,false,'en');
  const old=fire(180);
  answer({r:[],o:[]},'old');
  assert.equal(saved.length,0);
  const latest=[...s];
  latest[4]=25;
  answer({r:[b],o:[latest],c:4});
  assert.equal(saved[0],JSON.stringify([[b],[latest]]));
  page.groupChanged({index:1});
  assert.equal(page.rooms[0].value,'25°');
  fire(5000);
  answer({n:4});
  assert.equal(saved.length,1);
  fire(10000);
  fire(9500);
  assert.equal(page.rooms[0].detail,'Offline');
  assert.equal(page.rooms[0].value,'25°');
  assert.deepEqual(routes,[]);
  page.refresh();
  assert.equal(page.info,'');
  fire(180);
  old.receive({id:sent.at(-1).id,v:2,r:[],o:[]});
  assert.equal(saved.length,1);
  answer({r:[],o:[latest],c:5});
  assert.equal(page.both,false);
  assert.ok(page.ac);
  assert.equal(page.refreshLabel,'Refresh');
  fire(5000);
  fire(9500);
  page.chooseRoom(page.sKeys[0]);
  assert.deepEqual(routes,['pages/climate/climate']);
  assert.deepEqual(JSON.parse(data.row),latest);
  assert.equal(jobs.size,0);
}
{
  const {page,data,answer,fire,routes,jobs}=start('[[],[]]');
  assert.equal(page.info,'Нет устройств');
  fire(180);answer({r:[],o:[],c:9});
  assert.equal(data.snapshot,'[[],[]]');
  assert.equal(page.rooms.length,0);
  fire(5000);
  fire(9500);
  assert.match(page.help,/Нет связи/);
  assert.deepEqual(routes,[]);
  page.refresh();fire(180);answer({r:[b],o:[],c:10});
  assert.equal(page.rooms[0].active,true);
  page.onHide();
  page.chooseRoom(page.bKeys[0]);
  assert.deepEqual(routes,[]);
  assert.equal(jobs.size,0);
}
console.log('Connected list snapshot, offline retry, cancellation, trial and read-only routing passed');
