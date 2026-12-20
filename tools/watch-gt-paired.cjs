const fs=require('node:fs'),path=require('node:path');
const prefix='entry/src/main/js/MainAbility/';
const config='entry/src/main/config.json';
const page=name=>prefix+'pages/'+name+'/'+name+'.';
const gt=name=>fs.readFileSync(path.join(__dirname,'gt',name),'utf8');

function refreshIcon(size){
  const scale=size/40;
  return require('./gt/png.cjs')(size,size,(x,y)=>{
    let u=(x+0.5-size/2)/scale,v=(y+0.5-size/2)/scale;
    if(v>0){u=-u;v=-v;}
    const angle=Math.max(-2.87,Math.min(-0.4,Math.atan2(v,u)));
    const arc=Math.hypot(u-14*Math.cos(angle),v-14*Math.sin(angle));
    const arm=Math.hypot(u-13,v-Math.max(-14,Math.min(-5,v)));
    const tip=Math.hypot(u-Math.max(4,Math.min(13,u)),v+5);
    const alpha=Math.max(0,Math.min(1,0.5+(1.85-Math.min(arc,arm,tip))*scale));
    return [88,237,209,Math.round(alpha*255)];
  });
}

module.exports=function paired(files,read,args){
  const fit=args[0]==='--fit';
  const width=Number(files[page('rooms')+'css'].match(/\.root \{ width:(\d+)px/)[1]);
  files[prefix+'common/art/refresh.png']=refreshIcon(fit?40:Math.round(width*40/466));
  const px=n=>Math.round(width*n/466)+'px';
  const scale=s=>s.replace(/(\d+)px/g,(_,n)=>px(+n));
  require('./gt/stock-rooms.cjs').demo(files,prefix);
  require('./gt/deck.cjs')(files,prefix,true);
  require('./gt/connected-rooms.cjs')(files,prefix);
  const snapshot=gt('snapshot.js');
  const cfg=JSON.parse(files[config]);
  cfg.app.version={name:'1.0.45',code:1000045};
  const routes=['index','rooms','dial','climate'];
  cfg.module.js[0].pages=routes.map(n=>'pages/'+n+'/'+n);
  files[config]=JSON.stringify(cfg,null,2)+'\n';
  files[prefix+'app.js']=files[prefix+'app.js'].replace("turbo:''","turbo:'', trial:false, snapshotDirty:false, snapshot:'', demo:'', changed:'', trialSnapshot:''");
  const demo=gt('demo.js').replaceAll('getApp().data','state').replace('export default','return')
    .replace(/    if \(q\.op==='history'\) \{[\s\S]*?\n    \}/,'');
  const adapter=files[prefix+'common/link.js'].replace("import peer from './peer.js';",'')
    .replace("require('@system.wearengine')","loadEngine()").replace('export default','return');
  if(!adapter.includes('engine=loadEngine()')||!adapter.includes('return {start:start'))throw Error('Missing Wear Engine adapter');
  files[prefix+'app.js']=files[prefix+'app.js'].replace('export default {',()=>`export default {
    makeLink:function(peer,loadEngine){${adapter}},
    makeDemo:function(state){${demo}},
${gt('chart-data.js')}`);
  files[prefix+'common/link.js']=gt('transport.js');
  for(const ext of ['js','hml','css']){
    delete files[page('companion')+ext];
    files[page('index')+ext]=gt('welcome.'+ext);
  }
  files[page('index')+'css']=scale(gt('welcome.css')).replace(/(\.code \{ width:)\d+px; height:\d+px;/,(_,start)=>{
    const sz=8*Math.floor(width*28/466);
    return start+sz+'px; height:'+sz+'px;';
  });
  if(fit)files[page('index')+'css']=files[page('index')+'css'].replace('height:408px;','height:480px;');
  for(const name of ['index','rooms']){
    const js=page(name)+'js';
    files[js]=files[js].replace('export default {',snapshot+'\nexport default {');
    if(!files[js].includes('function saveSnapshot('))throw Error('Missing storage hooks for '+name);
  }
  for(const key of Object.keys(files))if(key.endsWith('.js'))files[key]=files[key].replace(/AB(?:25|38) /g,'AB45 ');
};
