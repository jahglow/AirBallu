// Exercise the generated Lite controller and labels without assuming an SDK is installed.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const generate=require('../tools/watch-i18n.cjs');
const read=f=>fs.readFileSync(path.join(__dirname,'../watch',f),'utf8');
for(const [name,size] of [['icon',114],['icon_small',41]]){
  const png=fs.readFileSync(path.join(__dirname,'../watch/entry/src/main/resources/base/media',name+'.png'));
  assert.equal(png.toString('ascii',1,4),'PNG');
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[size,size],name);
}
const files=generate(read),base='entry/src/main/js/MainAbility/',page=base+'pages/home/home.';
const js=files[base+'common/home.js'],hml=files[page+'hml'];
assert.ok(!js.includes('.split(/'));
assert.doesNotMatch(js,/\brender:|this\.render\(/);
assert.doesNotMatch(hml,/<swiper/);
assert.match(hml,/tempPage === 0/);
assert.match(hml,/tempPage === 1/);
assert.doesNotMatch(hml,/[А-Яа-яЁё]/);
assert.match(js,/import configuration from '@system\.configuration'/);
const native=tag=>JSON.parse(files[base+'i18n/'+tag+'.json']).strings.lang;
let language,request,langCalls=0,marker;
const context=vm.createContext({
  configuration:{getLocale(){langCalls++; if(!language)throw Error('No locale'); return {language}}},
  device:{},peer:{sha:''},setTimeout(){return 1},clearTimeout(){},
  link:{stop(){},start(cb,ready,fail,ru){this.ru=ru;ready()},send(raw){request=JSON.parse(raw)}}
});
function evaluate(code){return vm.runInContext('(function(){'+code.replace(/^import .*$/gm,'').replace('export default','return')+'})()',context)}
context.home=evaluate(js);
const application=evaluate(files[base+'app.js']);
assert.equal(application.data.home,context.home);
context.getApp=()=>application;
assert.doesNotMatch(js,/import link /);
const view=evaluate(files[page+'js']),link=evaluate(files[base+'common/link.js']);
Object.assign(view,view.data,{$t(key){assert.equal(key,'strings.lang');return native(marker)}});
for(const [locale,tag,ru] of [
  ['ru','en-US',true],['en','ru-RU',false],['ru-KZ','en-US',true],['fr-FR','ru-RU',false],
  ['RU_ru','en-US',true],['ru_RU-x','en-US',true],['run','ru-RU',false],['zh-Hans','ru-KZ',false],['','ru-RU',true],['','ru-KZ',true],['','en-US',false],['','missing',false]
]){
  language=locale;marker=tag;langCalls=0;view.onShow();
  assert.equal(view.heading,ru?'Бризеры':'Breezers');
  assert.equal(context.link.ru,ru);
  let error;
  link.start(null,null,msg=>{error=msg},ru);
  assert.equal(error,ru?'Настройте подпись':'Check signing');
  assert.equal(view.caption0,ru?'Скорость':'Speed');
  const reset=hml.match(/on:click="resetYes">{{(caption\d+)}}/);
  assert.ok(reset);
  assert.equal(view[reset[1]],ru?'Сбросить':'Reset');
  for(const [,name] of hml.matchAll(/{{(caption\d+)}}/g))assert.ok(view[name]);
  const row=['u1','Спальня',2,2,16,752,3,0,1,1,0,0,2,2,1,164];
  function reply(){view.receive({v:1,id:request.id,w:1,c:1,u:request.u,r:[row]})}
  assert.equal(request.op,'get');
  view.receive({v:1,id:request.id,w:1,c:1,r:[row],o:[['s1','Зал',2,0,23,2,172,255]]});
  view.otherList();
  assert.equal(view.rooms[0].fan,ru?'А':'A');
  view.otherList();
  assert.equal(view.rooms[0].name,'Спальня');
  view.open('u1');reply();
  assert.equal(view.temperature,ru?'16,4':'16.4');
  assert.equal(view.status,ru?'Авто · с улицы':'Auto · outdoor air');
  view.leaveChart(3);
  assert.equal(view.actions[0].name,ru?'Турбо':'Turbo');
  assert.deepEqual(Array.from(view.actions.slice(-3),a=>a.key),['p','F','P']);
  assert.equal(view.actions.at(-3).name,ru?'Выключить':'Turn off');
  assert.equal(langCalls,1);
  view.onHide();
}
const css=files[page+'css'];
assert.doesNotMatch(css,/\.filterRow \{[^}]*background-color/);
assert.match(css,/\.reset \{ width:54px; height:54px; margin-left:34px; border-radius:27px; background-color:#151f2c;/);
assert.match(css,/\.life \{[^}]*height:46px;/);
assert.match(css,/\.remaining \{[^}]*height:8px; stroke-width:8px;/);
assert.doesNotMatch(css,/\.remaining \{[^}]*border-radius/);
assert.match(css,/\.fanBlade \{ width:22px; height:22px;/);
assert.match(css,/\.roomInfo \{[^}]*height:64px;/);
for(const width of [390,408,454,466]){
  const layout=generate(read,width);
  assert.ok(layout[page+'css'].includes('.root { width:'+width+'px; height:'+width+'px;'));
  assert.ok(layout[page+'css'].includes('center-x:'+width/2+'px; center-y:'+width/2+'px;'));
}
context.device={getInfo(options){options.success({windowWidth:408,windowHeight:480})}};
language='ru';
view.onShow();
assert.equal(view.w0,'408px');
assert.equal(view.w1,'480px');
view.onHide();
application.onDestroy();
console.log('Lite locale tests passed. Generated page JS delta in bytes',Buffer.byteLength(js)-Buffer.byteLength(read(page+'js')));
let now=1700000000000;
context.Date={now:()=>now};
const timers=new Map();
let serial=0;
context.setTimeout=(fn,ms)=>{timers.set(++serial,{fn,at:now+ms});return serial};
context.clearTimeout=id=>timers.delete(id);
const unit=['b','Кабинет',1,3,16,752,3,0,1,1,0,0,2,2,1,164];
function respond(fields={}){
  view.receive({v:1,id:request.id,w:1,c:1,u:request.u,r:[unit.slice()],...fields});
}
function jump(ms){
  now+=ms;
  for(const [id,t] of [...timers])if(t.at<=now&&timers.delete(id))t.fn();
}
view.onShow();
respond();
view.open('b');respond();
view.leaveChart(3);respond();
view.act(view.actions[0]);
assert.equal(request.k,'m');
assert.equal(request.x,4);
unit[2]=4;
respond();
view.leaveChart(1);respond();
assert.equal(view.countdown,'15:00');
jump(1000);
assert.equal(view.countdown,'14:59');
view.back();respond();
assert.equal(view.countdown,'');
jump(59000);
view.open('b');respond();
assert.equal(view.countdown,'14:00');
jump(840000);
assert.equal(view.countdown,'');
view.dropRead();view.ask({op:'get'});respond({turbo:503});
assert.equal(view.countdown,'8:23');
jump(3000);
assert.equal(view.countdown,'8:20');
unit[2]=1;
view.dropRead();view.ask({op:'get'});respond();
assert.equal(view.countdown,'');
view.leaveChart(3);respond();
view.act(view.actions[0]);unit[2]=4;respond({e:'stale'});
view.leaveChart(1);respond({turbo:-1});
assert.equal(view.countdown,'');
view.onHide();
assert.equal(timers.size,0);
console.log('Turbo countdown tests passed');
