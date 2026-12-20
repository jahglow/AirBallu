const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {inflateSync}=require('node:zlib');
const read=f=>fs.readFileSync(path.join(__dirname,'../watch',f),'utf8');
const {project}=require('../tools/watch-i18n.cjs');
const root='entry/src/main/js/MainAbility/';
function colors(png){
  const w=png.readUInt32BE(16),h=png.readUInt32BE(20);
  const bytes=inflateSync(png.subarray(41,41+png.readUInt32BE(33)));
  const out=new Set();
  for(let y=0;y<h;y++){
    const row=y*(w*4+1);
    assert.equal(bytes[row],0);
    for(let i=row+1;i<row+1+w*4;i+=4)if(bytes[i+3])out.add(bytes.toString('hex',i,i+3));
  }
  return out;
}
for(const size of ['--round=466','--fit']){
  const {files}=project(read,['--gt','--paired',size]);
  const page=(name,ext)=>files[root+'pages/'+name+'/'+name+'.'+ext];
  for(const [name,buttons] of Object.entries({index:['retryPhone','trial'],rooms:['refreshKey','retry'],dial:['reset','cancelReset']})){
    const css=page(name,'css');
    for(const cls of buttons){
      const rule=css.split('.'+cls+' {')[1].split('}')[0];
      assert.match(rule,/background-color:#1c1c1e;/);
      if(name!=='dial'&&cls!=='retryPhone')assert.match(rule,/ color:#58edd1;/);
    }
  }
  assert.deepEqual(colors(files[root+'common/art/refresh.png']),new Set(['58edd1']));
  const shape=size==='--fit'?'f':'r';
  for(const key of ['h20','h21','h30','h31','h32','v30','v31','v32']){
    assert.deepEqual(colors(files[root+'common/nav/'+shape+key+'.png']),new Set(['58edd1','626267']));
  }
  for(const name of ['dial','climate']){
    const js=page(name,'js');
    assert.match(js,/color: active \? '#103b3b' : '#1c1c1e'/);
    assert.match(js,/powerFill = .*'#103b3b' : '#1c1c1e'/);
    for(const color of ['#00b377','#eb933d','#e64548','#ffb66c'])assert(js.includes(color));
  }
  assert.match(page('dial','css'),/\.confirmReset .*color:#ff9a92; background-color:#441b1b;/);
  for(const color of ['#58edd1','#79baff','#c398ff','#ff9835','#3aedc5'])assert(files[root+'app.js'].includes(color));
}
console.log('GT and FIT controls, page indicators, warning, sensor and chart palettes passed');
