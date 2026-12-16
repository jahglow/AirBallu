// The phone shares AirBallu's device controller with Lite JS. Its layout is independent.
// Bundle assets locally. The live page never includes test data or remote content.
const fs=require('node:fs'),path=require('node:path');
require('./preview.cjs');
const root=path.join(__dirname,'..'),out=path.join(root,'phone/app/src/main/assets');
const english=require('./english.cjs');
const mobile=name=>fs.readFileSync(path.join(__dirname,'mobile',name),'utf8');
const demo=fs.readFileSync(path.join(root,'AirBallu.html'),'utf8');
function slice(start,end){
 const a=demo.indexOf(start),b=demo.indexOf(end,a);
 if(a<0||b<0)throw new Error(start);
 return demo.slice(a,b);
}
// The mobile dashboard draws both appliances from its SVG symbols. These two
// watch-only PNGs are never rendered by the mobile UI, even in the demo.
const assets=JSON.parse(slice('const assets=','const devices=[').slice('const assets='.length).trim().replace(/;$/,''));
delete assets['/common/art/unit.png'];
delete assets['/common/art/conditioner.png'];
const common='const assets='+JSON.stringify(assets)+';';
const controller=slice('var modes =','let state=Object.assign');
const simulation=slice('const devices=[','var modes =')
 .replace("['1','Малая детская',1,2,19,752,3,0,1,1","['1','Малая детская',2,3,19,752,3,0,1,1")
 .replace("['3','Гостиная',2,3,21,568,5,1","['3','Гостиная',2,2,21,864,5,1")
 .replace("['6','Спальня',0,0,22,4,-1000]","['6','Малая детская',0,0,22,4,-1000],['7','Гостиная',4,1,22,4,-1000],['8','Кабинет',0,0,23,2,-1000]")
 .replace('const supplies=', 'acFlags.push([1,0,0,1,0,0,0,0,0,1,1,0],acFlags[1].slice());const supplies=')
 .replace('e:\'\',h:[history','e:\'\',f:supplies[devices.indexOf(r)],h:[history')
 .replace('const i=group.findIndex','if (r && r[2]===5 && !r[3]) r[3]=1;const i=group.findIndex');
const bridge=`
const app={terminate:()=>AirBallu.closePage()};
let receive;
const link={
 ac:AirBallu.roomGroup?.()===1,
 start:(cb,ready)=>{receive=cb;ready()},
 stop:()=>{receive=null},
 send:body=>AirBallu.request(body)
};
window.onAirReply=body=>{if(receive)receive(body)};
`;
fs.mkdirSync(out,{recursive:true});
for(const simulated of [false,true])for(const en of [false,true]){
 const localize=s=>en?english(s):s;
 const suffix=en?'-en.html':'.html';
 const code=[common,'const simulated='+simulated+';',simulated?localize(simulation):bridge,localize(controller),
 'const catalog='+mobile('catalog.json')+';',localize(mobile('schedules.js')),localize(mobile('app.js'))].join('\n');
 const html=localize(mobile('page.html')).replace('/*STYLE*/',()=>mobile('style.css')).replace('/*CODE*/',()=>code);
 if(!simulated&&/const devices|детская|Math.sin|Тестовые данные/i.test(html))throw new Error('Mock data in live page');
 fs.writeFileSync(path.join(out,(simulated?'demo':'dial')+suffix),html);
 if(simulated)fs.writeFileSync(path.join(root,'AirBallu-Android'+suffix),html);
}
