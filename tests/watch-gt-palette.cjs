const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {inflateSync}=require('node:zlib');
const read=f=>fs.readFileSync(path.join(__dirname,'../watch',f),'utf8');
const {project}=require('../tools/watch-i18n.cjs');
const palette=require('../tools/gt/colors.json');
const {resolve,tokenize}=require('../tools/gt/colors.cjs');
const templates=path.join(__dirname,'../tools/gt');
for(const name of fs.readdirSync(templates)){
  if(name==='colors.cjs'||!/[.](?:c?js|hml|css)$/.test(name))continue;
  assert.doesNotMatch(fs.readFileSync(path.join(templates,name),'utf8'),/#[a-f\d]{3,8}\b|rgba?\(\s*\d/gi,name+' must use color tokens');
}
const example={'sample.css':'color:var(--accent); background-color:#58edd1;'};
tokenize(example);
resolve(example,{...palette,accent:'#123456'});
assert.equal(example['sample.css'],'color:#123456; background-color:#123456;');
assert.throws(()=>resolve({'bad.css':'color:var(--missing);'}),/Unknown color token/);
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
  for(const [name,buttons] of Object.entries({index:['reset','trial'],rooms:['refreshKey','retry'],dial:['reset','cancelReset']})){
    const css=page(name,'css');
    for(const cls of buttons){
      const rule=css.split('.'+cls+' {')[1].split('}')[0];
      assert.ok(rule.includes('background-color:'+palette.surface+';'));
      if(name!=='dial'&&cls!=='reset')assert.ok(rule.includes(' color:'+palette.accent+';'));
    }
  }
  for(const [name,source] of Object.entries(files)){
    if(!/\.(?:js|hml|css)$/.test(name))continue;
    assert.doesNotMatch(source,/var\(--/);
    for(const value of source.match(/#[a-f\d]{3,8}\b|rgba?\([^)]+\)/gi)||[])
      assert.ok(Object.values(palette).includes(value),name+' contains an unlisted color '+value);
  }
  assert.ok(page('index','css').split('.code {')[1].split('}')[0].includes('color:'+palette.accent+';'));
  for(const name of ['index','dial'])assert.ok(page(name,'hml').includes('class="resetIcon" src="/common/art/recirc.png"'));
  assert.ok(!files[root+'common/art/refresh.png']);
  const shape=size==='--fit'?'f':'r';
  for(const key of ['h20','h21','h30','h31','h32','v30','v31','v32']){
    assert.deepEqual(colors(files[root+'common/nav/'+shape+key+'.png']),new Set([palette.accent.slice(1),palette.inactive.slice(1)]));
  }
  for(const name of ['dial','climate']){
    const js=page(name,'js');
    const fills="'"+palette.selected+"' : '"+palette.surface+"'";
    assert.ok(js.includes('color: active ? '+fills));
    assert.ok(js.split('\n').some(line=>line.includes('powerFill = ')&&line.includes(fills)));
    for(const key of ['good','warning','danger','heat'])assert(js.includes(palette[key]));
  }
  const confirm=page('dial','css').split('.confirmReset {')[1].split('}')[0];
  assert.ok(confirm.includes('color:'+palette['danger-text']+'; background-color:'+palette['danger-surface']+';'));
  for(const key of ['accent','outdoor','coarse','intake-bars','air-bars'])assert(files[root+'app.js'].includes(palette[key]));
}
console.log('GT and FIT controls, page indicators, warning, sensor and chart palettes passed');
