const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {project}=require('../tools/watch-i18n.cjs');
const read=file=>fs.readFileSync(path.join(__dirname,'../watch',file),'utf8');
const prefix='entry/src/main/js/MainAbility/';
function instance(code,bindings={}) {
  return vm.runInNewContext('(function(){'+code.replace(/^import .*$/gm,'').replace('export default','return')+'})()',bindings);
}
for(const args of [['--fit'],['--gt','--fit','--round=408'],['--gt','--demo','--round=408','--fit']])
  assert.throws(()=>project(read,args),/Expected/);
for(const demo of [false,true]){
  const args=demo?['--gt','--demo']:['--gt'];
  const fit=project(read,[...args,'--fit']);
  const round=project(read,[...args,'--round=408']);
  const page=(name,ext,build=fit)=>build.files[prefix+'pages/'+name+'/'+name+'.'+ext];
  assert.equal(fit.gt,true);
  assert.equal(fit.demo,demo);
  assert.equal(fit.files['entry/src/main/config.json'],round.files['entry/src/main/config.json']);
  assert.equal(fit.files[prefix+'common/link.js'].includes('@system.wearengine'),!demo);
  const app=instance(fit.files[prefix+'app.js']);
  assert.equal(app.data.flat,true);
  assert.equal(instance(round.files[prefix+'app.js']).data.flat,false);
  assert.equal(instance(project(read,args).files[prefix+'app.js']).data.flat,null);
  assert.equal(instance(page('rooms','js',round)).data.navShape,'r');
  assert.equal(instance(page('rooms','js')).data.navShape,'f');
  if(demo){
    for(const [build,radius] of [[fit,0],[round,204]]){
      const dial=page('dial','hml',build);
      assert.equal(dial.split('border-radius: '+radius+'px').length-1,4);
      assert.equal(dial.split('/common/demo/wash.png').length-1,3);
      assert.deepEqual([...dial.matchAll(/<chart\b[^>]*type="(\w+)"/g)].map(m=>m[1]),['bar','bar','line']);
    }
  }
  for(const name of ['index','companion']){
    const root=page(name,'css').split('}')[0];
    assert.match(root,/width:408px; height:480px;/);
    assert.match(root,/align-items:center;/);
    assert.match(root,/justify-content:center;/);
    assert.doesNotMatch(root,/padding-top/);
    assert.match(page(name,'css',round),/width:408px; height:408px;/);
    assert.equal(page(name,'hml'),page(name,'hml',round));
  }
  for(const name of demo?['rooms','dial','climate']:['rooms','dial','history','settings']){
    const layout=html=>html.replaceAll('border-radius: 204px','border-radius: 0px');
    assert.equal(layout(page(name,'hml')),layout(page(name,'hml',round)));
    assert.doesNotMatch(page(name,'css'),/\.fit \{|padding-top:36px/);
    assert.match(page(name,'css'),/\.viewport \{ width:408px; height:480px;/);
    assert.match(page(name,'css'),/\.position \{[^}]*top:456px;/);
    assert.doesNotMatch(page(name,'css',round),/\.fit \{/);
    assert.equal(instance(page(name,'js')).data.flat,true);
  }
  const threshold=build=>Number(page('dial','js',build).match(/d\.y < (\d+)/)[1]);
  assert.equal(threshold(fit),threshold(round)+36);
  let queries=0;
  const rooms=instance(page('rooms','js'),{
    getApp:()=>app,device:{getInfo(){queries++}},setTimeout(){return 1},clearTimeout(){}
  });
  Object.assign(rooms,rooms.data,{$t(){return 'ru'}});
  rooms.onShow();
  assert.equal(queries,0);
  assert.equal(rooms.flat,true);
  rooms.onHide();
}
const paired=project(read,['--gt','--paired','--fit']).files;
for(const name of ['rooms','dial','climate']){
  const key=prefix+'pages/'+name+'/'+name+'.';
  const css=paired[key+'css'],html=paired[key+'hml'];
  assert.match(css,/\.viewport \{ width:408px; height:480px;/);
  assert.doesNotMatch(css,/height:408px|padding-top:36px/);
  for(const [list,item] of [['devices','deviceRow'],['menu','action']]){
    const height=cls=>Number(css.match(new RegExp('[.]'+cls+' [{][^}]*?height:([0-9]+)px'))?.[1]);
    if(height(list))assert.equal(height(list),3*height(item)+(list==='menu'?height('menuHeader'):0));
  }
  if(name==='dial'){
    assert.match(css,/\.plot \{[^}]*height:184px/);
    assert.match(css,/\.wash \{[^}]*height:484px/);
    assert.match(css,/\.plotSide \{[^}]*top:210px/);
  }
}
console.log('Full-height FIT 408x480, native charts, flat indicators, rows and dial coordinates passed');

for(const shape of ['--round=390','--round=466','--fit']){
  const files=project(read,['--gt','--paired',shape]).files;
  for(const name of ['dial','climate']){
    const key=prefix+'pages/'+name+'/'+name+'.';
    const html=files[key+'hml'],js=files[key+'js'];
    assert.match(html,/<list class="menu" grab:swipe="menuSwipe">/);
    const menu=html.match(/<list [\s\S]*?<\/list>/)[0];
    assert.match(menu,/^<list [^>]+>\s*<list-item class="menuHeader">\s*<text class="back"[^>]+on:click="back"[^>]*>[^<]+<\/text>\s*<text class="status"[^>]*>{{status}}<\/text>\s*<\/list-item>\s*<list-item class="action"/);
    const height=cls=>Number(files[key+'css'].match(new RegExp('[.]'+cls+' [{][^}]*?height:([0-9]+)px'))?.[1]);
    assert.equal(height('menuHeader'),height('back')+height('status'));
    assert.equal(height('menu'),height('menuHeader')+3*height('action'));
    if(name==='dial'){
      assert.match(menu,/<list-item class="menuRow" for="{{filterRows}}">\s*<div class="filterRow">/);
      assert.match(menu,/<progress class="remaining"/);
      assert.match(menu,/<div class="reset" [^>]+on:click="choose\(\$item\)"/);
    }
    assert.doesNotMatch(menu,/<div class="action"/);
    const action=menu.match(/<list-item class="action"[\s\S]*?<\/list-item>/)[0];
    assert.equal((action.match(/<(?:image|text|div) /g)||[]).length,3);
    assert.match(action,/on:click="choose\(\$item\)"/);
    assert.match(action,/command\(\$item\).icon/);
    if(shape!=='--round=390')assert.equal(height('icon'),40);
    assert.doesNotMatch(menu,/touch(move|start|end)|scroll(end|bar)|on:scroll/);
    assert.doesNotMatch(html+js+files[key+'css'],/listThumb|flatThumb|rail|centerRail|stopped:/i);
    assert.match(html,/class="position".*hints/);
    assert.match(js,/function showHints/);
  }
}
