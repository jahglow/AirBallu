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
