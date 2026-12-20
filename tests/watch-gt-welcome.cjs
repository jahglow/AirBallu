const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,'../watch',name),'utf8');
const {files}=require('../tools/watch-i18n.cjs').project(read,['--gt','--paired','--round=466']);
const palette=require('../tools/gt/colors.json');
const root='entry/src/main/js/MainAbility/pages/index/index.';
const markup=files[root+'hml'];
assert.match(markup,/<qrcode [^>]*value="https:\/\/github.com\/jahglow\/AirBallu\/releases\/latest"/);
assert.match(markup,/<input [^>]*type="button"[^>]*on:click="demo"/);
assert.match(markup,/<div class="retryPhone" on:click="refresh">/);
assert.match(markup,/<image class="resetIcon" src="\/common\/art\/recirc.png"/);
assert.match(markup,/<text class="status">{{status}}<\/text>/);
assert.doesNotMatch(markup,/<text [^>]*on:click="refresh"/);
for(const size of ['--round=466','--fit']){
  const screen=require('../tools/watch-i18n.cjs').project(read,['--gt','--paired',size]).files;
  assert.match(screen[root+'hml'],/^<div class="welcome" on:swipe="exitApp">/);
  assert.match(screen[root+'js'],/import app from '@system\.app'/);
  const css=screen[root+'css'];
  const px=(cls,key)=>Number(css.split('.'+cls+' {')[1].split('}')[0].split(key+':')[1].split('px')[0]);
  assert.ok(css.split('.code {')[1].split('}')[0].includes(' color:'+palette.accent+'; background-color:'+palette.black+';'));
  assert.ok(css.split('.paper {')[1].split('}')[0].includes('background-color:'+palette.black+';'));
  const dial=screen['entry/src/main/js/MainAbility/pages/dial/dial.css'];
  for(const name of ['reset','resetIcon']){
    const rule=dial.split('.'+name+' {')[1].split('}')[0].replace(/ margin-(?:left|top):\d+px;/g,'');
    assert.equal(css.split('.'+name+' {')[1].split('}')[0],rule);
  }
  assert.ok(px('retryPhone','height')>px('reset','height'));
  assert.equal(px('retryPhone','height'),px('retryPhone','width'));
  assert.equal(px('reset','height'),2*px('reset','border-radius'));
  assert.ok(px('retryPhone','height')>=64&&px('trial','height')>=64);
  assert.ok(px('options','width')-px('retryPhone','width')-px('trial','width')>=16);
  const height=px('content','padding-top')+['title','paper','status','options'].reduce((sum,cls)=>sum+px(cls,'height'),0)+px('options','margin-top');
  assert.ok(height<px('content','height'));
}
const source=files[root+'js'].replace(/^import .*$/gm,'').replace('export default','return');
const rows=[[['abcde001','Кабинет',1,...Array(13).fill(0)]],[['abcde002','Bedroom',2,1,23,2,164,39]]];
const snapshot=JSON.stringify(rows);
const rooms='pages/rooms/rooms';
function launch(lang,cache='',disk={},errors={}){
  const data={trial:true,snapshot:cache,demo:'old',trialSnapshot:'old',row:'old',ac:true};
  const routes=[],starts=[],sends=[],jobs=new Map();
  let now=0,serial=0,stops=0;
  const store={
    get({key,success}){success(disk[key]||'');},
    set({key,value,success}){disk[key]=value;success(true);}
  };
  const page=vm.runInNewContext('(function(){'+source+'})()',{
    app:{terminate(){routes.push('exit');}},
    getApp:()=>({data}),Date:{now:()=>now},
    require(name){assert.equal(name,'@system.storage');return store;},
    router:{replace({uri}){routes.push(uri);}},
    link:{
      start(receive,connected,fail,ru){starts.push({receive,connected,fail,ru});if(errors.start)throw Error('Missing engine');},
      send(body,fail){sends.push({...JSON.parse(body),fail});if(errors.send)throw Error('Failed to send');},
      stop(){stops++;if(errors.stop)throw Error('Failed to stop');}
    },
    setTimeout(fn,delay){jobs.set(++serial,{fn,at:now+delay});return serial;},
    clearTimeout(id){jobs.delete(id);}
  });
  Object.assign(page,page.data,{$t:()=>lang});
  page.onReady();
  page.onShow();
  function advance(ms){
    const end=now+ms;
    for(let i=0;i<100;i++){
      const next=[...jobs].sort((a,b)=>a[1].at-b[1].at)[0];
      if(!next||next[1].at>end){now=end;return;}
      const [id,job]=next;
      jobs.delete(id);
      now=job.at;
      job.fn();
    }
    assert.fail('Unexpected retry loop');
  }
  function finish(uri,count){
    page.onHide();
    page.onDestroy();
    advance(60000);
    assert.deepEqual(routes,uri?[uri]:[]);
    assert.equal(stops,count);
    assert.equal(jobs.size,0);
    assert.equal(starts.length,count);
  }
  return {page,data,routes,starts,sends,advance,finish};
}
for(const lang of ['ru','en']){
  for(const ms of [0,100,1000]){
    const root=launch(lang);
    root.advance(ms);
    for(const direction of ['left','up','down'])root.page.exitApp({direction});
    assert.deepEqual(root.routes,[]);
    if(ms===1000)root.starts[0].connected();
    root.page.exitApp({direction:'right'});
    root.page.exitApp({direction:'right'});
    root.page.demo();
    root.page.refresh();
    if(ms===1000){
      root.starts[0].receive({id:root.sends[0].id,v:2,r:rows[0],o:rows[1]});
      root.starts[0].fail();
      root.sends[0].fail();
    }
    root.advance(30000);
    assert.equal(root.data.snapshot,'');
    root.finish('exit',ms===1000?1:0);
  }
  const memory=launch(lang,snapshot);
  assert.deepEqual(memory.routes,[rooms]);
  assert.equal(memory.data.trial,false);
  memory.finish(rooms,0);
  const fast=launch(lang);
  fast.advance(20);
  assert.equal(fast.page.visible,true);
  assert.equal(fast.page.label,lang==='ru'?'Демо':'Demo');
  fast.page.demo();
  fast.page.demo();
  assert.deepEqual(fast.data,{trial:true,snapshot:'',demo:'',trialSnapshot:'',row:'',ac:false});
  fast.finish(rooms,0);

  const disk={};
  const {page,data,routes,starts,sends,advance,finish}=launch(lang,'{',disk);
  page.onShow();
  advance(100);
  assert.equal(starts.length,0);
  advance(500);
  assert.equal(starts.length,1);
  assert.equal(starts[0].ru,lang==='ru');
  starts[0].connected();
  starts[0].connected();
  assert.equal(sends.length,1);
  const {id,fail,...request}=sends[0];
  assert.ok(id);
  assert.deepEqual(request,{v:2,op:'get',l:1,b:1});
  const answer={id,v:2,r:rows[0],o:rows[1]};
  for(const bad of ['{',null,{...answer,v:1},{...answer,id:'stale'},{...answer,o:null},{...answer,r:[[]]}]){
    starts[0].receive(bad);
    assert.equal(routes.length,0);
    assert.equal(data.snapshot,'');
  }
  fail();
  page.refresh();
  page.refresh();
  advance(600);
  assert.equal(starts.length,1);
  assert.equal(sends.length,1);
  assert.equal(page.status,lang==='ru'?'Нет связи с телефоном':'Phone offline');
  page.refresh();
  page.refresh();
  advance(100);
  assert.equal(starts.length,1);
  assert.equal(sends.length,2);
  assert.notEqual(sends[1].id,id);
  starts[0].receive(answer);
  fail();
  assert.equal(data.snapshot,'');
  sends[1].fail();
  advance(16000);
  assert.equal(sends.length,3);
  assert.equal(starts.length,1);
  starts[0].fail();
  starts[0].receive({...answer,id:sends[2].id});
  advance(700);
  page.refresh();
  advance(100);
  assert.equal(starts.length,2);
  starts[1].connected();
  starts[1].connected();
  starts[0].fail();
  starts[1].receive(answer);
  assert.equal(routes.length,0);
  assert.equal(sends.length,4);
  starts[1].receive(JSON.stringify({...answer,id:sends[3].id}));
  assert.equal(data.snapshot,snapshot);
  starts[1].fail();
  page.demo();
  advance(5);
  finish(rooms,2);
  const restored=launch(lang,'',disk);
  restored.advance(50);
  assert.equal(restored.data.snapshot,snapshot);
  restored.finish(rooms,0);

  const trial=launch(lang);
  trial.advance(1000);
  trial.starts[0].connected();
  trial.page.demo();
  trial.page.exitApp({direction:'right'});
  trial.starts[0].receive({...answer,id:trial.sends[0].id});
  trial.starts[0].fail();
  trial.page.refresh();
  assert.equal(trial.data.snapshot,'');
  trial.finish(rooms,1);
  const timed=launch(lang);
  timed.advance(28000);
  assert.equal(timed.starts.length,2);
  timed.finish(null,2);
  const error=launch(lang,'',{},{start:true,stop:true});
  error.advance(1000);
  assert.equal(error.starts.length,1);
  error.page.refresh();
  error.page.refresh();
  error.advance(1000);
  assert.equal(error.starts.length,2);
  error.page.demo();
  error.finish(rooms,2);
  const broken=launch(lang,'',{},{send:true});
  broken.advance(1000);
  broken.starts[0].connected();
  broken.advance(650);
  for(let n=0;n<100;n++){
    broken.page.refresh();
    broken.page.refresh();
    broken.advance(800);
  }
  assert.equal(broken.sends.length,101);
  assert.equal(new Set(broken.sends.map(entry=>entry.id)).size,101);
  broken.page.demo();
  broken.finish(rooms,1);
  const early=launch(lang);
  early.advance(20);
  early.page.refresh();
  early.page.demo();
  early.finish(rooms,0);
  const hidden=launch(lang,'',disk);
  hidden.finish(null,0);
}
console.log('Welcome RU/EN, snapshots, QR, trial isolation, retries and stale callbacks passed');
