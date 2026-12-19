const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=f=>fs.readFileSync(path.join(__dirname,'../watch',f),'utf8');
const files=require('../tools/watch-gt.cjs')(require('../tools/watch-i18n.cjs')(read,466),read);
const root='entry/src/main/js/MainAbility/';
const cfg=JSON.parse(files['entry/src/main/config.json']);
const pages=cfg.module.js[0].pages;
assert.deepEqual(pages,['index','rooms','dial','history','settings'].map(p=>'pages/'+p+'/'+p));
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
  assert.equal(page.caption,lang==='ru'?'Подключить':'Connect');
  assert.equal(timers.size,0);
  page.connect();page.connect();
  assert.equal(timers.size,1);
  page.onHide();
  assert.equal(timers.size,0);
  page.onShow();page.connect();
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
const link=instance(files[root+'common/link.js'],{engine,peer});
function start(){link.start(()=>replies++,()=>accepted++,()=>failed++,true)}
start();link.stop();version('5.0.4.401');assert.equal(accepted,0);
start();version('5.0.4.401');recv({isRegister:true});assert.equal(accepted,1);
link.send('{"op":"get"}',()=>failed++);assert.equal(failed,0);
recv({message:'{}'});link.stop();recv({message:'{}'});assert.equal(replies,1);
start();version('');assert.equal(failed,1);
console.log('GT startup, routes, RU/EN, transport lifecycle and offline checks passed');
