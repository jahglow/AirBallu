const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {inflateSync}=require('node:zlib');
const read=f=>fs.readFileSync(path.join(__dirname,'../watch',f),'utf8');
const {files,gt,demo}=require('../tools/watch-i18n.cjs').project(read,['--gt','--demo']);
const root='entry/src/main/js/MainAbility/';
const routes=JSON.parse(files['entry/src/main/config.json']).module.js[0].pages;
assert.ok(gt&&demo);
for(const [file,source] of Object.entries(files)){
  if(file.endsWith('.js'))assert.doesNotMatch(source,/wearengine|io\.airdial|@system\.(fetch|storage|request|bluetooth)/i,file);
}

const demoDir=root+'common/demo/';
assert.deepEqual(Object.keys(files).filter(name=>name.startsWith(demoDir)),[demoDir+'wash.png']);
const wash=files[demoDir+'wash.png'];
assert.equal(wash.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
const width=wash.readUInt32BE(16),height=wash.readUInt32BE(20);
assert.deepEqual([width,height],[16,235]);
const offset=wash.indexOf('IDAT'),stride=1+4*width;
const pixels=inflateSync(wash.subarray(offset+4,offset+4+wash.readUInt32BE(offset-4)));
assert.equal(pixels.length,stride*height);
const pixel=(x,y)=>pixels.readUInt32BE(y*stride+1+4*x);
assert.equal(pixel(0,0),0);
assert.equal(pixel(0,height-1),255);
for(let y=0;y<height;y++){
  assert.equal(pixels[y*stride],0);
  const alpha=pixel(0,y)&255;
  if(y)assert.ok(alpha>=pixel(0,y-1));
  for(let x=0;x<width;x++)assert.equal(pixel(x,y),alpha);
}
const css=files[root+'pages/dial/dial.css'];
assert.match(css,/\.cap \{[^}]*border-radius:48px/);
const legend=['indoor','outside','coarse'].map(name=>css.match(new RegExp('\\.'+name+'\\s*\\{[^}]*color:\\s*(#[a-f0-9]{6})','i'))[1]);
assert.equal(new Set(legend).size,3);
const historyData=vm.runInNewContext(files[root+'common/link.js'].split('export default')[0]+'\nanswer',{getApp:()=>({data:{}})});
function checkCharts(view,id){
  const read=z=>historyData({op:'history',d:id,z});
  const {a:air,b:intake}=read(6);
  const {a:indoor,b:outdoor,c:coarse}=read(7);
  const percent=(values,low,high)=>Array.from(values,v=>Math.round((v-low)*100/(high-low)));
  const ceiling=(values,step)=>Math.ceil(Math.max(...values)/step)*step;
  for(const line of [false,true]){
    const {xAxis:x,yAxis:y}=view.axes(line);
    assert.deepEqual([x.min,x.max,y.min,y.max],[0,line?24:12,0,100]);
    if(!line)assert.equal(x.axisTick,12);
  }
  function bars(name,expected){
    const sets=view.plot(name);
    assert.deepEqual(Array.from(sets,s=>s.data.length),[12,12]);
    assert.match(sets[0].fillColor,/^#[a-f0-9]{6}$/i);
    assert.equal(sets[0].fillColor,sets[1].fillColor);
    const hours=Array.from(sets[0].data,(v,i)=>[v,sets[1].data[i]]).flat();
    assert.deepEqual(hours,expected,id+' '+name);
  }
  bars('co2',percent(air.h,0,ceiling(air.h,100)));
  bars('intake',percent(intake.h,Math.min(...intake.h)-5,Math.max(...intake.h)+5));
  const pm=view.plot('particles');
  assert.deepEqual(Array.from(pm,s=>s.strokeColor),legend);
  const max=ceiling(coarse.h,5);
  for(const [i,series] of [indoor,outdoor,coarse].entries()){
    assert.equal(pm[i].data.length,24);
    assert.deepEqual([...pm[i].data],percent(series.h,0,max),id+' PM '+i);
  }
}

for(const lang of ['ru','en']){
  let now=10000,serial=0,uri,view;
  const jobs=new Map();
  function schedule(fn,ms,repeat=false){
    jobs.set(++serial,{fn,at:now+ms,period:repeat?ms:0});
    return serial;
  }
  function advance(ms){
    const until=now+ms;
    for(let i=0;i<5000;i++){
      const next=[...jobs].sort((a,b)=>a[1].at-b[1].at)[0];
      if(!next||next[1].at>until){now=until;return;}
      const [id,job]=next;
      now=job.at;
      if(job.period)job.at+=job.period;else jobs.delete(id);
      job.fn();
    }
    assert.fail('Timer loop');
  }
  const router={replace(route){assert.equal(uri,undefined);uri=route.uri;}};
  const context={
    Date:class extends Date {constructor(){super(now);} static now(){return now;}},getApp:()=>app,router,
    require(name){assert.equal(name,'@system.router');return router;},
    device:{getInfo({success}){success({screenShape:'circle',windowWidth:466,windowHeight:466});}},
    setTimeout:schedule,setInterval:(fn,ms)=>schedule(fn,ms,true),
    clearTimeout:id=>jobs.delete(id),clearInterval:id=>jobs.delete(id)
  };
  function load(name){
    const filename=root+name+'.js';
    const code=files[filename].replace(/^import \w+ from '(?:@system\.(?:router|device|app)|\.\.\/\.\.\/common\/link\.js)';$/gm,'')
      .replace('export default','return');
    return vm.runInNewContext('(function(){'+code+'})()',{...context},{filename});
  }
  const app=load('app'),data=app.data;
  app.onCreate();
  context.link=load('common/link');
  const send=context.link.send;
  context.link.send=function(body,fail){
    assert.equal(JSON.parse(body).op,'get');
    send(body,fail);
  };
  function enter(name){
    const route='pages/'+name+'/'+name;
    assert.ok(routes.includes(route));
    if(view){
      assert.equal(uri,route);
      view.onHide();
      view.onDestroy();
      assert.equal(jobs.size,0,'Timers leaked before '+name);
    }
    uri=undefined;
    view=load(route);
    Object.assign(view,view.data,{$t:()=>lang,$refs:{options:{scrollTo(){}}}});
    view.onInit();
    view.onReady();
    view.onShow();
  }
  const db=()=>JSON.parse(data.demo);
  const pending=()=>JSON.parse(data.changed);
  function rooms(){
    enter('rooms');
    advance(100);
    assert.equal(view.screen,0);
    assert.equal(view.both,true);
    assert.equal(data.changed,'');
    assert.equal(view.rooms.length,4);
    assert.equal(view.rooms[1].name,lang==='ru'?'Детская':'Nursery');
  }
  function open(id){
    const ac=id.startsWith('s');
    view.groupChanged({index:+ac});
    const item=view.rooms.find(r=>r.id===id);
    assert.ok(item,id);
    const key=(ac?view.sKeys:view.bKeys).find(k=>view.cell(k,'id')===item.id);
    assert.ok(key!==undefined);
    view.chooseRoom(key);
    assert.deepEqual(JSON.parse(data.row),db()[id[0]][+id[1]-1]);
    enter(ac?'climate':'dial');
    assert.equal(view.ac,ac);
    assert.equal(view.room,item.name);
    assert.equal(view.screen,1);
    assert.equal(view.panel,0);
  }
  function settings(){
    if(!view.ac){
      view.airChart();
      assert.equal(view.panel,1);
      assert.equal(view.screen,2);
      assert.equal(view.chartIndex,0);
      const hour=new Date(now).getHours(),label=h=>String(h).padStart(2,'0')+':00';
      assert.deepEqual(view.hours.split(/ +/),[label(hour),label((hour+12)%24),label(hour)]);
      view.nextChart();
      assert.equal(view.chartIndex,1);
      const row=JSON.parse(data.row);
      checkCharts(view,row[0]);
      assert.equal(+view.ppm,row[5]);
      assert.equal(+view.lastIntake.replace(',','.'),row[15]/10);
      assert.deepEqual([view.p1,view.p2,view.p3].map(v=>+v.split('\n')[1]),[row[6],row[6]*2,row[6]*3]);
    }
    view.turn({index:view.ac?1:2});
    assert.equal(view.screen,3);
    view.exitDial({direction:'right'});
    assert.equal(uri,undefined);
  }
  function action(key){
    const indexes=view.menuRows.concat(view.filterRows||[]);
    const item=indexes.find(i=>view.command(i).key===key);
    assert.ok(Number.isInteger(item),'Missing action '+key);
    assert.equal(indexes[item],item);
    return {i:item,...view.command(item)};
  }
  const choose=key=>view.choose(action(key).i);
  function interruptedScroll(list,index){
    const before=JSON.stringify(list);
    view.stopped(0,1);
    advance(30);
    view.stopped(0,index);
    if(view.panelChanged)view.panelChanged({index:view.panel});
    assert.equal(view.rail,Math.round((38-view.railSize)*index/(list.length-3)));
    advance(350);
    const height=Math.round(38*3/list.length);
    assert.equal(view.railSize,height);
    assert.equal(view.rail,Math.round((38-height)*index/(list.length-3)));
    assert.equal(JSON.stringify(list),before,'Scrolling must not resize or rebuild the rows');
  }
  function dial(){
    view.panelChanged({index:view.panel-1});
    if(!view.ac){assert.equal(view.screen,2);view.back();}
    assert.equal(view.screen,1);
    assert.equal(view.panel,0);
  }
  function save(id){
    const expected=db(),i=+id[1]-1;
    const [row,extras,last,end]=pending();
    assert.equal(row[0],id);
    expected[id[0]][i]=row;
    if(id[0]==='s')expected.g[i]=extras;
    else {expected.f[i]=extras;expected.last[i]=last;expected.end[i]=end;}
    expected.rev++;
    view.inspectSwipe({direction:'right'});
    view.inspectSwipe({direction:'right'});
    rooms();
    assert.deepEqual(db(),expected);
    assert.equal(view.rooms[i].id,id);
    assert.equal(view.rooms[i].active,row[2]>0);
  }

  enter('index');
  advance(1000);
  rooms();
  interruptedScroll(view.rooms,0);
  view.companion();
  assert.equal(view.qrOpen,true);
  assert.equal(view.qrLabel,lang==='ru'?'Скачать приложение':'Download the app');
  view.closeQr({index:1});
  assert.equal(view.qrOpen,true);
  view.closeQr({index:0});
  assert.equal(view.qrOpen,false);
  for(const id of ['b1','b2','b3','b4','s1','s2','s3','s4']){
    const before=db(),i=+id[1]-1;
    open(id);
    const ac=view.ac,key=ac?'h':'i',old=ac?before.g[i][0]:before.b[i][8];
    if(ac&&!before.s[i][2])view.power();
    settings();
    if(!ac&&!before.b[i][2])choose('p');
    assert.equal(action(key).old,old);
    choose(key);
    assert.equal(action(key).old,1-old);
    const [row,extras]=pending();
    assert.ok(row[2]>0);
    assert.equal(ac?extras[0]:row[8],1-old);
    assert.deepEqual(db(),before);
    view.onHide();
    assert.equal(jobs.size,0);
    view.onShow();
    assert.equal(view.screen,3);
    assert.equal(action(key).old,1-old,'Resuming '+id);
    const second=ac?'v':'u',next=action(second).value;
    choose(second);
    assert.equal(ac?pending()[1][1]:pending()[0][9],next);
    assert.equal(ac?pending()[1][0]:pending()[0][8],1-old,'Second option lost first on '+id);
    dial();
    save(id);
    open(id);
    settings();
    assert.equal(action(key).old,1-old);
    assert.equal(action(second).old,next);
    dial();
    view.inspectSwipe({direction:'right'});
    view.inspectSwipe({direction:'right'});
    rooms();
    assert.equal(db().rev,before.rev+1);
  }

  open('b3');
  settings();
  assert.deepEqual([...view.menuRows,...view.filterRows],Array.from({length:view.actionCount},(_,i)=>i));
  assert.deepEqual(Array.from(view.filterRows,i=>view.command(i).key),['F','P']);
  const menuRows=view.menuRows;
  assert.equal(view.railMove,undefined);
  view.turn({index:1});
  view.turn({index:2});
  assert.equal(view.menuRows,menuRows);
  const song=action('l').value;
  choose('l');
  assert.ok(action('l').mark.endsWith('…'));
  advance(30);
  dial();
  view.exitDial({direction:'right'});
  assert.equal(uri,undefined);
  advance(1969);
  assert.equal(data.changed,'');
  advance(1);
  assert.equal(pending()[0][11],song);
  save('b3');

  open('s2');
  settings();
  assert.equal(view.railMove,undefined);
  assert.equal(view.stopped,undefined);
  assert.ok(view.menuRows.length>3);
  dial();
  const target=+view.target;
  view.rightStart({globalX:330,globalY:250});
  view.move({globalX:270,globalY:247});
  view.finish({globalX:270,globalY:247});
  assert.equal(view.panel,0);
  assert.equal(+view.target,target);
  assert.equal(uri,undefined);
  advance(300);
  view.rightStart({globalX:330,globalY:250});
  view.move({globalX:318,globalY:232});
  assert.equal(+view.target,target+1);
  assert.equal(data.changed,'');
  view.move({globalX:235,globalY:218});
  assert.equal(view.panel,0);
  view.cancel();
  assert.equal(+view.target,target);
  assert.equal(data.changed,'');
  view.rightSwipe({direction:'up'});
  assert.equal(pending()[0][4],target+1);
  save('s2');

  open('b1');
  settings();
  assert.match(action('a').icon,/\/wind\.png$/);
  const start=now,mode=db().b[0][2];
  choose('m');
  assert.equal(pending()[0][2],4);
  assert.equal(pending()[3],start+900000);
  dial();
  assert.equal(view.countdown,'15:00');
  advance(12500);
  assert.equal(view.countdown,'14:48');
  save('b1');
  advance(10000);
  open('b1');
  assert.equal(view.countdown,'14:38');
  advance(start+900000-now-1);
  assert.equal(view.countdown,'0:01');
  advance(1);
  assert.equal(view.countdown,'');
  assert.equal(pending()[0][2],mode);
  assert.equal(pending()[3],0);
  save('b1');

  open('b1');
  settings();
  choose('m');
  dial();
  save('b1');
  assert.equal(db().b[0][2],4);
  advance(900100);
  assert.equal(db().b[0][2],mode,'List refresh after turbo deadline');
  assert.equal(db().end[0],0);
  open('b2');
  settings();
  const levels=db().f[1];
  for(const [index,key] of ['F','P'].entries()){
    const previous=data.changed;
    choose(key);
    assert.equal(view.screen,4);
    assert.ok(view.resetName.includes(levels[index]+'%'));
    assert.equal(data.changed,previous);
    view.back();
    assert.equal(view.screen,3);
    view.resetYes();
    assert.equal(data.changed,previous);
    choose(key);
    view.resetYes();
    assert.equal(view.screen,3);
    levels[index]=100;
    assert.deepEqual(pending()[1],levels);
    assert.equal(action(key).enabled,false);
    choose(key);
    assert.equal(view.screen,3);
  }
  dial();
  save('b2');

  open('b4');
  view.particleChart();
  assert.equal(view.panel,1);
  assert.equal(view.screen,2);
  assert.equal(view.chartIndex,2);
  for(const index of [1,0,1,2]){
    view.chartChanged({index});
    assert.equal(view.chartIndex,index);
    assert.equal(view.screen,2);
  }
  view.back();
  view.airChart();
  assert.equal(view.chartIndex,0);
  view.nextChart();
  assert.equal(view.chartIndex,1);
  view.nextChart();
  assert.equal(view.chartIndex,2);
  view.back();
  view.exitDial({direction:'right'});
  rooms();
  view.onHide();
  view.onDestroy();
  app.onDestroy();
  assert.equal(jobs.size,0);
}
const groups=files[root+'pages/rooms/rooms.hml'];
assert.match(groups,/<swiper class="groups"/);
assert.equal(groups.split('<list class="devices"').length-1,2);
assert.match(groups,/grab:swipe="exitRooms"/);
assert.match(groups,/<qrcode class="code"/);
assert.doesNotMatch(groups,/GitHub · APK|class="close"/);
const hml=files[root+'pages/dial/dial.hml'];
assert.equal(hml.split('class="hours"').length-1,3);
assert.doesNotMatch(hml,/\$item\.(?:span|zoom)/);
assert.equal((hml.match(/on:swipe="(?:left|right)Swipe"/g)||[]).length,2);
const history=hml.match(/<swiper [^>]*on:change="chartChanged"[^>]*>[\s\S]*?<\/swiper>/)?.[0];
assert.ok(history,'History swiper missing');
assert.match(history,/vertical="true"/);
assert.match(history,/index="{{chartIndex}}"/);
assert.match(hml,/on:click="particleChart"/);
assert.equal(hml.split('on:swipe="inspectSwipe"').length-1,2);
assert.match(hml,/<div class="readForward" on:swipe="inspectSwipe" on:click="particleChart">/);
assert.doesNotMatch(hml,/on:swipe="exitDial"/);
assert.doesNotMatch(history,/<canvas\b|plotBase/);
const pages=[...history.matchAll(/<stack\b[^>]*>([\s\S]*?)<\/stack>/g)];
assert.equal(pages.length,3);
for(const [i,id] of ['co2','intake','particles'].entries()){
  const page=pages[i][1],line=id==='particles';
  assert.equal(page.split('class="hours"').length-1,1);
  assert.ok(page.includes(line?'class="keys"':'{{'+id+'Range}}'));
  assert.match(page,/<div class="cap">/);
  assert.equal(page.split('<image ').length-1,1);
  assert.match(page,/src="\/common\/demo\/wash\.png"/);
  const plots=page.match(/<chart\b[^>]*>/g)||[];
  assert.equal(plots.length,1);
  assert.ok(plots[0].includes(`type="${line?'line':'bar'}"`));
  assert.ok(plots[0].includes(`options="{{axes(${line})}}"`));
  assert.ok(plots[0].includes(`datasets="{{plot('${id}')}}"`));
}
assert.match(history,/PM2\.5/);
assert.match(history,/PM10/);
console.log('GT offline deck OK (ru/en, 8 devices, navigation, resume, scroll, options, charts, turbo, filters)');
