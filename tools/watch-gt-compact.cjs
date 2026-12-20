const fs=require('node:fs'),path=require('node:path');
const studio=process.env.DEVECO_STUDIO_HOME||'/Applications/DevEco-Studio.app/Contents';
const {minify}=require(path.join(studio,'sdk/default/openharmony/js/build-tools/ace-loader/node_modules/terser'));
const paired=process.argv[2]==='--paired';
const main=path.join(__dirname,paired?'../watch-gt-paired':'../watch-gt-demo','entry/src/main/js/MainAbility');

async function compact() {
  const pages=paired?['index','rooms','dial','climate']:['rooms','dial','climate'];
  const sources=[...(paired?['app.js']:[]),'common/link.js',...pages.map(p=>'pages/'+p+'/'+p+'.js')];
  const output=[];
  const shape=paired&&fs.readFileSync(path.join(main,'app.js'),'utf8').match(/flat:(true|false)/)?.[1];
  const fixed=page=>shape&&(page==='dial'||page==='climate');
  if(paired){
    for(const page of pages){
      const base=path.join(main,'pages',page,page);
      const classes=new Map();
      const names='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
      const css=fs.readFileSync(base+'.css','utf8').replace(/^(\s*)\.(\w+)(?=\s*\{)/gm,(_,space,cls)=>{
        if(!classes.has(cls)){
          const i=classes.size;
          classes.set(cls,(i<52?'':'z')+names[i%52]);
        }
        return space+'.'+classes.get(cls);
      });
      let html=fs.readFileSync(base+'.hml','utf8').replace(/class="(\w+)"/g,(_,cls)=>{
        if(!classes.has(cls))throw Error('Missing style '+page+' '+cls);
        return 'class="'+classes.get(cls)+'"';
      });
      if(fixed(page))html=html.replace(/\bnavShape\b/g,shape==='true'?"'f'":"'r'");
      output.push([base+'.css',css],[base+'.hml',html]);
    }
  }
  for(const rel of sources){
    const file=path.join(main,rel);
    let input=fs.readFileSync(file,'utf8');
    if(fixed(rel.split('/')[1]))input=input
      .replace(/navShape:'[fr]',/,'').replace(/flat:(?:false|true),ac:(?:false|true),/,'')
      .replace('this.flat=!!session.flat;','').replace("this.navShape=this.flat?'f':'r';",'')
      .replaceAll('this.flat',shape);
    if(!paired&&/wearengine|io\.airdial/.test(input))throw Error('Use an offline demo only');
    if(!paired&&rel.startsWith('pages/')){
      const page=rel.split('/')[1];
      let link=fs.readFileSync(path.join(main,'common/link.js'),'utf8');
      if(page==='rooms')link=link.replace(/    for \(i=0;i<4;i\+\+\) if \(group[\s\S]*?return a;\n\}/,'    return null;\n}');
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
