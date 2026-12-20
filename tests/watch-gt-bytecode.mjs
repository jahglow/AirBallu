import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';

export function checkProgram(assets,manifest){
  const pages=['index','rooms','dial','climate'].map(name=>'pages/'+name+'/'+name);
  assert.deepEqual(manifest.pages,pages);
  const ext=assets.has('app.bc')?'.bc':'.js';
  const names=['app',...pages].map(page=>page+ext);
  assert.deepEqual([...assets.keys()].filter(file=>/\.(js|bc|map)$/.test(file)).sort(),names.sort());
  for(const name of names){
    const code=assets.get(name);
    if(ext==='.bc'){
      assert(code.length>=24&&code.length<=24576);
      assert(code.subarray(0,8).equals(Buffer.from('4a52525931000000','hex')));
    }
    if(name==='app'+ext)assert(code.includes('chart'));
    else assert(code.includes('@system.wearengine')&&code.includes('trial'),'Missing transport switch in '+name);
  }
  const start=assets.get(pages[0]+ext);
  for(const marker of ['https://github.com/jahglow/AirBallu/releases/latest','demo','button','qrcode'])assert(start.includes(marker));
  return ext;
}

export function prepareFixture(assets,input,studio,isolate){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'airballu-fixture-code-'));
  const root=path.join(input.slice(0,-4),'assets/js/MainAbility');
  const compiler=path.join(studio,'sdk/default/openharmony/js/build-tools/ace-loader/bin/jerry-snapshot');
  function compile(data){
    const src=path.join(dir,'unit.js'),out=path.join(dir,'unit.bc');
    fs.writeFileSync(src,data);
    execFileSync(compiler,['generate','-o',out,src]);
    return fs.readFileSync(out);
  }
  try{
    const code=new Map();
    for(const [name,bytes] of assets){
      if(!name.endsWith('.bc'))continue;
      const js=name.slice(0,-3)+'.js';
      const source=fs.readFileSync(path.join(root,js));
      assert(compile(source).equals(bytes),'Build output mismatch for '+name);
      code.set(js,source);
    }
    isolate(code);
    for(const [js,source] of code)assets.set(js.slice(0,-3)+'.bc',compile(source));
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
