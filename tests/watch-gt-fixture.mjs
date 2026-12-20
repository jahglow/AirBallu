import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

export function isolate(assets,restored,power=false,retry=false){
  const source=fs.readFileSync(new URL('../tools/gt/demo.js',import.meta.url),'utf8');
  const db=vm.runInNewContext(source.slice(0,source.indexOf('function split('))+';russian=true;initial()');
  for(const [i,row] of [...db.b,...db.s].entries())row[0]=(10000000+i).toString();
  if(power)db.b[0][2]=0;
  const data=JSON.stringify([db.b,db.s]),storage={};
  if(restored){
    let n=0;
    for(let i=0;i<data.length;i+=40)storage['airballu1a'+n++]=data.slice(i,i+40);
    storage.airballu1='a'+n;
  }
  db.b[0][4]=21;
  db.b[0][5]=1285;
  db.b[1][5]=65534;
  db.b[2][5]=-1;
  const store=`({get:function(o){var values=${JSON.stringify(storage)};o.success(values[o.key]||'');},set:function(o){o.success();}})`;
  const engine=(name)=>{
    const list=name.includes('/index/')||name.includes('/rooms/');
    const ac=name.includes('/climate/');
    const writable=power&&!list&&!ac;
    const payload=list?{r:db.b,o:db.s}:{u:ac?db.s[0][0]:db.b[0][0],a:ac?1:0,r:[ac?db.s[0]:db.b[0]],f:ac?[1,0,1,0,1,0,0,1,0,0,0,0]:[72,56,1]};
    return `(function(){
    var cb,started=false,attempt=0;
    return {
      getWearEngineVersion:function(o){o.complete('5.0.4.401');},
      setPackageName:function(o){o.complete();},
      setFingerprint:function(o){o.complete();},
      subscribeMsg:function(o){${retry&&name.includes('/index/')?"console.info('Fixture subscribed');":''}cb=o.success;cb({isRegister:true});},
      unsubscribeMsg:function(){cb=null;},
      sendMsg:function(o){
        ${retry&&name.includes('/index/')?"if(++attempt<=6){console.info('Fixture failed search');o.fail();return;}":''}
        var q=JSON.parse(o.message);
        if(q.op!=='get'){
          ${writable?`if(!started&&q.op==='set'&&q.k==='p'&&q.old===0&&q.x===1&&q.u==='10000000'&&q.d===q.u&&!q.a){
            started=true;
            console.info('Fixture power accepted');
          }else`:''}
          {console.error('Unexpected write in fixture');o.fail();return;}
        }
        var a=${JSON.stringify(payload)};
        if(q.v!==2){console.error('Unexpected wire version');o.fail();return;}
        a.id=q.id;a.c=1;a.v=2;a.w=${writable?1:0};
        ${list||ac?'':'if(started)a.r[0][2]=2;'}
        var message=JSON.stringify(a);
        ${list||ac?'':`if(q.h)message=message.slice(0,-1)+',"g":${JSON.stringify(JSON.parse(fs.readFileSync(new URL('../tools/gt/chart-fixtures.json',import.meta.url)))[0])}}';`}
        o.success();
        setTimeout(function(){if(cb)cb({message:message});},q.op==='set'?900:q.l?680:300);
      }
    };
  })()`;
  };
  let count=0;
  for(const [name,bytes] of assets){
    if(!name.endsWith('.js'))continue;
    const code=bytes.toString();
    if(!code.includes('@system.wearengine'))continue;
    const edited=code.replaceAll('requireModule("@system.wearengine")',()=>engine(name))
      .replaceAll('requireModule("@system.storage")',()=>name.includes('/index/')?store:'({get:function(o){o.success("");},set:function(o){o.success();}})');
    assert(!edited.includes('wearengine')&&!edited.includes('@system.storage'));
    assets.set(name,Buffer.from(edited));
    count++;
  }
  assert.equal(count,4);
}
