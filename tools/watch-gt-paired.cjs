const fs=require('node:fs'),path=require('node:path');
const prefix='entry/src/main/js/MainAbility/';
const config='entry/src/main/config.json';
const page=name=>prefix+'pages/'+name+'/'+name+'.';
const gt=name=>fs.readFileSync(path.join(__dirname,'gt',name),'utf8');

module.exports=function paired(files,read,args,lists){
  const fit=args[0]==='--fit';
  const width=Number(files[page('rooms')+'css'].match(/\.root \{ width:(\d+)px/)[1]);
  const px=n=>Math.round(width*n/466)+'px';
  const scale=s=>s.replace(/(\d+)px/g,(_,n)=>px(+n));
  require('./gt/stock-rooms.cjs').demo(files,prefix);
  require('./gt/deck.cjs')(files,prefix,lists.settings,true);
  require('./gt/connected-rooms.cjs')(files,prefix);
  const snapshot=gt('snapshot.js');
  const cfg=JSON.parse(files[config]);
  const build=lists.settings.rail?53:52;
  cfg.app.version={name:'1.0.'+build,code:1000000+build};
  const routes=['index','rooms','dial','climate'];
  cfg.module.js[0].pages=routes.map(n=>'pages/'+n+'/'+n);
  files[config]=JSON.stringify(cfg,null,2)+'\n';
  files[prefix+'app.js']=files[prefix+'app.js'].replace("turbo:''","turbo:'', trial:false, snapshotDirty:false, snapshot:'', demo:'', changed:'', trialSnapshot:''");
  const demoSource=gt('demo.js').replaceAll('getApp().data','state').replace('export default','return')
    .replace(/    if \(q\.op==='history'\) \{[\s\S]*?\n    \}/,'');
  const demo=require('./gt/demo-charts.cjs')(demoSource);
  const adapter=files[prefix+'common/link.js'].replace("import peer from './peer.js';",'')
    .replace("require('@system.wearengine')","loadEngine()").replace('export default','return');
  if(!adapter.includes('engine=loadEngine()')||!adapter.includes('return {start:start'))throw Error('Missing Wear Engine adapter');
  files[prefix+'app.js']=files[prefix+'app.js'].replace('export default {',()=>`export default {
    demoReply:function(state,q,russian){
        ${demo.adapter.slice(demo.adapter.indexOf('function initial('),demo.adapter.indexOf('function send('))}
        return answer(q);
    },
    ${demo.load}
${gt('chart-data.js').split('    plot:function')[0]}`);
  files[prefix+'common/link.js']=gt('transport.js').replace('__live__',()=>adapter);
  for(const ext of ['js','hml','css']){
    delete files[page('companion')+ext];
    files[page('index')+ext]=gt('welcome.'+ext);
  }
  files[page('index')+'css']=scale(gt('welcome.css')).replace(/(\.code \{ width:)\d+px; height:\d+px;/,(_,start)=>{
    const sz=8*Math.floor(width*28/466);
    return start+sz+'px; height:'+sz+'px;';
  });
  const dial=files[page('dial')+'css'];
  for(const cls of ['reset','resetIcon']){
    const rule=dial.split('.'+cls+' {')[1].split('}')[0].replace(/ margin-(?:left|top):\d+px;/g,'');
    files[page('index')+'css']+='.'+cls+' {'+rule+'}\n';
  }
  if(fit)files[page('index')+'css']=files[page('index')+'css'].replace('height:408px;','height:480px;');
  for(const name of ['index','rooms']){
    const js=page(name)+'js';
    files[js]=files[js].replace('export default {',snapshot+'\nexport default {');
    if(!files[js].includes('function saveSnapshot('))throw Error('Missing storage hooks for '+name);
  }
  for(const key of Object.keys(files))if(key.endsWith('.js'))files[key]=files[key].replace(/AB(?:25|38) /g,'AB'+build+' ');
};
