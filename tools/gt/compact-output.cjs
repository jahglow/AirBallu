const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const studio=process.env.DEVECO_STUDIO_HOME||'/Applications/DevEco-Studio.app/Contents';
const loader=path.join(studio,'sdk/default/openharmony/js/build-tools/ace-loader');
const {minify}=require(path.join(loader,'node_modules/terser'));
const {parse}=require(path.join(loader,'node_modules/acorn'));

function extractLayout(code){
  const tree=parse(code,{ecmaVersion:5});
  const modules=tree.body[0].expression.callee.body.body[0].declarations[0].init.properties;
  const layout={},edits=[];
  for(const entry of modules){
    const body=entry.value.body.body;
    if(body.length!==1)continue;
    const node=body[0].expression?.right;
    if(!node)continue;
    const expr=code.slice(node.start,node.end);
    if(node.type==='ObjectExpression'&&node.properties[0]?.key?.name==='classSelectors'){
      layout.styles=expr;
      edits.push([node,'getApp().breezerStyles()']);
    }else if(node.type==='FunctionExpression'&&node.body.body.length===2&&node.body.body[0].declarations?.[0]?.id.name==='_vm'&&node.body.body[1].argument?.callee?.name==='_c'){
      layout.render=code.slice(node.body.body[1].start,node.body.body[1].end);
      edits.push([node,'function(v){return getApp().breezerView(v||this,_c,_i,_l)}']);
    }
  }
  if(edits.length!==2||!layout.styles||!layout.render?.includes('"chart"'))throw Error('Unexpected Lite layout');
  for(const [node,value] of edits.reverse())code=code.slice(0,node.start)+value+code.slice(node.end);
  return {layout,code};
}

function stageSnapshots(root,target,output,temp){
  if(fs.existsSync(target)||target.startsWith(root+path.sep))throw Error('Use a new staging directory outside the build tree');
  fs.cpSync(root,target,{recursive:true,filter:file=>!/[.](js|map|bc)$/.test(file)});
  const dir=path.join(target,'assets/js/MainAbility');
  for(const name of output.keys()){
    fs.copyFileSync(path.join(temp,path.basename(name)+'.js.bc'),path.join(dir,name+'.bc'));
  }
}

async function main(){
  const root=path.resolve(process.argv[2]);
  const cfg=JSON.parse(fs.readFileSync(path.join(root,'config.json')));
  const routes=cfg.module.js[0].pages;
  const stage=process.argv[3]==='--snapshot-dir'&&process.argv[4];
  if(process.argv.length!==3&&(!stage||process.argv.length!==5||cfg.deviceConfig?.default?.debug!==true))
    throw Error('Expected debug Lite build and --snapshot-dir <new directory>');
  if(cfg.app.bundleName!=='io.airballu.watch'||routes.length!==4||!routes.includes('pages/rooms/rooms'))throw Error('Expected paired Lite output');
  const dir=path.join(root,'assets/js/MainAbility');
  const output=new Map();
  let common;
  for(const name of routes){
    if(!/^pages\/\w+\/\w+$/.test(name))throw Error('Invalid route');
    const source=fs.readFileSync(path.join(dir,name+'.js'),'utf8');
    let {code}=await minify(source,{ecma:5,mangle:{reserved:['getApp','requireModule','_vm']},compress:{defaults:false,dead_code:true,unused:true,conditionals:true,booleans:true,evaluate:true,join_vars:true,sequences:true},format:{comments:false,max_line_len:1024}});
    if(name==='pages/dial/dial'){
      const shared=extractLayout(code);
      common=shared.layout;
      code=shared.code;
    }
    output.set(name,code);
  }
  const app=fs.readFileSync(path.join(dir,'app.js'),'utf8');
  if(!app.includes('var _default = {'))throw Error('Missing Lite application');
  const assembled=app.replace('var _default = {',()=>`var _default = {
    breezerStyles:function(){return ${common.styles}},
    breezerView:function(_vm,_c,_i,_l){${common.render}},`);
  output.set('app',(await minify(assembled,{ecma:5,mangle:{reserved:['getApp','requireModule','_vm']},compress:{defaults:false,dead_code:true,unused:true,conditionals:true,booleans:true,evaluate:true,join_vars:true,sequences:true},format:{comments:false,max_line_len:1024}})).code);
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'airballu-bytecode-'));
  try{
    for(const [name,code] of output){
      if(!code||!code.includes('return ')||Buffer.byteLength(code)+1>49152)throw Error('Check compiled size of '+name);
      const file=path.join(temp,path.basename(name)+'.js');
      fs.writeFileSync(file,code+'\n');
      execFileSync(path.join(loader,'bin/jerry-snapshot'),['generate','-o',file+'.bc',file]);
      const snapshot=fs.readFileSync(file+'.bc');
      if(snapshot.length<24||snapshot.toString('ascii',0,4)!=='JRRY'||snapshot.readUInt32LE(4)!==49)throw Error('Unexpected SDK bytecode '+name);
      const bytes=snapshot.length;
      if(!bytes||bytes>24576)throw Error('Check snapshot size of '+name);
      console.log(name,fs.statSync(file).size,bytes);
    }
    if(stage)stageSnapshots(root,path.resolve(stage),output,temp);
    for(const [name,code] of output)fs.writeFileSync(path.join(dir,name+'.js'),code+'\n');
  }finally{fs.rmSync(temp,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
