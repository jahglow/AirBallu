const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=f=>fs.readFileSync(path.join(__dirname,'../watch',f),'utf8');
const build=()=>require('../tools/watch-gt.cjs')(require('../tools/watch-i18n.cjs')(read,466),read,require('../tools/gt/lists.cjs')(466,false));
const root='entry/src/main/js/MainAbility/';
const files=require('../tools/watch-gt-demo.cjs')(build(),require('../tools/gt/lists.cjs')(466,false));
const config=JSON.parse(files['entry/src/main/config.json']);
assert.equal(config.app.bundleName,'io.airballu.watch');
assert.equal(config.app.version.name,'1.0.38');
assert.match(build()[root+'common/link.js'],/@system.wearengine/);
for(const [file,text] of Object.entries(files)){
  if(file.endsWith('.js'))assert.doesNotMatch(text,/wearengine|io\.airdial|@system\.(fetch|storage|request|bluetooth)/i);
}
function instance(name,ctx) {
  return vm.runInNewContext('(function(){'+files[root+name+'.js'].replace('export default','return')+'})()',ctx);
}
for(const ru of [true,false]){
  const app=instance('app',{});
  let now=10000,serial=0,answer,worker;
  function connect() {
    const link=instance('common/link',{getApp:()=>app,Date:{now:()=>now},setTimeout(fn){worker=fn;return 1},clearTimeout(){worker=null}});
    link.start(a=>answer=JSON.parse(a),()=>{},assert.fail,ru);
    return link;
  }
  let link=connect();
  function ask(query){
    answer=null;
    const id=String(++serial);
    link.send(JSON.stringify({op:'get',v:1,id,...query}),assert.fail);
    worker();
    assert.equal(answer.id,id);
    assert.equal(answer.w,1);
    return answer;
  }
  const get=u=>ask({u,a:+u.startsWith('s'),f:1});
  const set=(u,k,x)=>ask({op:'set',u,d:u,k,x,f:1,a:+u.startsWith('s')});
  const list=ask({l:1});
  assert.equal(list.r.length,4);assert.equal(list.o.length,4);
  for(const rows of [list.r,list.o]){
    assert.equal(rows[1][1],ru?'Детская':'Nursery');
    for(const row of rows)assert.deepEqual([...get(row[0]).r[0]],[...row]);
  }
  assert.equal(ask({l:1,c:list.c}).n,list.c);
  assert.equal(set('b1','S0',5).r[0][3],5);
  assert.equal(set('b2','m',4).turbo,900);
  now+=12500;
  link.stop();link=connect();
  assert.equal(get('b2').turbo,888);
  assert.equal(get('b1').r[0][3],5);
  now+=887500;
  assert.equal(get('b2').r[0][2],1);
  assert.equal(set('b2','F',100).f[0],100);
  assert.equal(set('b2','P',100).f[1],100);
  assert.equal(set('b2','i',1).r[0][8],1);
  assert.equal(set('b3','n',3).r[0][3],3);
  assert.equal(set('b4','p',1).r[0][2],1);
  assert.equal(set('b4','f',1).r[0][7],1);
  assert.equal(set('s2','t',23).r[0][4],23);
  assert.equal(set('s2','O',0).r[0][2],0);
  assert.equal(set('s2','O',1).r[0][2],4);
  assert.equal(set('s2','h',1).r[0][7],3);
  assert.equal(set('s3','t2',24).r[0][2],2);
  assert.equal(set('s3','M',5).r[0][2],5);
  assert.equal(ask({l:1}).o[1][4],23);
  const charts=ask({u:'b2',h:1}).h;
  assert.equal(charts.length,6);
  for(const chart of charts.slice(0,5))assert.equal(chart.split(',').length,26);
  for(const z of [6,7]){
    const p=ask({op:'history',d:'b2',z});
    assert.equal(p.z,z);
    assert.equal(p.a.h.length,24);
    if(z===6)assert.equal(p.b.now,203);
    else assert.equal(p.c.h.length,24);
  }
  link.send('{"op":"get","l":1}',assert.fail);
  link.stop();
  assert.equal(worker,null);
}
console.log('Offline demo RU/EN, eight devices, session, controls, turbo expiry, history and cancellation passed');
