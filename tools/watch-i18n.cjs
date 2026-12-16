// Make a single Lite FA project. The Android WebView and fixed-language watch
// builds continue to use their existing templates, translation table and tests.
const fs=require('node:fs'),path=require('node:path');
const exec=require('node:child_process').execFileSync;
const english=require('./english.cjs');
const root=path.join(__dirname,'..'), out=path.join(root,'watch-auto');
const main='entry/src/main/', ability=main+'js/MainAbility/';
const page=ability+'pages/home/home.', link=ability+'common/link.js';
const cy=/[А-Яа-яЁё]/;
function replaceOnce(s,from,to){
  if(s.split(from).length!==2)throw Error('Check changed watch template near '+from);
  return s.replace(from,()=>to);
}
// Generate only literal choices. No runtime dictionary, lookup loop, or device-name translation.
function choice(label){return '(ru?'+JSON.stringify(label)+':'+JSON.stringify(english(label))+')';}
function translate(s){
  const result=s.replace(/'([^'\r\n]*)'/g,(literal,label)=>cy.test(label)?choice(label):literal);
  if(cy.test(result.replace(/"[^"\r\n]*"/g,'')))throw Error('Untranslated watch string');
  return result;
}
const language=`import configuration from '@system.configuration';

function russian(page) {
    try {
        var lang = configuration.getLocale().language;
        if (lang) return lang.toLowerCase().split(/[-_]/)[0] === 'ru';
    } catch (ignore) {}
    try { return page.$t('strings.lang') === 'ru'; } catch (ignore) { return false; }
}
var ru;
`;
function generate(read){
  const fields=[],init=[],assign=[];
  const hml=read(page+'hml').replace(/>([^<>]*[А-Яа-яЁё][^<>]*)</g,(_,label)=>{
    if(label.includes('{{'))throw Error('Localize the static part of '+label);
    const key='caption'+fields.length;
    fields.push(key+":''");
    assign.push('this.'+key+'='+choice(label)+';');
    return '>{{'+key+'}}<';
  });
  let js=read(page+'js').replace(/^var (\w+) = ([^;]+);/gm,(line,name,value)=>{
    if(!cy.test(value))return line;
    init.push(name+'='+translate(value)+';');
    return 'var '+name+';';
  });
  js=translate(js);
  js=replaceOnce(js,".replace('.',',')",".replace('.',ru?',':'.')");
  js=replaceOnce(js,'data: {','data: {\n        '+fields.join(',')+',');
  js=replaceOnce(js,'onShow: function() { this.connect(); },',`onShow: function() {
        var next = russian(this);
        if (ru !== next) {
            ru = next;
            `+init.join('\n            ')+`
        }
        `+assign.join('\n        ')+`
        this.connect();
    },`);
  js=replaceOnce(js,'function(msg) { self.fail(msg); });','function(msg) { self.fail(msg); },ru);');
  js=replaceOnce(js,'var modes;',language+'var modes;');
  const files={
    [page+'js']:js,
    [page+'hml']:hml,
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
if(require.main===module){
  const tracked=exec('git',['ls-files','-z','--','watch/'],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean);
  if(!tracked.length)throw Error('Run in an AirBallu Git checkout');
  const read=file=>fs.readFileSync(path.join(root,'watch',file),'utf8');
  const profile='build-profile.json5';
  const target=path.join(out,profile);
  if(!/"signingConfigs"\s*:\s*\[\s*\]/.test(read(profile))||
     (fs.existsSync(target)&&fs.readFileSync(target,'utf8')!==read(profile)))
    throw Error('Preserve local signing settings. Generate from a clean watch profile before configuring DevEco signing.');
  const files=generate(read);
  for(const name of tracked){
    const rel=name.slice('watch/'.length);
    if(!(rel in files))files[rel]=fs.readFileSync(path.join(root,name));
  }
  for(const [rel,data] of Object.entries(files)){
    const dest=path.join(out,rel);
    fs.mkdirSync(path.dirname(dest),{recursive:true});
    fs.writeFileSync(dest,data);
  }
  console.log('Generated watch-auto with automatic Russian / English UI');
}
