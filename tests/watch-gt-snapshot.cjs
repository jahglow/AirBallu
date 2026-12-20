const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../tools/gt/snapshot.js'),'utf8');
const records=new Map();
const b=Array.from({length:4},(_,i)=>['abcd000'+i,'𐐀'.repeat(32),1,i,18,723,4,0,1,1,0,0,2,2,1,-1000]);
const s=Array.from({length:4},(_,i)=>['abcd001'+i,'Рабочий кабинет',2,1,22,3,179,12]);
const text=JSON.stringify([b,s]);
let failAt,loads=0,writes=0;
function runtime(opts={}){
  const events=new Map();
  let time=0,seq=0;
  function later(fn,ms=0){events.set(++seq,{fn,t:time+ms});return seq;}
  function run(){
    while(events.size){
      const [id,e]=[...events].sort((a,b)=>a[1].t-b[1].t)[0];
      events.delete(id);
      time=e.t;
      e.fn();
      assert.ok(seq<10000);
    }
  }
  const state=opts.state||{trial:false,snapshot:'',snapshotDirty:false};
  const store={
    get(o){
      if(opts.never)return;
      if(opts.throw)throw Error('disabled');
      const data=records.get(o.key)??o.default;
      later(()=>{o.success(data);o.fail();},3);
    },
    set(o){
      assert.ok(o.key.length<=32);
      assert.ok(Buffer.byteLength(o.value)<128);
      assert.equal(Buffer.from(o.value).toString(),o.value);
      later(()=>{
        if(++writes===failAt)return o.fail();
        records.set(o.key,o.value);
        o.success();
      },3);
    }
  };
  const ctx=vm.createContext({
    session:state,require(mod){
      assert.equal(mod,'@system.storage');
      loads++;
      if(opts.missing)throw Error('unavailable');
      return store;
    },
    setTimeout:later,clearTimeout(id){events.delete(id);}
  });
  vm.runInContext(source,ctx);
  function read(expected,hook){
    let result=[];
    ctx.readSnapshot(s=>result.push(s));
    assert.deepEqual(result,[]);
    if(hook)later(hook,2);
    run();
    assert.deepEqual(result,[expected]);
  }
  return {state,save:ctx.saveSnapshot,read,run};
}
const a=runtime();
assert.equal(loads,0);
a.read('');
assert.equal(a.save(b,s),true);
assert.equal(a.state.snapshot,text);
assert.equal(a.state.snapshotDirty,true);
a.run();
assert.equal(a.state.snapshotDirty,false);
assert.ok(writes>4);
const count=writes;
assert.equal(a.save(b,s),true);
a.run();
assert.equal(writes,count);
const cold=runtime();
cold.read(text);
assert.equal(cold.state.snapshot,text);
assert.equal(cold.save(b,s),true);
cold.run();
assert.equal(writes,count);
const before=loads;
for(const bad of [null,{},b.concat(b),[[b[0][0],'short',-1]],[[...b[0],42]],[[...b[0].slice(0,15),'token']],[[b[0][0],{},...b[0].slice(2)]],[['b1',...b[0].slice(1)]],[b[0],b[0]],[['ZZZZZZZZ',...b[0].slice(1)]]]){
  assert.equal(a.save(bad,s),false);
  assert.equal(a.state.snapshot,text);
}
a.state.trial=true;
a.read('');
assert.equal(a.save([],[]),false);
assert.equal(loads,before);
a.state.trial=false;
failAt=writes+2;
assert.equal(a.save(b,[]),true);
a.run();
runtime().read(text);
assert.equal(a.state.snapshotDirty,true);
failAt=undefined;
const retry=runtime({state:a.state});
retry.save(b,[]);
retry.run();
assert.equal(a.state.snapshotDirty,false);
runtime().read(JSON.stringify([b,[]]));
a.save([],s);
a.save([b[1]],s);
a.run();
runtime().read(JSON.stringify([[b[1]],s]));
for(const opts of [{missing:true},{never:true},{throw:true}]){
  const fallback=runtime(opts);
  fallback.read('');
  assert.equal(fallback.save(b,s),true);
  fallback.run();
  fallback.read(text);
}
const pending=runtime();
pending.read(text,()=>pending.save(b,s));
const head=records.get('airballu1');
records.delete('airballu1'+head[0]+1);
runtime().read('');
for(const malformed of [null,{},'no','a0','a1','a-1','aInfinity','a300']){
  records.set('airballu1',malformed);
  runtime().read('');
}
records.clear();
const leaving=runtime();
leaving.save(b,s);
assert.equal(leaving.state.snapshotDirty,true);
const nextPage=runtime({state:leaving.state});
nextPage.save(b,s);
nextPage.run();
assert.equal(nextPage.state.snapshotDirty,false);
runtime().read(text);
records.clear();
const empty=runtime();
assert.equal(empty.save([],[]),true);
empty.run();
runtime().read('[[],[]]');
console.log('Lite snapshot 4 + 4, UTF-8 limits, corruption, partial writes, trial and session fallback passed');
