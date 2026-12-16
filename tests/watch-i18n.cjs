// Exercise the generated Lite controller and labels without assuming an SDK is installed.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const generate=require('../tools/watch-i18n.cjs');
const read=f=>fs.readFileSync(path.join(__dirname,'../watch',f),'utf8');
const files=generate(read),base='entry/src/main/js/MainAbility/',page=base+'pages/home/home.';
const js=files[page+'js'],hml=files[page+'hml'];
assert.doesNotMatch(hml,/[А-Яа-яЁё]/);
assert.match(js,/import configuration from '@system\.configuration'/);
const native=tag=>JSON.parse(files[base+'i18n/'+tag+'.json']).strings.lang;
let language,request,langCalls=0,marker;
const context=vm.createContext({
  configuration:{getLocale(){langCalls++; if(!language)throw Error('No locale'); return {language}}},
  peer:{sha:''},setTimeout(){return 1},clearTimeout(){},
  link:{stop(){},start(cb,ready,fail,ru){this.ru=ru;ready()},send(raw){request=JSON.parse(raw)}}
});
function evaluate(code){return vm.runInContext('(function(){'+code.replace(/^import .*$/gm,'').replace('export default','return')+'})()',context)}
const view=evaluate(js),link=evaluate(files[base+'common/link.js']);
Object.assign(view,view.data,{$t(key){assert.equal(key,'strings.lang');return native(marker)}});
for(const [locale,tag,ru] of [
  ['ru','en-US',true],['en','ru-RU',false],['ru-KZ','en-US',true],['fr-FR','ru-RU',false],
  ['RU_ru','en-US',true],['zh-Hans','ru-KZ',false],['','ru-RU',true],['','ru-KZ',true],['','en-US',false],['','missing',false]
]){
  language=locale;marker=tag;langCalls=0;view.onShow();
  assert.equal(view.heading,ru?'Бризеры':'Breezers');
  assert.equal(context.link.ru,ru);
  let error;
  link.start(null,null,msg=>{error=msg},ru);
  assert.equal(error,ru?'Настройте подпись':'Check signing');
  assert.equal(view.caption0,ru?'Скорость':'Speed');
  assert.equal(view.caption10,ru?'Сбросить':'Reset');
  for(const [,name] of hml.matchAll(/{{(caption\d+)}}/g))assert.ok(view[name]);
  const row=['u1','Спальня',2,2,16,752,3,0,1,1,0,0,2,2,1,164];
  function reply(){view.receive({v:1,id:request.id,w:1,c:1,u:request.u,r:[row]})}
  assert.equal(request.op,'get');reply();
  assert.equal(view.rooms[0].name,'Спальня');
  view.open('u1');reply();
  assert.equal(view.temperature,ru?'16,4':'16.4');
  assert.equal(view.status,ru?'Авто · с улицы':'Auto · outdoor air');
  view.leaveChart(3);
  assert.equal(view.actions[0].name,ru?'Турбо':'Turbo');
  assert.equal(langCalls,1);
  view.onHide();
}
console.log('Lite locale tests passed. Generated page JS delta in bytes',Buffer.byteLength(js)-Buffer.byteLength(read(page+'js')));
