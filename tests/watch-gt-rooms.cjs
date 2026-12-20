const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=f=>fs.readFileSync(path.join(__dirname,'../watch',f),'utf8');
const {files}=require('../tools/watch-i18n.cjs').project(read,['--gt']);
const root='entry/src/main/js/MainAbility/',page=root+'pages/rooms/rooms.';
require('../tools/gt/stock-rooms.cjs').demo(files,root);
const html=files[page+'hml'];
assert.match(html,/class="groups"[^>]*index="{{both\?groupIndex:0}}"/);
assert.doesNotMatch(html,/rail|touchmove/i);
for(const key of ['bKeys','sKeys']){
  assert.ok(html.includes('if="{{'+key+'.length>0}}"'));
  assert.ok(html.includes('on:scrollend="'+key+'Stopped"'));
}
function instance(code,bindings){
  return vm.runInNewContext('(function(){'+code.replace(/^import .*$/gm,'').replace('export default','return')+'})()',bindings);
}
for(const lang of ['ru','en']){
  const app=instance(files[root+'app.js'],{}),jobs=new Map(),restored=[];
  let serial=0,ticket,reply,exits=0,opened='';
  const list=instance(files[page+'js'],{
    getApp:()=>app,app:{terminate(){exits++;}},
    router:{replace({uri}){opened=uri;}},
    link:{
      start(receive,connected){reply=receive;connected();},
      stop(){},
      send(body){ticket=JSON.parse(body).id;}
    },
    setTimeout(fn,delay){jobs.set(++serial,{fn,delay});return serial;},
    clearTimeout(id){jobs.delete(id);}
  });
  const ref=key=>({scrollTo({index}){restored.push([key,index]);}});
  Object.assign(list,list.data,{$t:()=>lang,$refs:{bKeysList:ref('b'),sKeysList:ref('s')}});
  function start(){
    const match=[...jobs].find(([,job])=>job.delay===180);
    assert.ok(match);
    jobs.delete(match[0]);
    match[1].fn();
  }
  function populate(b,s){
    list.refresh();
    const rows=(names,size)=>names.map(id=>[id,id,1,...Array(size-3).fill(0)]);
    reply(JSON.stringify({id:ticket,v:1,r:rows(b,16),o:rows(s,8),c:serial}));
    assert.equal(list.both,Boolean(b.length&&s.length));
    for(const [keys,ids] of [[list.bKeys,b],[list.sKeys,s]]){
      assert.deepEqual(Array.from(keys,k=>list.cell(k,'id')),ids);
    }
    assert.deepEqual(Array.from(list.rooms,r=>r.id),list.ac?s:b);
  }
  list.onShow();
  start();
  populate([],[]);
  assert.equal(list.info,lang==='ru'?'Нет устройств':'No devices');
  assert.ok(list.retry&&list.help);
  populate([],['x']);
  assert.ok(list.ac);
  assert.equal(list.info+list.retry+list.help,'');
  list.groupChanged({index:0});
  assert.ok(list.ac);
  list.exitRooms({direction:'right'});
  assert.equal(exits,1);
  populate(['a','b','c','d'],[]);
  assert.ok(!list.ac);
  const old=list.bKeys[1];
  list.bKeysStopped(0,1);
  populate(['a','x','c','d'],['x','y']);
  assert.deepEqual(restored,[['b',1]]);
  assert.equal(list.cell(old,'id'),undefined);
  list.chooseRoom(old);
  list.chooseRoom(list.sKeys[0]);
  assert.equal(opened,'');
  list.groupChanged({index:1});
  assert.ok(list.ac);
  populate(['a','b','c','d'],['x','y','z','w']);
  list.bKeysStopped(0,3);
  list.sKeysStopped(0,1);
  for(const invalid of [-1,4,undefined,NaN,Infinity,'0',0.1]){
    list.bKeysStopped(0,invalid);
    list.sKeysStopped(0,invalid);
  }
  restored.length=0;
  populate(['a','b','c','d'],['x','y','z','w']);
  assert.deepEqual(restored,[['b',1],['s',1]]);
  list.bKeysStopped(0,0);
  restored.length=0;
  populate(['a','b','c','d'],['x','y','z','w']);
  assert.deepEqual(restored,[['s',1]]);
  list.sKeysStopped(0,0);
  list.bKeysStopped(0,1);
  list.groupChanged({index:0});
  restored.length=0;
  populate(['a'],['x','y','z','w']);
  assert.deepEqual(restored,[]);
  list.groupChanged({index:1});
  list.sKeysStopped(0,1);
  list.fail('offline');
  assert.ok(list.rooms.every(row=>!row.active&&row.value==='–'));
  list.chooseRoom(list.sKeys[1]);
  assert.equal(opened,'');
  start();
  populate(['b','a'],['z','x','w']);
  list.chooseRoom(list.sKeys[2]);
  assert.equal(opened,'pages/dial/dial');
  assert.equal(JSON.parse(app.data.row)[0],'w');
  assert.equal(app.data.ac,true);
  list.onHide();
  assert.equal(jobs.size,0);
}
console.log('GT groups, variable lengths, cached retry, duplicate cross-group IDs, scroll position and taps passed');
