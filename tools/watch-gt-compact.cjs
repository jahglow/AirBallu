const fs=require('node:fs'),path=require('node:path');
const studio=process.env.DEVECO_STUDIO_HOME||'/Applications/DevEco-Studio.app/Contents';
const {minify}=require(path.join(studio,'sdk/default/openharmony/js/build-tools/ace-loader/node_modules/terser'));
const main=path.join(__dirname,'../watch-gt-demo/entry/src/main/js/MainAbility');

async function compact() {
  const sources=['common/link.js',...['rooms','dial','history','settings'].map(p=>'pages/'+p+'/'+p+'.js')];
  const output=[];
  for(const rel of sources){
    const file=path.join(main,rel);
    let input=fs.readFileSync(file,'utf8');
    if(/wearengine|io\.airdial/.test(input))throw Error('Use an offline demo only');
    if(rel.startsWith('pages/')){
      const page=rel.split('/')[1];
      let link=fs.readFileSync(path.join(main,'common/link.js'),'utf8');
      if(page!=='history') link=link.replace(/if \(q.op==='history'\) \{[\s\S]*?return a;\s*\}/,'').replace(/if \(q.h&&!ac\) \{[\s\S]*?a.h=\[.*?\];\s*\}/,'');
      if(page==='rooms'||page==='history') link=link.replace(/if \(q.op==='set'&&q.d===r\[0\]\) \{[\s\S]*?data.demo=JSON.stringify\(db\);\s*\}/,'');
      if(page!=='rooms')link=link.replace('data.demo?JSON.parse(data.demo):initial()','JSON.parse(data.demo)');
      input=input.replace("import link from '../../common/link.js';","var link=(function(){"+link.replace('export default','return')+"})();");
    }
    const result=await minify(input,{ecma:5,module:true,mangle:{reserved:['getApp','require']},
      compress:{passes:2,arrows:false,unsafe:false},format:{comments:false,semicolons:true}});
    if(!result.code||!result.code.includes('export default'))throw Error('Failed to compact '+rel);
    output.push([file,result.code+'\n']);
  }
  for(const [file,code] of output)fs.writeFileSync(file,code);
}
compact().catch(error=>{console.error(error);process.exitCode=1;});
