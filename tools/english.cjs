// Translate only source templates, never user-provided data. The watch ships one
// language per build to keep the JS bundle and heap small on Lite devices.
const fs=require('node:fs'),path=require('node:path');
const dict=require('./mobile/en.json');
function english(text){
  return text.replaceAll(".replace('.',',')","").replace('lang="ru"','lang="en"').replace(/[А-Яа-яЁё]+(?:[ /·.,–%₀₂0-9→-]+[А-Яа-яЁё]+)*/g,term=>{
    if(!Object.hasOwn(dict,term))throw Error('Missing English translation for '+term);
    return dict[term];
  });
}
module.exports=english;
if(require.main===module){
  const root=path.join(__dirname,'..'),source=path.join(root,'watch'),out=path.join(root,'watch-en');
  const files=require('node:child_process').execFileSync('git',['ls-files','-z','--','watch/'],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean);
  if(!files.length)throw Error('Run in an AirBallu Git checkout');
  for(const name of files){
    const from=path.join(root,name),to=path.join(out,path.relative(source,from));
    fs.mkdirSync(path.dirname(to),{recursive:true});
    if(/\/(home\.js|home\.hml|link\.js|string\.json)$/.test(name))fs.writeFileSync(to,english(fs.readFileSync(from,'utf8')));
    else fs.copyFileSync(from,to);
  }
  console.log('English watch project generated in watch-en');
}
