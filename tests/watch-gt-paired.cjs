const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../tools/gt/paired.js'),'utf8');
const read=f=>fs.readFileSync(path.join(__dirname,'../watch',f),'utf8');
const {files}=require('../tools/watch-i18n.cjs').project(read,['--gt']);
const js=files['entry/src/main/js/MainAbility/pages/settings/settings.js'];
const helpers=js.slice(js.indexOf('var ru;'),js.indexOf('var active = false'));
assert.ok(helpers.includes('function trackTurbo('));
for(const ac of [false,true]){
  const calls=[],events=[],timers=new Map();
  let time=1700000000000,next=0,connection;
  const session={},selected=ac?'1234abcd':'abcd1234',other='cccccccc';
  const view={ac,screen:1,
    updateView(){events.push('update')},
    note(msg){events.push(msg)},
    history(data){events.push(data);return true}
  };
  const ctx=vm.createContext({
    session,log(){},active:true,Date:{now:()=>time},
    setTimeout(fn,delay){timers.set(++next,{fn,delay});return next},
    clearTimeout(id){timers.delete(id)},
    link:{
      start(receive,ready,fail){connection={receive,ready,fail}},
      stop(){connection=null},
      send(body,fail){
        assert.ok(Buffer.byteLength(body)<=256);
        const q=JSON.parse(body);
        assert.equal(q.v,2);
        assert.match(q.id,/^[0-9]{1,18}$/);
        assert.equal(q.u,selected);
        assert.equal(q.f,1);
        assert.equal(q.a===1,ac);
        assert.equal(q.b===1,ac);
        calls.push({q,fail});
      }
    }
  });
  vm.runInContext(helpers+'\n'+source,ctx);
  Object.assign(ctx,{selected,ru:!ac});
  const fire=delay=>{
    const timer=[...timers].find(([,v])=>v.delay===delay);
    assert.ok(timer,'No timer '+delay);
    timers.delete(timer[0]);time+=delay;timer[1].fn();
  };
  const reply=(fields,id=calls.at(-1).q.id,link=connection)=>link.receive(JSON.stringify({v:2,id,...fields}));
  const row=ac?[selected,'Room',2,3,22,2,172,3]:[selected,'Room',4,9,20,670,3,1,1,1,1,0,1,1,1,172];
  const base={a:ac?1:0,u:selected,r:[row],w:1,c:12,f:ac?[0,1,0]:[89,94,0],turbo:600};
  const g=require('../tools/gt/chart-fixtures.json')[0];
  const command=()=>ctx.requestPair(view,{op:'set',d:selected,k:'t',old:row[4],x:23});
  ctx.connectPair(view);
  const old=connection;
  fire(5000);
  assert.equal(connection,null);
  ctx.connectPair(view);
  old.ready();
  connection.ready();
  connection.ready();
  assert.equal(calls.length,1);
  assert.equal(calls[0].q.j,1);
  assert.equal(calls[0].q.h===1,!ac);
  assert.equal(calls[0].q.c,undefined);
  command();
  assert.equal(calls.length,1);
  connection.receive('{');
  reply(base,'wrong');
  reply(base,undefined,old);
  for(const bad of [{a:ac?0:1},{r:[]},{r:[[other,...row.slice(1)]]},{u:other},{r:[[selected]]},{v:1},{r:[[selected,{}].concat(row.slice(2))]}])reply({...base,...bad});
  assert.equal(session.row,undefined);
  reply({...base,g});
  assert.equal(session.row,JSON.stringify(row));
  assert.equal(ctx.writable,true);
  assert.equal(ctx.extras[1],base.f[1]);
  if(!ac){
    assert.equal(JSON.stringify(events.at(-2)),JSON.stringify(g));
    assert.equal(JSON.parse(session.turbo)['#'+selected],time+600000);
  }
  fire(2000);
  const poll=calls.at(-1);
  assert.equal(poll.q.c,12);
  reply({n:13});
  assert.equal(ctx.ticket,poll.q.id);
  reply({n:12});
  fire(5000);
  const stale=calls.at(-1);
  command();
  command();
  ctx.dropPairRead();
  ctx.requestPair(view,{op:'get'});
  assert.equal(calls.filter(c=>c.q.op==='set').length,1);
  assert.equal(calls.at(-1).q.d,selected);
  assert.equal(calls.at(-1).q.old,row[4]);
  stale.fail();
  reply({...base,w:0},stale.q.id);
  reply({n:12});
  assert.equal(ctx.writing,true);
  fire(9500);
  assert.equal(ctx.writing,false);
  assert.equal(ctx.writable,false);
  assert.equal(timers.size,0);
  assert.equal(events.at(-1),ac?'Not confirmed':'Нет подтверждения');
  ctx.connectPair(view);
  connection.ready();
  assert.equal(calls.at(-1).q.op,'get');
  reply({...base,w:0});
  command();
  assert.equal(calls.filter(c=>c.q.op==='set').length,1);
  fire(2000);
  reply(base);
  ctx.requestPair(view,{op:'set',d:other,k:'t',x:22,old:20});
  command();
  reply({...base,e:'stale'});
  assert.equal(events.at(-1),ac?'Command failed':'Команда не выполнена');
  assert.equal(calls.filter(c=>c.q.op==='set').length,2);
  if(!ac){
    const off={...base,r:[[selected,'Room',0,...row.slice(3)]]};
    const power=()=>ctx.requestPair(view,{op:'set',d:selected,k:'p',old:0,x:1});
    fire(2000);
    reply(off);
    power();power();
    assert.equal(view.flowAlpha,0.35);
    assert.equal(calls.filter(c=>c.q.k==='p').length,1);
    reply(base,'stale');
    reply({...base,r:[[selected,'Room',9,...row.slice(3)]]});
    assert.equal(ctx.writing,true);
    assert.equal(ctx.current[2],0);
    reply({...base,w:0,e:'locked'});
    assert.equal(ctx.writable,false);
    assert.equal(ctx.current[2],0);
    assert.equal(events.at(-1),'Нет подтверждения');
    fire(2000);
    assert.equal(calls.at(-1).q.op,'get');
    reply(off);
    power();
    reply(off);
    assert.equal(events.at(-1),'Нет подтверждения');
    assert.equal(ctx.writing,false);
    power();
    reply(base);
    assert.equal(ctx.current[2],4);
    assert.equal(ctx.writing,false);
  }
  fire(2000);
  const previous=connection;
  ctx.disconnectPair();
  previous.fail();
  reply(base,undefined,previous);
  assert.equal(timers.size,0);
  assert.equal(ctx.online,false);
  assert.equal(ctx.writable,false);
}
console.log('GT paired adapter offline tests passed for AC and breezer, no real transport');

for(const shape of ['--round=466','--fit']){
  const paired=require('../tools/watch-i18n.cjs').project(read,['--gt','--paired',shape]).files;
  const path='entry/src/main/js/MainAbility/';
  const routes=JSON.parse(paired['entry/src/main/config.json']).module.js[0].pages;
  assert.deepEqual(routes,['index','rooms','dial','climate'].map(name=>'pages/'+name+'/'+name));
  assert.ok(!Object.keys(paired).some(file=>/samples|practice|cooling|simulation/.test(file)));
  const jobs=new Map(),sent=[],replies=[];
  let serial=0,app;
  const env={
    getApp:()=>app,
    peer:{pkg:'',sha:''},
    require(){assert.fail('Live channel in demo');},
    setTimeout(fn,delay){jobs.set(++serial,{fn,delay});return serial;},
    clearTimeout(id){jobs.delete(id);},
    router:{replace(r){assert.equal(r.uri,'pages/rooms/rooms');}}
  };
  function instance(file,extra={}){
    const script=paired[path+file+'.js'].replace(/^import .*$/gm,'').replace('export default','return');
    return vm.runInNewContext('(function(){'+script+'})()',{...env,...extra});
  }
  function fire(ms){
    const job=[...jobs].find(([,e])=>e.delay===ms);
    assert.ok(job,'Missing timer '+ms);
    jobs.delete(job[0]);
    job[1].fn();
  }
  app=instance('app');
  const data=app.data;
  data.trial=true;
  const demo=instance('common/link');
  demo.start(raw=>replies.push(JSON.parse(raw)),()=>{},assert.fail,true,data);
  demo.send(JSON.stringify({id:'123',op:'get',v:2,l:1,b:1}),assert.fail);
  fire(60);
  assert.equal(replies[0].r.length,4);
  assert.equal(replies[0].o.length,4);
  demo.stop();
  for(const name of ['dial','climate']){
    const ac=name==='climate';
    const row=(ac?replies[0].o:replies[0].r)[0];
    data.ac=ac;
    data.row=JSON.stringify(row);
    const channel=instance('common/link');
    const link={...channel,send(body,fail){sent.push(JSON.parse(body));channel.send(body,fail);}};
    const view=instance('pages/'+name+'/'+name,{link});
    Object.assign(view,view.data,{$t:()=> 'ru',$refs:{}});
    const sentAtStart=sent.length;
    view.onShow();
    assert.equal(sent.length,sentAtStart);
    fire(40);
    assert.equal(sent.at(-1).op,'get');
    assert.equal(sent.at(-1).u,row[0]);
    fire(60);
    const count=sent.length;
    fire(2000);
    assert.equal(sent.length,count);
    assert(![...jobs.values()].some(t=>t.delay===2000));
    if(ac)view.power();
    else {
      const series=JSON.parse(JSON.stringify(require('../tools/gt/chart-fixtures.json')[0]));
      assert.equal(view.history(series),true);
      assert.equal(view.plot('particles')[0].data,series[4]);
      assert.equal(view.plot('intake')[1].data,series[3]);
      const revision=view.revision;
      for(const invalid of [[],[...series.slice(0,7),[]],[[0],...series.slice(1)],[Array(12).fill(101),...series.slice(1)]]){
        assert.equal(view.history(invalid),false);
        assert.equal(view.revision,revision);
        assert.equal(view.plot('co2')[0].data,series[0]);
      }
      assert.equal(view.plot('particles').length,3);
      assert.equal(view.plot('co2').length,2);
      view.ask({op:'set',d:row[0],k:'p',old:1,x:0});
    }
    assert.equal(sent.at(-1).op,'set');
    assert.equal(sent.at(-1).d,row[0]);
    assert.equal(sent.at(-1).v,2);
    fire(60);
    assert.equal(JSON.parse(data.row)[2],0);
    view.exitDial({direction:'right'});
    view.onDestroy();
    assert.equal(jobs.size,0);
  }
  demo.start(()=>assert.fail('Late demo reply'),()=>{},assert.fail,true,data);
  demo.send(JSON.stringify({id:'124',op:'get',v:2,l:1,b:1}),assert.fail);
  data.trial=false;
  fire(60);
  let rejected=false;
  demo.send('{}',()=>{rejected=true;});
  assert.equal(rejected,true);
  demo.stop();
  assert.equal(data.snapshot,'');
  let loads=0,registered=0;
  const versions=[];
  const live=instance('common/link',{
    peer:{pkg:'test.companion',sha:'0'.repeat(64)},
    require(name){
      assert.equal(name,'@system.wearengine');
      loads++;
      return {
        getWearEngineVersion(opts){versions.push(opts.complete);},
        setPackageName(opts){opts.complete();},
        setFingerprint(opts){opts.complete();},
        unsubscribeMsg(){},
        subscribeMsg(opts){opts.success({isRegister:true});}
      };
    }
  });
  for(let i=0;i<8;i++){
    live.start(assert.fail,()=>registered++,assert.fail,true,data);
    if(i)versions[i-1]('5.0.4.401');
    versions[i]('5.0.4.401');
    assert.equal(registered,i+1);
    live.stop();
  }
  assert.equal(loads,1);
}
console.log('Shared GT and FIT pages, charts, demo writes and live channel isolation passed');
