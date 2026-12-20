// Exercise the actual Huawei JS SDK and the actual page, with only native watch services replaced.
const assert=require('node:assert/strict'), vm=require('vm'), path=require('path'), fs=require('fs');
const base=path.join(__dirname,'../watch/entry/src/main/js/MainAbility');
const load=p=>fs.readFileSync(base+'/'+p,'utf8').replace(/^import .*$/gm,'');
const row=['u1','Спальня',1,2,16,752,3,0,1,1,0,0,2,2,1,160];
const phone=[], failures=[];
let receiver, lastId, disconnected=false;
const ctx=vm.createContext({
  console:{info(){},error:e=>failures.push(e)}, app:{terminate(){}},
  setTimeout,clearTimeout,peer:{pkg:'io.airdial.remote',sha:'A'.repeat(64)},
  wearengine:{
    getWearEngineVersion:e=>e.complete('5.0.4.401'),
    setPackageName:e=>{assert.equal(e.appName,'io.airdial.remote');e.complete()},
    setFingerprint:e=>{assert.equal(e.appCert,'A'.repeat(64));e.complete()},
    unsubscribeMsg:()=>{disconnected=true},
    subscribeMsg:e=>{disconnected=false;receiver=e.success;e.success({isRegister:true})},
    sendMsg:e=>{assert.ok(Buffer.byteLength(e.message)<256);const q=JSON.parse(e.message);phone.push(q);lastId=q.id;e.success()}
  }
});
vm.runInContext(load('common/wearengine.js').replace(/export \{[^}]+\};/,''),ctx);
ctx.link=vm.runInContext('(function(){'+load('common/link.js').replace('export default','return')+'})()',ctx);
const page={js:load('pages/home/home.js'),hml:load('pages/home/home.hml')};
assert.match(page.hml,/on:touchmove="move"/);
assert.match(page.hml,/swiper class="temps" index="{{tempPage}}"/);
const indicators=vm.runInContext('(function(){'+page.js.split('export default')[0]+';return indicators})()',ctx);
for(const sample of require('./indicators.json')){
  const result=indicators(sample.row,sample.ac);
  assert.equal(String(result.fan),sample.fan);
  assert.deepEqual([result.icon,result.direction,...result.extra].filter(Boolean),sample.icons);
}
const view=vm.runInContext('(function(){'+page.js.replace('export default','return')+'})()',ctx);
Object.assign(view,view.data);
function reply({w=1,id=lastId,e=''}={}) { receiver({message:JSON.stringify({id,v:1,e,w,c:77,u:phone.at(-1).u,r:[row]})}); }
const wait=n=>new Promise(resolve=>setTimeout(resolve,n));
(async()=>{
 try {
   view.onShow();await wait(170);
   assert.equal(phone[0].op,'get');assert.equal(phone[0].j,1);
   reply({id:'stale'});assert.equal(view.rooms.length,0);
   reply({w:0});assert.equal(view.rooms[0].showFan,true);assert.equal(view.rooms[0].fan,2);
   view.open('u1');view.cycle();assert.equal(view.status,'Только чтение');view.rightSwipe({direction:"up"});assert.equal(view.status,'Только чтение');
   assert.equal(phone.at(-1).u,'u1');assert.equal(phone.at(-1).j,1);reply();
   const start=()=>view.rightStart({globalX:430,globalY:250});
   view.leftStart({globalX:36,globalY:302});view.move({globalX:43,globalY:232});
   assert.equal(view.speed,'4');assert.equal(phone.length,2);
   view.leftSwipe({direction:'up'});view.finish({globalX:43,globalY:232});await wait(150);
   assert.equal(phone.length,3);assert.equal(phone.at(-1).old,2);assert.equal(phone.at(-1).x,4);
   reply({e:'unconfirmed'});assert.equal(view.speed,'2');assert.equal(view.status,'Нет ответа');
   row[15]=164;view.refresh();assert.equal(phone.at(-1).j,2);reply();
   assert.equal(view.ppm,'752');assert.equal(view.pm,'3');
   assert.equal(view.tempPage,0);assert.equal(view.temperature,'16,4');assert.equal(view.target,'16');
   assert.equal(view.right,55);
   let before=phone.length;
   view.rightSwipe({direction:'up'});assert.equal(phone.length,before);
   const unchanged=()=>receiver({message:JSON.stringify({id:lastId,v:1,n:77})});
   await wait(2130);assert.equal(view.tempPage,0);
   assert.equal(phone.length,++before);assert.equal(phone.at(-1).c,77);assert.equal(phone.at(-1).j,undefined);
   assert.equal(phone.at(-1).op,'get');assert.equal(phone.at(-1).u,'u1');unchanged();
   await wait(3070);assert.equal(view.tempPage,1);assert.equal(view.right,55);assert.equal(phone.length,before);
   await wait(1120);assert.equal(phone.length,++before);
   row[5]=800;reply();assert.equal(view.ppmColor,'#eb933d');
   await wait(2090);assert.equal(phone.length,++before);unchanged();
   await wait(1790);assert.equal(view.tempPage,0);assert.equal(phone.length,before);
   start();view.move({globalX:430,globalY:196});
   assert.equal(view.target,'19');assert.equal(view.tempPage,1);
   assert.equal(view.right,70);assert.equal(view.left,22);
   await wait(2080);assert.equal(view.tempPage,1);assert.equal(phone.length,before);
   view.finish({globalX:430,globalY:196});
   assert.equal(phone.at(-1).k,'t');assert.equal(phone.at(-1).x,19);
   assert.equal(view.temperature,'16,4');assert.equal(view.tempPage,1);
   assert.equal(view.right,70);row[4]=19;reply();
   start();view.move({globalX:430,globalY:10});assert.equal(view.target,'25');
   view.move({globalX:430,globalY:520});assert.equal(view.target,'5');view.cancel();reply();
   assert.equal(view.right,70);assert.equal(phone.at(-1).op,'get');
   view.leftStart({globalX:150,globalY:150});view.finish({globalX:150,globalY:151});
   assert.equal(phone.at(-1).op,'history');assert.equal(phone.at(-1).z,6);
   const hours=Array(24).fill(-1000);hours[21]=0;hours[23]=720;
   const temps=Array(24).fill(-1000);temps[20]=-58;temps[21]=0;temps[23]=164;
   const packet={v:1,id:lastId,z:6,a:{now:752,age:0,h:hours},b:{now:164,age:0,h:temps}};
   receiver({message:JSON.stringify({...packet,b:null})});assert.equal(view.ready,false);
   receiver({message:JSON.stringify(packet)});
   for(const label of [view.hourLeft,view.hourMiddle,view.hourRight])assert.match(label,/^([01][0-9]|2[0-3])$/);
   assert.equal(view.lastCO2,'752');assert.equal(view.lastIntake,'16');assert.equal(view.ready,true);
   assert.ok(view.intakeBars[0].data[10]>0);assert.equal(view.intakeBars[0].data[11],0);
   assert.ok(view.intakeBars[1].data[10]>view.intakeBars[0].data[10]);
   assert.equal(view.series.length,2);assert.equal(view.series[0].data.length,12);
   assert.equal(view.series[0].data[11],0);assert.equal(view.series[1].data[10],6);
   assert.equal(view.series[1].data[11],100);
   const ok='#00b377',warn='#eb933d',bad='#e64548',none='#a8b7c8';
   assert.equal(view.lastInk,ok);
   const sample=v=>({now:v,age:v<0?-5:0,h:Array(24).fill(v),out:1});
   view.nextChart();assert.equal(phone.at(-1).z,7);
   const pmReply=(a,b,c)=>receiver({message:JSON.stringify({id:lastId,z:7,v:1,a,b,c})});
   pmReply(sample(0),sample(35),null);assert.equal(view.ready,false);
   pmReply(sample(0),sample(35),sample(155));
   assert.equal(view.lines.length,1);assert.equal(view.lines[0].sets.length,3);
   assert.equal(view.lines[0].opts.xAxis.max,23);assert.equal(view.pmMax,'155');
   assert.deepEqual(Array.from(view.pmRows,x=>x.ink),[ok,warn,bad]);
   assert.equal(view.series.length+view.intakeBars.length,0);
   assert.equal(view.lines[0].sets[2].data[0],0);
   const noCity={...sample(-1000),out:0};
   view.chart(7);const partial=sample(-1000);
   partial.h.splice(15,9,10,20,30,-1000,0,-1000,10,10,20);partial.now=20;partial.age=0;
   pmReply(partial,noCity,noCity);assert.equal(view.lines.length,2);
   assert.equal(view.lines[0].sets[0].data.length,3);assert.equal(view.lines[0].x,'214px');
   assert.equal(view.points.length,1);assert.equal(view.points[0].y,'103px');
   assert.equal(view.chartTime,'Улица отключена');
   assert.deepEqual(Array.from(view.pmRows,x=>x.ink),[warn,none,none]);
   view.chart(7);pmReply(sample(-1000),sample(-1000),sample(-1000));
   assert.equal(view.chartTime,'Пока нет данных');assert.equal(view.points.length+view.lines.length,0);
   for(const [a,b,c,expected] of [[9,10,54,[ok,warn,ok]],[35,36,55,[warn,bad,warn]],[36,9,154,[bad,ok,warn]]]){
      view.chart(7);pmReply(sample(a),sample(b),sample(c));
      assert.deepEqual(Array.from(view.pmRows,x=>x.ink),expected);
   }
   view.swipe({direction:'up'});assert.equal(phone.at(-1).z,6);
   view.swipe({direction:'down'});assert.equal(phone.at(-1).z,7);
   view.back();assert.equal(view.screen,1);reply();
   for(const [co2,pm,expected] of [[799,9,ok],[800,10,warn],[1199,35,warn],[1200,36,bad],[-1,-1,none]]){
      row[5]=co2;row[6]=pm;view.refresh();reply();
      assert.equal(view.ppmColor,expected);assert.equal(view.pmColor,expected);
      view.chart(6);receiver({message:JSON.stringify({...packet,id:lastId,a:sample(co2)})});
      assert.equal(view.lastInk,expected);view.back();reply();
   }
   row[5]=752;row[6]=3;view.refresh();reply();
   let count=phone.length;
   const cycle=()=>view.cycle();
   assert.match(view.flowIcon,/wind.png/);
   cycle();assert.equal(view.status,'Рециркуляция…');assert.match(view.flowIcon,/recirc.png/);
   await wait(430);cycle();assert.equal(view.status,'Авто…');assert.match(view.flowIcon,/autoWind.png/);
   await wait(1750);assert.equal(phone.length,count);
   await wait(330);assert.equal(phone.length,count+1);
   assert.equal(phone.at(-1).k,'f');assert.equal(phone.at(-1).old,2);assert.equal(phone.at(-1).x,0);
   row[2]=2;reply(); count=phone.length;
   cycle();assert.equal(view.status,'С улицы…');
   cycle();assert.equal(view.status,'Рециркуляция…');
   cycle();assert.equal(view.status,'Авто · с улицы');
   await wait(2060);assert.equal(phone.length,count);
   view.leftSwipe({direction:'up'});assert.equal(phone.length,count);
   assert.match(view.status,/перетаскивания/);
   start();view.move({globalX:430,globalY:232});view.finish({globalX:430,globalY:232});
   assert.equal(phone.at(-1).k,'t');reply();assert.equal(view.status,'Авто · с улицы');
   row[2]=4;row[3]=9;view.refresh();reply();
   assert.equal(view.left,100);assert.equal(view.speed,'9');assert.equal(view.target,'5');
   view.leftStart({globalX:30,globalY:118});view.finish({globalX:30,globalY:152});
   assert.equal(phone.at(-1).k,'s');assert.equal(phone.at(-1).old,9);assert.equal(phone.at(-1).x,8);
   row[2]=1;row[3]=8;reply();assert.equal(view.target,'19');
   view.leftStart({globalX:30,globalY:152});view.finish({globalX:30,globalY:118});
   assert.equal(phone.at(-1).k,'m');assert.equal(phone.at(-1).old,1);assert.equal(phone.at(-1).x,4);reply();
   row[2]=2;row[3]=2;
   for(const direction of [0,1]){
      row[7]=direction;view.refresh();reply();
      assert.match(view.flowIcon,direction?/auto.png/:/autoWind.png/);
      const last=phone.length;
      view.leftStart({globalX:30,globalY:230});view.move({globalX:30,globalY:160});
      assert.equal(last,phone.length);view.finish({globalX:30,globalY:160});
      assert.equal(phone.at(-1).k,'S'+direction);assert.equal(phone.at(-1).x,4);reply();
   }
   for(const [mode,dir,key] of [[3,0,'N0'],[3,1,'N1'],[2,-1,'S?']]){
      row[2]=mode;row[7]=dir;view.refresh();reply();
      view.leftStart({globalX:30,globalY:230});view.finish({globalX:30,globalY:160});
      assert.equal(phone.at(-1).k,key);assert.equal(phone.at(-1).x,4);reply();
   }
   row[2]=2;row[7]=0;view.refresh();reply();
   const left=()=>view.swipe({direction:'left'});
   left();assert.equal(view.screen,2);assert.equal(phone.at(-1).z,6);
   const stale=lastId;
   left();assert.equal(view.screen,3);reply({id:stale});
   const settings=(f,w=1)=>receiver({message:JSON.stringify({id:lastId,v:1,e:'',w,r:[row],u:row[0],f})});
   assert.equal(phone.at(-1).f,1);
   settings([64,21,0]);
   assert.ok(!view.actions.some(a=>a.key==='b'||a.key==='f'));assert.equal(view.actions[0].name,'Турбо');assert.equal(view.actions.at(-1).name,'Выключить');
   const action=k=>view.actions.find(a=>a.key===k);
   const songStart=phone.length;
   for(const name of ['Море…','Лес…','Птицы…','Костёр…','Выкл']){
      view.act(action('l'));assert.equal(action('l').mark,name);
   }
   await wait(2100);assert.equal(phone.length,songStart);
   view.act(action('l'));await wait(640);view.act(action('l'));await wait(1480);
   assert.equal(phone.length,songStart);await wait(600);
   assert.equal(phone.length,songStart+1);
   assert.deepEqual([phone.at(-1).k,phone.at(-1).old,phone.at(-1).x],['l',0,3]);
   row[11]=3;settings([64,21,0]);assert.equal(action('l').mark,'Лес');
   assert.equal(action('F').level,64);assert.equal(action('P').level,21);
   view.act(action('d'));assert.equal(phone.at(-1).k,'d');assert.equal(phone.at(-1).x,1);settings([64,21,1]);
   const beforeReset=phone.length;
   view.resetAsk(action('F'));assert.equal(view.screen,4);assert.equal(phone.length,beforeReset);
   view.back();assert.equal(phone.at(-1).op,'get');settings([64,21,1]);
   view.resetAsk(action('P'));view.resetYes();view.resetYes();assert.equal(phone.length,beforeReset+2);
   assert.equal(phone.at(-1).k,'P');assert.equal(phone.at(-1).old,21);assert.equal(phone.at(-1).x,100);
   settings([64,100,1]);assert.equal(action('P').enabled,false);assert.equal(action('F').enabled,true);
   view.refresh();settings([-1,-1,-1]);assert.equal(action('d'),undefined);
   view.resetAsk(action('F'));assert.equal(view.screen,3);
   view.back();assert.equal(view.screen,2);view.back();reply();assert.equal(view.screen,1);
   cycle();left();assert.equal(view.screen,2);
   await wait(2090);assert.equal(phone.at(-1).k,'f');assert.equal(phone.at(-1).x,2);
   row[2]=1;row[7]=0;reply();assert.equal(phone.at(-1).op,'history');
   view.back();reply();assert.equal(view.status,'С улицы');
   count=phone.length;cycle();view.onHide();await wait(2080);
   assert.equal(phone.length,count);assert.ok(disconnected);
   view.onShow();await wait(165);row[15]=-1000;reply();view.open('u1');
   assert.equal(view.temperature,'–');assert.equal(view.right,70);assert.equal(view.tempPage,1);
   start();view.move({globalX:430,globalY:180});view.onHide();await wait(150);
   assert.equal(phone.length,count+2);assert.ok(disconnected);assert.deepEqual(failures,[]);
   view.onShow();await wait(170);
   const ac=['ac','Спальня',0,0,22,2,164];
   const both=(w=1)=>receiver({message:JSON.stringify({id:lastId,v:1,e:'',c:77,w,r:[row],o:[ac]})});
   assert.equal(phone.at(-1).l,1);assert.equal(phone.at(-1).b,1);both(0);
   for(const [m,s,visible] of [[2,8,true],[2,1,true],[3,2,true],[4,8,true],[0,2,false],[-1,2,false],[2,-1,false]]){
      row[2]=m;row[3]=s;view.refresh();both(0);assert.equal(view.rooms[0].showFan,visible);
      if(visible)assert.equal(view.rooms[0].fan,m===4?9:s);
      if(m<=0){assert.equal(view.rooms[0].symbol,'');assert.equal(view.rooms[0].extra.length,0);}
   }
   assert.equal(view.both,true);count=phone.length;
   for(let i=0;i<5;i++){
      view.swipe({direction:'left'});assert.equal(view.heading,'Сплиты');assert.equal(view.info,'');
      assert.equal(view.rooms[0].opacity,0.9);assert.equal(view.rooms[0].id,'ac');
      assert.equal(view.rooms[0].showFan,false);
      view.swipe({direction:'right'});assert.equal(view.rooms[0].id,'u1');
   }
   assert.equal(phone.length,count);
   await wait(5140);assert.equal(phone.length,count+1);assert.equal(phone.at(-1).l,1);
   left();assert.equal(phone.length,count+1);both(0);assert.equal(view.rooms[0].id,'ac');
   const acReply=(w=1,f=[])=>receiver({message:JSON.stringify({id:lastId,v:1,e:'',w,r:[ac],a:1,u:phone.at(-1).u,f})});
   view.open('ac');assert.equal(phone.at(-1).a,1);assert.equal(phone.at(-1).b,1);count=phone.length;view.power();assert.equal(phone.length,count);
   start();view.finish({globalX:430,globalY:194});assert.equal(phone.length,count);
   acReply();assert.equal(view.powerText,'OFF');
   view.leftStart({globalX:36,globalY:302});view.finish({globalX:36,globalY:379});
   assert.equal(phone.at(-1).op,'get');acReply();assert.equal(view.powerText,'OFF');
   start();view.move({globalX:430,globalY:194});view.cancel();assert.equal(phone.at(-1).op,'get');acReply();
   count=phone.length;view.cycle();await wait(510);view.cycle();await wait(1610);
   assert.equal(phone.length,count);await wait(470);
   assert.equal(phone.length,count+1);assert.equal(phone.at(-1).k,'A');
   assert.equal(phone.at(-1).x,1);assert.equal(phone.at(-1).old,0);
   ac[2]=ac[5]=1;acReply();assert.equal(view.status,'Авто');
   view.power();ac[2]=0;acReply();
   count=phone.length;view.cycle();start();view.move({globalX:430,globalY:194});
   await wait(2080);assert.equal(phone.length,count);
   view.finish({globalX:430,globalY:214});
   assert.equal(phone.at(-1).k,'t3');assert.equal(phone.at(-1).x,24);assert.equal(phone.at(-1).old,22);
   ac[2]=ac[5]=3;ac[4]=24;acReply();
   view.power();ac[2]=0;acReply();
   view.leftStart({globalX:36,globalY:302});view.finish({globalX:36,globalY:268});
   assert.equal(phone.at(-1).k,'s3');assert.equal(phone.at(-1).x,1);
   ac[2]=ac[5]=3;ac[3]=1;acReply();
   view.power();ac[2]=0;ac[5]=2;acReply();
   view.cycle();view.power();assert.equal(phone.at(-1).k,'A');assert.equal(phone.at(-1).x,4);
   ac[2]=ac[5]=4;acReply();assert.equal(view.status,'Тепло');
   view.leftStart({globalX:36,globalY:302});view.move({globalX:40,globalY:90});view.finish({globalX:40,globalY:90});
   assert.equal(phone.at(-1).k,'s');assert.equal(phone.at(-1).x,3);ac[3]=3;acReply();
   start();view.finish({globalX:430,globalY:35});assert.equal(phone.at(-1).x,32);ac[4]=32;acReply();
   assert.equal(view.right,100);assert.equal(view.pm,'16,4');
   ac[2]=5;view.refresh();acReply();
   view.leftStart({globalX:36,globalY:194});view.finish({globalX:36,globalY:370});
   assert.equal(phone.at(-1).x,1);ac[3]=1;acReply();
   ac[2]=4;view.refresh();acReply();
   left();assert.equal(view.screen,3);acReply(1,[1,0,1,1,0,-1,0,0,0,0]);
   assert.ok(!view.actions.some(x=>x.key==='b'));
   assert.equal(action('e'),undefined);assert.equal(action('g'),undefined);
   assert.ok(action('n'));assert.ok(action('u'));
   view.refresh();acReply(1,[1,0,1,1,0,-1,0,0,0,0,1,4]);
   assert.equal(view.status,'Ошибка · 4');
   assert.equal(action('b').old,1);view.act(action('b'));assert.equal(phone.at(-1).k,'b');
   assert.equal(phone.at(-1).x,0);acReply(1,[1,0,1,1,0,-1,0,0,0,0,0,0]);
   assert.equal(view.actions[5].key,'');count=phone.length;view.act(view.actions[5]);assert.equal(phone.length,count);
   view.back();acReply();view.back();both();assert.equal(view.ac,true);count=phone.length;view.back();
   assert.equal(phone.length,count);assert.equal(view.rooms[0].id,'u1');
   view.open('u1');assert.equal(phone.at(-1).h,1);
   const dialSpeed=view.speed;
   receiver({message:JSON.stringify({id:lastId,v:1,e:'',w:1,c:89,u:'u1',r:[['u1',row[1],-1,...Array(13).fill(-1)]]})});
   assert.equal(view.speed,dialSpeed);
   view.back();both();view.open('u1');
   row[2]=1;row[5]=885;row[6]=22;row[15]=-1000;
   const h=[721,-3,8,12,34].map(x=>[x,0,...Array(24).fill(x)].join(',')).concat(2);
   receiver({message:JSON.stringify({id:lastId,v:1,e:'',w:1,c:90,u:'u1',r:[row],h})});
   count=phone.length;view.chart(6);assert.equal(view.lastIntake,'-3');assert.equal(view.lastCO2,'885');
   view.nextChart();assert.equal(view.pmRows[0].value,'22');assert.equal(view.pmRows[2].value,'34');assert.equal(phone.length,count);
   view.back();reply();view.back();both();
   left();view.open('ac');assert.ok(!phone.at(-1).h);acReply();view.cycle();count=phone.length;view.onHide();await wait(2080);
   for(const name of ['rooms','actions','series','intakeBars','pmRows','lines','points'])assert.equal(view[name].length,0,name);
   for(let pass=0;pass<6;pass++){
      view.onShow();await wait(170);both();const late=receiver;
      view.onHide();assert.ok(disconnected);
      late({message:JSON.stringify({id:lastId,v:1,e:'',w:1,c:77,r:[row]})});
      assert.equal(view.rooms.length,0);count++;
   }
   assert.equal(phone.length,count);assert.ok(disconnected);assert.deepEqual(failures,[]);
   console.log('Drag, five-second rotation, target arc, SDK, gestures, paired charts with gaps, central button, two-second debounce, navigation, no-op and hide cancellation passed.');
 } finally {view.onDestroy()}
})().catch(err=>{console.error(err);process.exit(1)});
