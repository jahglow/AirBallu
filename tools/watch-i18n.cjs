// Make a single Lite FA project. The Android WebView and fixed-language watch
// builds continue to use their existing templates, translation table and tests.
const fs=require('node:fs'),path=require('node:path');
const exec=require('node:child_process').execFileSync;
const english=require('./english.cjs');
const root=path.join(__dirname,'..');
const main='entry/src/main/', ability=main+'js/MainAbility/';
const page=ability+'pages/home/home.', link=ability+'common/link.js';
const cy=/[А-Яа-яЁё]/;
function replaceOnce(s,from,to){
  if(s.split(from).length!==2)throw Error('Check changed watch template near '+from);
  return s.replace(from,()=>to);
}
// Generate only literal choices. No runtime dictionary, lookup loop, or device-name translation.
function choice(label){return '(ru?'+JSON.stringify(label)+':'+JSON.stringify(english(label))+')';}
function translatedList(labels){
  if(labels.some(s=>s.includes('|')||english(s).includes('|')))throw Error('Unexpected translation separator');
  return '(ru?'+JSON.stringify(labels.join('|'))+':'+JSON.stringify(labels.map(s=>english(s)).join('|'))+").split('|')";
}
function translate(s){
  const result=s.replace(/'([^'\r\n]*)'/g,(literal,label)=>cy.test(label)?choice(label):literal);
  if(cy.test(result.replace(/"[^"\r\n]*"/g,'')))throw Error('Untranslated watch string');
  return result;
}
const language=`import configuration from '@system.configuration';

function russian(page) {
    try {
        var lang = configuration.getLocale().language;
        if (lang) return lang.toLowerCase().split('-')[0].split('_')[0] === 'ru';
    } catch (ignore) {}
    try { return page.$t('strings.lang') === 'ru'; } catch (ignore) { return false; }
}
var ru;
`;
function generate(read,roundWidth){
  const fields=[],init=[],assign=[];
  let hml=read(page+'hml').replace(/>([^<>]*[А-Яа-яЁё][^<>]*)</g,(_,label)=>{
    if(label.includes('{{'))throw Error('Localize the static part of '+label);
    const key='caption'+fields.length;
    fields.push(key+":''");
    assign.push(label);
    return '>{{'+key+'}}<';
  });
  hml=replaceOnce(hml,'<swiper class="temps" index="{{tempPage}}" vertical="true" loop="false" duration="420">','<div class="temps">');
  hml=replaceOnce(hml,'</swiper>','</div>');
  let slide=0;
  hml=hml.replace(/<div class="tempSlide">/g,()=>'<div class="tempSlide" if="{{tempPage === '+(slide++)+'}}">');
  if(slide!==2)throw Error('Expected two temperature pages');
  const source=read(page+'js');
  const acNames=source.match(/var names = \[(.*?)\];/s);
  const names=Array.from(acNames[1].matchAll(/'([^']*)'/g),m=>m[1]);
  let js=replaceOnce(source,acNames[0],'var names = __AIR_NAMES__;').replace(/\['[a-zA-Z]*'(?:,'[a-zA-Z]+'){4,}\]/g,literal=>{
    return "'"+literal.slice(2,-2).split("','").join(',')+"'.split(',')";
  }).replace(/^var (\w+) = ([^;]+);/gm,(line,name,value)=>{
    if(!cy.test(value))return line;
    const values=value.match(/^\[('.*')\]$/);
    const expr=values?translatedList(values[1].slice(1,-1).split("','")):translate(value);
    init.push(name+'='+expr+';');
    return 'var '+name+';';
  });
  js=replaceOnce(js,'render: function()', 'updateView: function()').replaceAll('this.render()', 'this.updateView()');
  const power=js.match(/^\s*if \(m > 0\|\|r\[14\]===1\) list\.push\(item\(m .*$/m);
  if(!power)throw Error('Missing breezer power action');
  js=replaceOnce(js,power[0],'');
  const filterLoop='for (var i = 0; i < 2; i++) {';
  js=replaceOnce(js,filterLoop,power[0].trim()+'\n\t'+filterLoop);
  js=replaceOnce(translate(js),'__AIR_NAMES__',translatedList(names));
  js=replaceOnce(js,".replace('.',',')",".split('.').join(ru?',':'.')");
  js=replaceOnce(js,'data: {','data: {\n        '+fields.join(',')+',');
  js=replaceOnce(js,'onShow: function() { this.connect(); },',`onShow: function() {
        var next = russian(this);
        if (ru !== next) {
            ru = next;
            `+init.join('\n            ')+`
        }
        var labels = ${translatedList(assign)};
        for (var i = 0; i < labels.length; i++) this['caption'+i] = labels[i];
        this.connect();
    },`);
  js=replaceOnce(js,'function(msg) { self.fail(msg); });','function(msg) { self.fail(msg); },ru);');
  js=replaceOnce(js,'var modes;',language+'var modes;');
  const turbo=require('./watch-turbo.cjs')(js,hml,read(page+'css'),replaceOnce);
  const layout=(roundWidth?require('./watch-round.cjs'):require('./watch-layout.cjs'))(turbo.css,turbo.hml,turbo.js,roundWidth);
  js=layout.js;
  hml=layout.hml;
  const start=js.indexOf('function acOptions('), end=js.indexOf('function indicators(');
  if(start<0||end<=start)throw Error('Check AC menu boundaries');
  const menu=replaceOnce(js.slice(start,end),'var preview=songPreview(),song=', 'var song=');
  js=js.slice(0,start)+js.slice(end);
  js=replaceOnce(js,'this.ac ? acOptions(c[2]) : options(c)','menu(c,this.ac,ru,extras,item,writable,music,songPreview(),nextSong,green,gray,amber)');
  js=replaceOnce(js,"import link from '../../common/link.js';","var link, menu;");
  js=replaceOnce(js,'export default {',`export default {
    install: function(peer, settings) { link = peer; menu = settings; },`);
  const files={
    [ability+'app.js']:`import home from './common/home.js';
export default { data: {home:home}, onCreate:function(){}, onDestroy:function(){home.stop();} };
`,
    [ability+'common/home.js']:js,
    [page+'js']:`import link from '../../common/link.js';
var home = getApp().data.home;
function menu(r,ac,ru,extras,item,writable,music,preview,nextSong,green,gray,amber) {
${menu}
return ac ? acOptions(r[2]) : options(r);
}
home.install(link, menu);
export default home;
`,
    [page+'hml']:hml,
    [page+'css']:layout.css,
    [link]:replaceOnce(translate(read(link)),'start(receive, ready, fail)','start(receive, ready, fail, ru)')
  };
  // Lite resolves locale JSON by exact region with en-US fallback. getLocale()
  // covers every Russian region, even those without a native fallback marker.
  for(const tag of ['en-US','ru-RU','ru-KZ','ru-KG','ru-BY','ru-UA','ru-MD'])
    files[ability+'i18n/'+tag+'.json']=JSON.stringify({strings:{lang:tag.slice(0,2)}})+'\n';
  const base=main+'resources/base/element/string.json';
  files[main+'resources/ru_RU/element/string.json']=read(base);
  files[base]=english(read(base)).replace('ACs Ballu','ACs');
  return files;
}
module.exports=generate;
function fixedShape(files,flat) {
  const hidden=flat?/^.*class="list(?:Rail|Thumb)".*\n/gm:/^.*class="flat(?:Rail|Thumb)".*\n/gm;
  const styles=flat?/^\.list(?:Rail|Thumb) .*\n/gm:/^\.flat(?:Rail|Thumb) .*\n/gm;
  for(const key of Object.keys(files)){
    if(!key.startsWith(ability+'pages/'))continue;
    if(key.endsWith('.css'))files[key]=files[key].replace(styles,'');
    if(key.endsWith('.hml'))files[key]=files[key].replace(hidden,'')
      .replace(/(class="(?:flat|list)(?:Rail|Thumb)" if="{{)!?flat && /g,'$1')
      .replace(/{{flat\?'0px':'(\d+px)'}}/g,flat?'0px':'$1');
  }
}
module.exports.project=function project(read,argv) {
  const gt=argv[0]==='--gt';
  const demo=gt&&argv[1]==='--demo';
  const paired=gt&&argv[1]==='--paired';
  const args=argv.slice(demo||paired?2:gt?1:0);
  const fit=gt&&args[0]==='--fit';
  if(args.length>1 || (args.length && !fit && !/^--round=(390|408|454|466)$/.test(args[0])))
    throw Error('Expected --round=390, 408, 454 or 466, or --fit with --gt');
  const width=fit?408:args.length?Number(args[0].slice(8)):gt?466:undefined;
  const files=generate(read,width);
  const lists=gt&&require('./gt/lists.cjs')(width,fit);
  if(gt)require('./gt/colors.cjs').tokenize(files);
  if(gt)require('./watch-gt.cjs')(files,read,lists);
  if(demo)require('./watch-gt-demo.cjs')(files,lists);
  if(paired)require('./watch-gt-paired.cjs')(files,read,args,lists);
  if(fit)require('./gt/fit.cjs')(files,ability);
  else if(gt&&args.length)files[ability+'app.js']=files[ability+'app.js'].replace('flat:null','flat:false');
  if(gt&&args.length)fixedShape(files,fit);
  if(gt)require('./gt/colors.cjs').resolve(files);
  return {files,gt,demo,paired};
};
if(require.main===module){
  const tracked=exec('git',['ls-files','-z','--','watch/'],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean);
  if(!tracked.length)throw Error('Run in an AirBallu Git checkout');
  const read=file=>fs.readFileSync(path.join(root,'watch',file),'utf8');
  const {files,gt,demo,paired}=generate.project(read,process.argv.slice(2));
  const out=path.join(root,paired?'watch-gt-paired':demo?'watch-gt-demo':gt?'watch-gt':'watch-auto');
  const profile='build-profile.json5';
  const target=path.join(out,profile);
  if(!/"signingConfigs"\s*:\s*\[\s*\]/.test(read(profile))||
     (fs.existsSync(target)&&fs.readFileSync(target,'utf8')!==read(profile)))
    throw Error('Preserve local signing settings. Generate from a clean watch profile before configuring DevEco signing.');
  for(const name of tracked){
    const rel=name.slice('watch/'.length);
    if(demo&&(rel===ability+'common/peer.js'||rel===ability+'common/wearengine.js'))continue;
    if(gt&&rel.startsWith(ability+'pages/home/'))continue;
    if(!(rel in files))files[rel]=fs.readFileSync(path.join(root,name));
  }
  if(paired){
    const legacy=path.join(out,ability,'common/simulation.js');
    if(fs.existsSync(legacy))fs.unlinkSync(legacy);
    for(const page of ['practice','cooling','samples']){
      for(const ext of ['css','hml','js']){
        const dest=path.join(out,ability,'pages',page,page+'.'+ext);
        if(fs.existsSync(dest))fs.unlinkSync(dest);
      }
    }
  }
  if(demo||paired){
    const obsolete=['art/refresh','nav/rail','bar-top','bar-bottom','bar-dots','bar-tip','nav/fv20','nav/fv21','nav/rv20','nav/rv21',
      'demo/flat','demo/intake',...[1,2,3,4].flatMap(i=>['t','c','p'].map(id=>'demo/b'+i+'-'+id))];
    if(paired&&process.argv.length===5){
      const shape=process.argv[4]==='--fit'?'r':'f';
      for(const id of ['h20','h21','h30','h31','h32','v30','v31','v32']){
        const name='nav/'+shape+id;
        delete files[ability+'common/'+name+'.png'];
        obsolete.push(name);
      }
    }
    for(const name of obsolete){
      const rel=ability+'common/'+name+'.png';
      const dest=path.join(out,rel);
      if(!(rel in files)&&fs.existsSync(dest))fs.unlinkSync(dest);
    }
  }
  for(const [rel,data] of Object.entries(files)){
    const dest=path.join(out,rel);
    fs.mkdirSync(path.dirname(dest),{recursive:true});
    fs.writeFileSync(dest,data);
  }
  console.log('Generated '+path.basename(out)+' with automatic Russian / English UI');
}
