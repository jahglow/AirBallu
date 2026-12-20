const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const createList=require('../tools/watch-ui/list.cjs');
const {project}=require('../tools/watch-i18n.cjs');
const read=f=>fs.readFileSync(path.join(__dirname,'../watch',f),'utf8');

for(const shape of ['', '--round=390','--round=408','--round=454','--round=466','--fit']){
  for(const mode of ['','--demo','--paired']){
    const {files}=project(read,['--gt',mode,shape].filter(Boolean));
    const key='entry/src/main/js/MainAbility/pages/rooms/rooms.';
    const html=files[key+'hml'],js=files[key+'js'];
    assert.doesNotMatch(html+js+files[key+'css'],/rail|listThumb|flatThumb|scrollbar|on:touch(start|move|end)/i);
    assert.match(html,/class="position".*navShape/);
    if(!mode)continue;
    assert.equal(html.match(/on:scrollend=/g).length,2);
    for(const group of ['bKeys','sKeys']){
      assert.ok(html.includes('ref="'+group+'List" on:scrollend="'+group+'Stopped"'));
      assert.ok(js.includes(group+'Stopped:function'));
    }
    assert.match(html,/class="position".*hints/);
  }
}

const config={display:{width:360,height:440},rowHeight:80,visibleRows:4,contentWidth:320,back:'goBack',idleMs:1400};
const list=createList(config);
assert.equal(list.viewportHeight,320);
assert.throws(()=>createList({...config,rowHeight:120}),/geometry/);
assert.throws(()=>createList({...config,back:'bad name'}),/binding/);
assert.equal(list.events,'grab:swipe="goBack"');
const timers=new Map();
let serial=0;
const page=vm.runInNewContext(list.runtime+'({'+list.fields+'show:showHints,stop:stopHints})',{
  setTimeout(fn,ms){assert.equal(ms,1400);timers.set(++serial,fn);return serial;},
  clearTimeout(id){timers.delete(id);}
});
page.show(page);
page.show(page);
assert.equal(timers.size,1);
timers.get(serial)();
timers.clear();
assert.equal(page.hints,false);
page.show(page);
assert.equal(page.hints,true);
page.stop();
assert.equal(timers.size,0);
console.log('GT and FIT native device lists, scrollend bindings and page hint lifecycle passed');

for(const shape of ['--round=466','--fit']){
  const {files}=project(read,['--gt','--paired',shape,'--settings-rail']);
  const prefix='entry/src/main/js/MainAbility/pages/';
  assert.equal(JSON.parse(files['entry/src/main/config.json']).app.version.code,1000057);
  assert.doesNotMatch(files[prefix+'rooms/rooms.hml'],/listThumb|listRail/);
  for(const name of ['dial','climate']){
    const html=files[prefix+name+'/'+name+'.hml'];
    assert.match(html,shape==='--fit'?/<div class="listThumb"/:/<progress type="arc" class="listThumb"/);
    assert.match(html,/on:scrollend="railStopped"/);
    assert.match(html,/class="menuHeader"/);
  }
  const opts=require('../tools/gt/lists.cjs')(shape==='--fit'?408:466,shape==='--fit').settings;
  const rail=require('../tools/watch-ui/settings-rail.cjs')(opts,shape==='--fit'?408:466,shape==='--fit');
  const vmPage=vm.runInNewContext(rail.runtime+'({actionCount:11,'+rail.fields+rail.methods+'})',{showHints(){}});
  vmPage.railStopped(0,0);
  assert.ok(vmPage.railSize>0);
  vmPage.railStart({globalY:325,globalX:210});
  vmPage.railMove({globalY:127,globalX:219});
  assert.ok(vmPage.rail>0);
  vmPage.railStopped(0,11);
  assert.equal(vmPage.rail+vmPage.railSize,shape==='--fit'?133:38);
}
