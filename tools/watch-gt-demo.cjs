const fs=require('node:fs'),path=require('node:path');
const prefix='entry/src/main/js/MainAbility/';
const config='entry/src/main/config.json';

module.exports=function demo(files,lists) {
  function edit(file,from,to) {
    const key=prefix+file,updated=files[key].replace(from,to);
    if(updated===files[key])throw Error('Missing demo hook in '+file);
    files[key]=updated;
  }
  const cfg=JSON.parse(files[config]),previous=cfg.app.version.name;
  cfg.app.version={code:1000038,name:'1.0.38'};
  files[config]=JSON.stringify(cfg,null,2)+'\n';
  files[prefix+'common/link.js']=fs.readFileSync(path.join(__dirname,'gt/demo.js'),'utf8');
  edit('app.js',"turbo:''","turbo:'', demo:'', changed:''");
  edit('pages/index/index.hml',previous,cfg.app.version.name);
  edit('pages/index/index.js',/Loading devices…/g,'Demo · 8 devices');
  edit('pages/index/index.js','Загрузка устройств…','Демо · 8 устройств');
  edit('pages/index/index.js','},120);','},200);');
  edit('pages/rooms/rooms.js',/this.heading = ac \? .*;/,"$&\n        this.heading += ru?' · Демо':' · Demo';");
  edit('pages/rooms/rooms.js',"this.sLabel=ru?'Сплиты':'ACs';","$&\n        this.bLabel+=ru?' · Демо':' · Demo'; this.sLabel+=ru?' · Демо':' · Demo';");
  edit('pages/rooms/rooms.css',/(\.heading [^\n]*?font-size:)\d+px/,(_,start)=>start+Math.round(20*parseInt(files[prefix+'pages/rooms/rooms.css'].match(/\.root \{ width:(\d+)px/)[1])/466)+'px');
  edit('pages/rooms/rooms.js',/        var labels=\[\[\],\[\]\][\s\S]*?        logStage\('list '/,"        logStage('list '");
  edit('pages/dial/dial.js','if (1===1 || 1===2) query.h = view.ac ? 0 : 1;','');
  edit('pages/dial/dial.js',/else this.note\(\(ru\?"Нужен жест перетаскивания".*;/,
    "else if (!draft&&!writing) { this.adjust(key,e.direction==='up'?1:-1); if (draft) this.commit(); }");
  for(const name of Object.keys(files))if(name.endsWith('.js')){
    files[name]=files[name].replaceAll('AB25 ','AB38 ').replace("logStage('engine')","logStage('demo')")
      .replace('},180);','},1);')
      .replace('},60);','},1);')
      .replace('this.schedule(a.c,5000);','if(a.until)this.schedule(0,Math.max(1,a.until-Date.now()));')
      .replace('this.schedule(a.c,1 ? 2000 : 5000);', 'if (a.turbo) this.schedule(a.c,a.turbo*1000);')
      .replace('this.schedule(a.c,3 ? 2000 : 5000);', 'if (a.turbo) this.schedule(a.c,a.turbo*1000);');
    if(/wearengine|io\.airdial\.remote\.personal/i.test(files[name]))throw Error('Live transport in '+name);
  }
  require('./gt/stock-rooms.cjs').demo(files,prefix);
  require('./gt/deck.cjs')(files,prefix,lists.settings);
  return files;
};
