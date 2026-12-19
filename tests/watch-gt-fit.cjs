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
  assert.equal(instance(round.files[prefix+'app.js']).data.flat,null);
  for(const name of ['index','companion']){
    const root=page(name,'css').split('}')[0];
    assert.match(root,/width:408px; height:480px;/);
    assert.match(root,/align-items:center;/);
    assert.match(root,/justify-content:center;/);
    assert.doesNotMatch(root,/padding-top/);
    assert.match(page(name,'css',round),/width:408px; height:408px;/);
    assert.equal(page(name,'hml'),page(name,'hml',round));
  }
  for(const name of ['rooms','dial','history','settings']){
    assert.equal(page(name,'hml'),'<div class="fit">\n'+page(name,'hml',round).trimEnd()+'\n</div>\n');
    assert.match(page(name,'css'),/^\.fit \{ width:408px; height:480px; padding-top:36px;/);
    assert.match(page(name,'css'),/\.viewport \{ width:408px; height:408px;/);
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
console.log('FIT 408x480 live and demo profiles, centering, flat indicators and dial coordinates passed');
