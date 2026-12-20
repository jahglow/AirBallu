import {checkProgram,prepareFixture} from './watch-gt-bytecode.mjs';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import crypto from 'node:crypto';
import {spawn,execFileSync} from 'node:child_process';
import {setTimeout as wait} from 'node:timers/promises';
import {once} from 'node:events';
import assert from 'node:assert/strict';
process.umask(0o077);
const studio=process.env.DEVECO_STUDIO_HOME||'/Applications/DevEco-Studio.app/Contents';
const sim=path.resolve(studio,'sdk/default/hms/previewer/liteWearable/bin/Simulator');
assert(process.argv[2],'Usage: node tests/watch-gt-demo-simulator.mjs <signed.hap> [--en] [--fit] [--exit-root [--cached] | --exit-demo | --fast-scroll | --fast-scroll-ac | --retry | --slides | --idle | --stress | --filters | --returns | --pair-test | --cached | --power-test]');
const input=path.resolve(process.argv[2]);
const flags=process.argv.slice(3);
const powerTest=flags.includes('--power-test');
const fixture=flags.includes('--pair-test')||flags.includes('--cached')||powerTest;
const heap=131072;
const language=flags.includes('--en')?'en':'ru';
const fit=flags.includes('--fit');
const size=fit?['408','480']:['466','466'];
const retry=flags.includes('--retry'),idle=flags.includes('--idle');
const slides=flags.includes('--slides'),fastAC=flags.includes('--fast-scroll-ac');
const fastScroll=fastAC||flags.includes('--fast-scroll');
assert(!(fastAC&&flags.includes('--fast-scroll')));
const exitDemo=flags.includes('--exit-demo'),exitRoot=flags.includes('--exit-root');
const stress=flags.includes('--stress'),filters=flags.includes('--filters'),returns=flags.includes('--returns');
assert(flags.every(f=>['--en','--fit','--retry','--idle','--slides','--stress','--filters','--returns','--pair-test','--cached','--power-test','--exit-root','--exit-demo','--fast-scroll','--fast-scroll-ac'].includes(f)));
assert([fastScroll,retry,idle,slides,stress,filters,returns,exitRoot,exitDemo,fixture&&!retry&&!exitRoot].filter(Boolean).length<=1);
assert(!exitRoot||!fixture||(flags.includes('--cached')&&!powerTest&&!flags.includes('--pair-test')));
assert(!retry||!fixture||flags.includes('--pair-test'));
fs.accessSync(sim,fs.constants.X_OK);
assert(Number.isInteger(heap)&&heap>0&&heap<20*1024*1024);
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const zip=(...a)=>execFileSync('/usr/bin/unzip',a,{maxBuffer:10*1024*1024,stdio:['ignore','pipe','ignore']});
const names=zip('-Z1',input).toString().trim().split('\n');
assert(names.length===1&&/^[-a-zA-Z0-9_]+\.bin$/.test(names[0]),'Expected Lite BIN in HAP');
const bin=zip('-p',input,names[0]);
let pos=1;
function get(n){assert(n>=0&&pos+n<=bin.length);const b=bin.subarray(pos,pos+n);pos+=n;return b;}
function str(){return get(get(4).readUInt32BE()).toString();}
assert(str()==='io.airballu.watch');
const assets=new Map();let config;
while(pos+4<=bin.length&&bin.readUInt32BE(pos)>0&&bin.readUInt32BE(pos)<256){
  const filename=str(),dir=str();
  const data=get(Number(get(8).readBigUInt64BE()));
  if(filename==='config.json'&&!dir)config=JSON.parse(data);
  const prefix='/assets/js/MainAbility/';
  if(!(dir+'/').startsWith(prefix))continue;
  const rel=(dir+'/'+filename).slice(prefix.length);
  assert(rel.split('/').every(part=>/^[\w.\-]+$/.test(part)&&!['.','..'].includes(part)));
  assert(!assets.has(rel));
  assets.set(rel,data);
}
assert(config?.app.bundleName==='io.airballu.watch');
const manifest=JSON.parse(assets.get('manifest.json'));
assert(manifest.appID==='io.airballu.watch');
assert(manifest.pages.length>=1&&/^[\w/]+$/.test(manifest.pages[0]));
const version=config.app.version.name;
const sharedRooms=config.app.version.code>=1000043;
const ext=sharedRooms?checkProgram(assets,manifest):'.js';
if(sharedRooms)assert.equal(manifest.versionCode,config.app.version.code);
const paired=sharedRooms||manifest.pages.includes('pages/samples/samples');
if(config.app.version.code>=1000034){
  assert(fs.statSync(input).size<=900*1024,'Signed demo HAP exceeds 900 KiB. Check Lite image rasters and stale generated resources.');
  assert(assets.get(paired?'pages/index/index'+ext:'pages/companion/companion.js')?.includes('qrcode'),'Missing native QR');
}
assert(/^\d+\.\d+\.\d+$/.test(version));
assert(pos<bin.length,'Expected an embedded signed BIN');
const js=[...assets].filter(([key])=>key.endsWith(ext));
assert(js.length>=(config.app.version.code>=1000029?5:6),'Expected multi-page app');
if(!sharedRooms&&paired){
  for(const page of config.app.version.code>=1000041?['samples']:['samples','practice','cooling']){
    const code=assets.get('pages/'+page+'/'+page+'.js');
    assert(code&&!code.includes('wearengine')&&!code.includes('io.airdial.remote.personal'));
  }
  assert(assets.get(config.app.version.code>=1000041?'app.js':'pages/practice/practice.js').includes('chart'));
}
assert(!js.some(([file,code])=>(!paired||/pages\/(samples|practice|cooling)\//.test(file))&&code.includes('@system.wearengine')),'Use an offline demo HAP only');
assert.equal(manifest.pages[0],'pages/index/index');
for(const page of config.app.version.code>=1000029?['index','rooms','dial','climate']:['index','rooms','dial','history','settings'])assert(assets.has('pages/'+page+'/'+page+ext));
if(fixture){
  assert(paired);
  const {isolate}=await import('./watch-gt-fixture.mjs');
  const applyFixture=target=>isolate(target,flags.includes('--cached'),powerTest,retry);
  if(ext==='.bc')prepareFixture(assets,input,studio,applyFixture);
  else{
    for(const key of assets.keys())if(key.endsWith('.bc'))assets.delete(key);
    applyFixture(assets);
  }
}
const name=(fixture?'fixture-':'demo-')+version.replaceAll('.','-')+'-'+language+'-';
const out=fs.mkdtempSync(path.join('/private/tmp','airballu-'+name));
console.log('Output',out);
const app=out+'/MainAbility';
for(const [file,data] of assets){
  const dest=path.join(app,file);
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  fs.writeFileSync(dest,data);
}
assert.deepEqual(config.module.js[0].pages,manifest.pages);
assert.equal(manifest.versionName,version);
const localeFile='i18n/en-US.json';
let localeOverride=null;
if(language==='ru'&&assets.has(localeFile)){
  const marker=JSON.parse(assets.get(localeFile));
  assert(['ru','en'].includes(marker.strings.lang));
  if(marker.strings.lang==='en'){
    marker.strings.lang='ru';
    fs.writeFileSync(path.join(app,localeFile),JSON.stringify(marker));
    localeOverride={file:localeFile,key:'strings.lang',from:'en',to:'ru',scope:'simulator copy'};
  }
}
function verifyAssets(){
  for(const [rel,data] of assets){
    if(localeOverride?.file===rel)continue;
    assert.equal(hash(fs.readFileSync(path.join(app,rel))),hash(data),'Asset changed: '+rel);
  }
}
verifyAssets();
const result={version,heap,language,localeOverride,transport:fixture?'simulated Wear Engine and storage':'embedded offline demo',gestures:[],controls:[],visits:[],folder:path.basename(out),hapSha256:hash(fs.readFileSync(input)),files:[...assets].filter(([key])=>/\.(js|bc)$/.test(key)).map(([key,b])=>({file:key,size:b.length,sha256:hash(b)})),samples:[],frames:[],issues:[],peakBytes:null};
result.urlArg='/';
result.manifestPage=manifest.pages[0];
result.defaultIndexExists=assets.has('pages/index/index.js')||assets.has('pages/index/index.bc');
if(!result.defaultIndexExists)result.issues.push('Missing Lite root page pages/index/index');
if(result.manifestPage!=='pages/index/index')result.issues.push('Manifest first page does not match Lite root page');
const id=crypto.randomBytes(16).toString('hex');
const socket='/tmp/airballu'+id+'_commandPipe';
const server=net.createServer(),allocator=net.createServer();
let simulator,ws,client,latest,frames=0,log='',start=Date.now();
const elapsed=()=>Date.now()-start;
const transitions=[];
let probe='';

function send(command,args={},type='action'){
  if(fit&&command.startsWith('Mouse'))args={x:Math.round(args.x*408/466),y:paired?Math.round(args.y*480/466):36+Math.round(args.y*408/466)};
  if(client?.writable)client.write(JSON.stringify({version:'1.0.0',type,command,args})+'\0');
}
function snap(label){
  if(!latest){result.issues.push('missing '+label);return;}
  fs.writeFileSync(out+'/'+label+'.jpg',latest);
  result.frames.push({label,ms:elapsed(),frames,size:latest.length,sha256:hash(latest)});
}
function memory(msg){
  if(!msg||typeof msg!=='object')return;
  if('peakAllocBytes' in msg){
    const sample={ms:elapsed(),peak:Number(msg.peakAllocBytes),allocated:Number(msg.allocBytes),total:Number(msg.totalBytes)};
    result.samples.push(sample);
    if(Number.isFinite(sample.peak))result.peakBytes=Math.max(sample.peak,result.peakBytes??0);
  }else for(const v of Object.values(msg))if(v&&typeof v==='object')memory(v);
}
async function run(){
  await once(allocator.listen(0,'127.0.0.1'),'listening');
  const port=allocator.address().port;
  await new Promise(resolve=>allocator.close(resolve));
  await once(server.listen(socket),'listening');
  const connected=once(server,'connection');
  result.display=size;
  const args=['-device','liteWearable','-shape',fit?'rect':'circle','-or',...size,'-cr',...size,'-j',app,'-url',result.urlArg,'-n',manifest.appID,'-s','airballu'+id,'-lws',String(port),'-sid',id,'-hs',String(heap)];
  start=Date.now();
  simulator=spawn(sim,args,{cwd:path.dirname(sim),stdio:['ignore','pipe','pipe']});
  for(const stream of [simulator.stdout,simulator.stderr])stream.on('data',d=>{if(log.length<1e6)log+=d.toString()});
  const stopped=once(simulator,'exit').then(([code,signal])=>{result.exited={code,signal};return null});
  const connection=await Promise.race([connected,stopped]);
  if(!connection)return;
  [client]=connection;
  let buf='';
  const ready=new Promise(resolve=>client.on('data',data=>{
    buf+=data.toString();
    while(buf.includes('\0')){
      const i=buf.indexOf('\0'),raw=buf.slice(0,i);buf=buf.slice(i+1);
      if(!raw)continue;
      let msg;try{msg=JSON.parse(raw)}catch{continue}
      if(msg.MessageType==='imageWebsocket') resolve(true);
      memory(msg);
    }
  }));
  if(!await Promise.race([ready,stopped]))return;
  ws=new WebSocket('ws://127.0.0.1:'+port+'/'+id);
  ws.onerror=()=>{if(!result.issues.includes('socket failed'))result.issues.push('socket failed')};
  ws.binaryType='arraybuffer';
  ws.onmessage=e=>{
    const f=Buffer.from(e.data);
    assert.equal(f.readUInt32BE(0),0x12345678);
    assert.equal(f.readUInt32BE(12),Number(size[0]));
    assert.equal(f.readUInt32BE(16),Number(size[1]));
    assert.equal(f.readUInt16BE(40),0xffd8);
    latest=f.subarray(40);frames++;
    transitions.push({probe:probe||'frame',jpg:latest,ms:elapsed()});
    result.firstFrameMs??=elapsed();
  };
  if(!await Promise.race([once(ws,'open').then(()=>true),stopped]))return;
  if(exitRoot||exitDemo)await checkExit();
  else if(fastScroll)await checkFastScroll();
  else if(retry)await checkRetry();
  else if(fixture)await checkConnected();
  else if(slides)await checkSlides();
  else if(idle)await checkIdle();
  else if(returns)await checkReturns();
  else if(stress||filters)await checkLists();
  else await drive();
}
let stage='startup';
let finished=false;
const prefix='AB'+version.split('.').at(-1)+' ';
const seen=(page,event,from=0)=>log.slice(from).includes(prefix+page+' '+event);
async function until(test,description,timeout=4300){
  const limit=Date.now()+timeout;
  while(!test()){
    if(Date.now()>limit||result.exited)throw Error('Missing '+description);
    await wait(15);
  }
}
async function capture(label,requireChange=true){
  probe='';
  stage=label;
  const previous=result.frames.at(-1);
  if(requireChange){
    await until(()=>latest&&(!previous||(frames>previous.frames&&hash(latest)!==previous.sha256)),'new image at '+label,1500);
  }
  snap(String(result.frames.length).padStart(2,'0')+'-'+label);
}
async function press(x,y){
  result.gestures.push({ms:elapsed(),tap:[x,y]});
  send('MousePress',{x,y});await wait(95);send('MouseRelease',{x,y});
}
async function drag(x,y,endX,endY,delay=28){
  const gesture={ms:elapsed(),drag:[x,y,endX,endY]};
  result.gestures.push(gesture);
  const start=transitions.length;
  probe='drag'+result.gestures.length;
  send('MousePress',{x,y});
  for(let i=1;i<=9;i++){
    await wait(delay);
    send('MouseMove',{x:Math.round(x+(endX-x)*i/9),y:Math.round(y+(endY-y)*i/9)});
  }
  await wait(25);
  gesture.held=elapsed()-gesture.ms;
  gesture.frames=transitions.length-start;
  if(gesture.frames)gesture.first=transitions[start].ms-gesture.ms;
  probe='post'+result.gestures.length;
  send('MouseRelease',{x:endX,y:endY});
}
const left=()=>drag(350,240,85,240);
const right=()=>drag(85,240,350,240);
async function page(label,target,action){
  stage=label;
  const from=log.length;
  if(paired&&label==='breezers')assert(!seen('rooms','show'),'Expected QR before demo entry');
  if(action)await action();
  const released=elapsed();
  if(['breezer-1-office','breezer-settings','history-air','breezer-dial-back'].includes(label))probe=label;
  await until(()=>seen(target,'show',from)&&seen(target,'demo',from)&&(seen(target,'reply',from)||sharedRooms&&seen(target,'ready',from)),target+' show/demo/reply at '+label);
  if(target==='rooms')await until(()=>seen('rooms','list 4 4',from),'rooms list 4 4');
  const latency=elapsed()-released;
  await wait(target==='history'?800:460);
  probe='';
  await capture(label);
  result.visits.push({label,page:target,ms:elapsed(),releaseToReply:latency});
}
async function control(label,action,screen='dial'){
  stage=label;
  const from=log.length;
  const before=hash(latest);
  await action();
  await wait(790);
  const changed=hash(latest)!==before;
  const reply=seen(screen,'reply',from);
  result.controls.push({label,changed,reply,ms:elapsed()});
  await capture(label,false);
  if(!changed||!reply)result.issues.push('No visual change or reply for '+label);
}
async function arcTap(label,x,y){
  const from=log.length;
  await control(label,()=>press(x,fit?Math.round((36+y*408/466)*466/480):y));
  assert(!seen('history','show',from)&&!seen('settings','show',from));
  assert.equal((log.slice(from).match(/AB\d+ dial reply/g)||[]).length,1);
}
async function checkConnected(){
  await until(()=>latest&&seen('start','ready'),'start ready');
  await wait(450);
  await capture(flags.includes('--cached')?'cached':'connect',false);
  await until(()=>seen('rooms','list 4 4'),'list refresh');
  await wait(500);await capture('updated',false);
  for(const group of ['breezer','ac']){
    if(group==='ac'){await left();await wait(700);await capture('splits');}
    const from=log.length;
    await press(230,125);
    await until(()=>seen('dial','show',from),'connected dial');
    await wait(950);await capture(group);
    if(group==='breezer'){
      if(powerTest){
        await press(233,233);
        await until(()=>log.includes('Fixture power accepted'),'single power on');
        await wait(200);await capture('waiting');
        await press(233,233);await wait(250);
        assert.equal(hash(latest),result.frames.at(-1).sha256);
        await wait(750);await capture('confirmed');
        assert.equal(log.split('Fixture power accepted').length,2);
      }
      await press(146,142);await wait(800);await capture('air');
      await press(220,230);await wait(640);await capture('intake');
      await press(220,230);await wait(640);await capture('particles');
    }
    await left();await wait(900);await capture(group+'-settings');
    await right();await wait(550);
    if(group==='breezer'){await right();await wait(600);}
    const end=log.length;
    await right();await until(()=>seen('rooms','list 4 4',end),'connected return');
    await wait(550);await capture(group+'-return',false);
  }
  assert(!log.includes('Unexpected write in fixture'));
  verifyAssets();finished=true;
}
async function checkExit(){
  await until(()=>latest&&seen('start','ready'),'start ready');
  if(fixture)await until(()=>seen('rooms','list 4 4'),'cached list');
  else await until(()=>seen('start','offline'),'QR offline',15000);
  await wait(200);
  await capture(fixture?'cached':'qr');
  if(exitDemo){
    await page('breezers','rooms',()=>press(fit?250:278,fit?432:402));
    const from=log.length;
    await drag(12,233,310,233);
    await until(()=>seen('start','offline',from),'QR after leaving demo',15000);
    await wait(250);
    await capture('qr');
    assert(!seen('start','exit'));
  }else if(!fixture){
    await left();
    await drag(230,320,230,110);
    await wait(250);
    assert(!seen('start','exit')&&!seen('rooms','show'));
    await capture('still-qr',false);
  }
  const from=log.length,root=fixture?'rooms':'start';
  await drag(exitDemo?155:12,233,360,233);
  await until(()=>seen(root,'exit',from),root+' exit gesture');
  await wait(850);
  const after=log.slice(from);
  result.rootExit={root,gesture:result.gestures.length,destroyBeforeHarnessExit:after.includes(prefix+'destroy')};
  assert.equal(after.split(prefix+root+' exit').length-1,1);
  assert(!seen('rooms','show',from)&&!seen('start','ready',from));
  verifyAssets();finished=true;
}
async function checkFastScroll(){
  await until(()=>latest&&seen('start','ready'),'start ready');
  await wait(1200);
  await capture('start');
  await page('breezers','rooms',()=>press(fit?250:278,fit?432:402));
  if(fastAC){await left();await wait(650);await capture('splits');}
  await page(fastAC?'ac-office':'office','dial',()=>press(230,125));
  if(!fastAC)await page('air','history',left);
  const previous=fastAC?'dial':'history';
  await page('settings','settings',left);
  const from=log.length;
  let attempt=0;
  result.scroll=[];
  for(const [x,y,endX,endY] of [[205,343,230,126],[205,325,230,135],[220,125,195,332],[220,125,195,340]]){
    const index=result.gestures.length;
    const start=transitions.length;
    await drag(x,y,endX,endY,10);
    const gesture=result.gestures.at(-1);
    const changed=new Set(transitions.slice(start).map(t=>hash(t.jpg))).size;
    result.scroll.push({changed,first:gesture.first,held:gesture.held});
    await wait(attempt++%2?550:105);
    await capture('scroll-'+index);
    assert(!seen('history','show',from)&&!seen('dial','show',from));
  }
  assert(result.scroll.some(s=>s.changed>1),'No vertical motion in settings');
  await page('edge-back',previous,()=>drag(12,233,355,233));
  if(result.gestures.at(-1).frames<2)result.issues.push('Missing interactive settings edge return');
  await page('settings-again','settings',left);
  await page('list-back',previous,right);
  verifyAssets();finished=true;
}
async function checkRetry(){
  await until(()=>latest&&seen('start','ready'),'start ready');
  await until(()=>seen('start','offline'),'initial failure',15000);
  await wait(180);
  await capture('retry');
  const x=fit?104:146,y=fit?432:402;
  for(let i=0;i<5;i++){
    const offset=log.length;
    await press(x,y);
    await press(x,y);
    await wait(80);
    await capture('searching-'+i);
    await until(()=>seen('start','offline',offset),'retry failure',14000);
    await wait(170);
    await capture('retry-'+i);
    assert(!seen('rooms','show'),'Accidental entry into rooms');
  }
  if(fixture){
    assert.equal(log.split('Fixture failed search').length-1,6);
    assert.equal(log.split('Fixture subscribed').length-1,1);
    await press(x,y);
    await until(()=>seen('rooms','show'),'phone recovery');
    await wait(1200);await capture('recovered');
  }else await page('breezers','rooms',()=>press(fit?250:278,y));
  verifyAssets();finished=true;
}
async function checkIdle(){
  await until(()=>latest&&seen('start','ready'),'start ready');
  await wait(1050);
  await capture('start');
  await page('breezers','rooms',()=>press(fit?250:278,fit?432:402));
  async function pause(name){
    await wait(2140);await capture(name+'-idle');
  }
  await pause('rooms');
  await drag(230,325,230,130);await wait(520);await capture('rooms-moving');
  await drag(230,135,230,335);await wait(620);await capture('rooms-top');
  await page('office','dial',()=>press(230,125));
  await pause('dial');
  await page('air','history',left);
  await pause('history');
  await drag(226,340,226,92);await wait(570);await capture('intake');
  await page('options','settings',left);
  await pause('options');
  await drag(200,340,220,118);await wait(580);await capture('scroll');
  if(config.app.version.code>=1000048){
    const settled=hash(latest);
    await wait(2140);
    await capture('scroll-idle',false);
    if([1000051,1000053,1000055,1000057].includes(config.app.version.code)){
      assert.notEqual(hash(latest),settled,'Settings rail did not hide');
      const hidden=hash(latest);
      await wait(600);
      assert.equal(hash(latest),hidden,'Settings changed after the rail hid');
    }else assert.equal(hash(latest),settled,'Settings changed after scrolling stopped');
  }else await pause('scroll');
  verifyAssets();finished=true;
}
async function checkSlides(){
  await until(()=>latest&&seen('start','ready'),'start ready');
  await wait(1050);
  await capture('start');
  await page('breezers','rooms',()=>press(fit?250:278,fit?432:402));
  await page('office','dial',()=>press(230,125));
  result.slides=[];
  for(const [x,y] of [[265,145],[362,317],[350,240],[227,114],[331,349],[268,151]]){
    const from=transitions.length;
    await page('forward-'+y,'history',()=>drag(x,y,38,y));
    const gesture=result.gestures.at(-1),moving=transitions.slice(from,from+gesture.frames);
    const count=new Set(moving.map(t=>hash(t.jpg))).size;
    result.slides.push({x,y,count,first:gesture.first});
    if(count<3)result.issues.push('Missing intermediate frames at '+x+','+y);
    if(y===145){
      for(const [a,b] of [[340,92],[350,105],[100,360],[112,368]]){
        await drag(226,a,226,b);await wait(630);await capture('vertical-'+a);
      }
    }
    await page('back-'+y,'dial',right);
  }
  verifyAssets();finished=true;
}
async function checkReturns(){
  await until(()=>latest&&seen('start','ready'),'start ready');
  if(paired)await wait(1050);
  await capture('start');
  await page('breezers','rooms',paired?()=>press(fit?250:278,fit?432:402):undefined);
  result.returns=[];
  for(const group of ['breezer','ac']){
    if(group==='ac'){await left();await wait(650);await capture('splits');}
    for(const [x,y,end] of [[85,240,350],[14,218,360],[112,300,372],[238,136,438]]){
      const id=group+'-'+x;
      await page('open-'+id,'dial',()=>press(230,125));
      if(x===85){
        await page('next-'+id,group==='breezer'?'history':'settings',left);
        if(result.gestures.at(-1).frames<2)result.issues.push('No native forward slide: '+id);
        await page('dial-'+id,'dial',right);
      }
      const start=transitions.length,offset=log.length;
      await page('list-'+id,'rooms',()=>drag(x,y,end,y));
      const gesture=result.gestures.at(-1);
      const during=transitions.slice(start,start+gesture.frames);
      const after=transitions.slice(start+gesture.frames);
      const unexpected=after.filter(t=>hash(t.jpg)!==hash(latest));
      const shows=log.slice(offset).split(prefix+'rooms show').length-1;
      result.returns.push({id,during:during.length,after:after.length,unexpected:unexpected.length,shows,
        latency:after[0]?.ms-gesture.ms-gesture.held});
      if(during.length||!after.length||unexpected.length||shows!==1||seen('dial','show',offset))
        result.issues.push('Unstable return: '+id);
    }
  }
  verifyAssets();
  finished=true;
}

async function checkLists(){
  await until(()=>latest&&seen('start','ready'),'start ready');
  if(paired)await wait(1050);
  await capture('start');
  await page('breezers','rooms',paired?()=>press(fit?250:278,fit?432:402):undefined);
  const before=hash(latest);
  await right();await wait(550);await capture('edge',false);
  if(hash(latest)!==before)result.issues.push('First group moved on right swipe');
  await page('office','dial',()=>press(230,125));
  if(stress){
    for(let i=0;i<3;i++){
      await page('air'+i,'history',left);
      await page('options'+i,'settings',left);
      for(let n=0;n<4;n++){
        if(i%2)await drag(220,118,200,340);
        else await drag(200,340,220,118);
        await wait(490);await capture((i%2?'down':'up')+i+n,false);
      }
      await page('history-return'+i,'history',right);
      await page('dial'+i,'dial',right);
    }
    await page('return','rooms',right);
    for(let n=0;n<4;n++){
      await left();await wait(450);await capture('ac'+n);
      await right();await wait(450);await capture('breezer'+n);
    }
  }else{
    await page('air','history',left);
    await page('options','settings',left);
    await press(180,265);await wait(450);await capture('ionizer');
    for(let n=0;n<5;n++){
      await drag(200,340,220,118);await wait(560);await capture('row'+n,false);
    }
    const last=hash(latest);
    await press(200,298);await wait(350);await capture('bar',false);
    if(hash(latest)!==last)result.issues.push('Progress bar changed the display');
    await press(361,278);await wait(450);await capture('reset');
    await press(225,264);await wait(500);await capture('cancel',false);
    await page('history-return','history',right);
    await page('dial','dial',right);
    await page('return','rooms',right);
  }
  if(config.app.version.code>=1000035){
    const from=log.length;
    await drag(12,233,310,233);
    await until(()=>seen('rooms','exit',from),'exit gesture');
    if(sharedRooms)await until(()=>seen('start','ready',from),'QR after exit gesture');
  }
  await wait(1100);
  verifyAssets();
  finished=true;
}
async function drive(){
  await until(()=>latest&&seen('start','ready'),'start ready');
  if(paired)await wait(1050);
  await capture('start');
  await page('breezers','rooms',paired?()=>press(fit?250:278,fit?432:402):undefined);
  if(paired){
    const from=log.length;
    if(sharedRooms)await drag(12,233,310,233);else await press(320,45);
    await until(()=>seen('start','ready',from),'exit demo');
    await wait(1350);await capture('qr');
    await page('back-from-qr','rooms',()=>press(fit?250:278,fit?432:402));
  }else if(config.app.version.code>=1000027){
    await press(329,44);
    await until(()=>seen('companion','show'),'companion QR');
    await wait(340);await capture('qr');
    if(config.app.version.code>=1000035){
      const from=log.length;
      await drag(12,233,355,233);
      await until(()=>seen('rooms','resume',from),'return from QR');
      await wait(400);await capture('back-from-qr');
    }else await page('back-from-qr','rooms',()=>press(229,405));
  }
  for(const group of ['breezer','ac']){
    const ac=group==='ac';
    if(ac){
      await left();await wait(650);await capture('splits');
    }
    const hashes=new Set();
    for(let i=0;i<4;i++){
      const label=group+'-'+(i+1)+'-'+['office','nursery','bedroom','living'][i];
      if(i===3&&config.app.version.code>=1000027){
        await drag(230,330,230,130);await wait(850);await capture(group+'-scroll');
      }
      const y=config.app.version.code>=1000027?[125,233,337,358][i]:110+80*i;
      await page(label,'dial',()=>press(230,y));
      hashes.add(hash(latest));
      if(!ac&&i===0){
        if(config.app.version.code>=1000031){
          const from=log.length;
          await drag(139,299,192,297);await wait(350);await capture('short-horizontal',false);
          if(seen('rooms','show',from)||seen('history','show',from))result.issues.push('Short horizontal drag navigated');
        }
        if(config.app.version.code>=1000054){
          await arcTap('breezer-tick-speed-7',62,126);
          await arcTap('breezer-arc-12',438,304);
        }
        await control('breezer-speed',()=>drag(135,300,config.app.version.code>=1000031?159:135,262));
        await page('history-air','history',()=>press(142,141));
        if(config.app.version.code>=1000027){
          await drag(236,307,236,132);await wait(800);await capture('history-up');
          await drag(236,132,236,307);await wait(800);await capture('history-down');
        }
        if(config.app.version.code>=1000029){
          await press(222,235);await wait(580);await capture('history-temperature');
        }
        await press(222,235);await wait(580);await capture('history-particles');
        await page('breezer-settings','settings',left);
        await control('turbo',()=>press(204,148),'settings');
        if(config.app.version.code>=1000027){
          await drag(205,349,205,127);await wait(880);await capture('settings-scroll');
        }
        await page('history-back','history',right);
        await page('breezer-dial-back','dial',right);
        await wait(1250);await capture('countdown');
      }
      if(!ac&&i===3&&config.app.version.code>=1000040){
        await control('breezer-on',async()=>{
          await press(233,233);
          await wait(180);
          await capture('breezer-waiting');
          await press(233,233);
        });
      }
      if(ac&&i===1){
        if(config.app.version.code>=1000054){
          await arcTap('ac-arc-speed-1',31,312);
          await arcTap('ac-tick-30',368,83);
        }
        await control('ac-nursery-temperature',()=>drag(328,290,config.app.version.code>=1000031?313:328,270));
        await page('ac-nursery-settings','settings',left);
        if(config.app.version.code>=1000029){
          await drag(205,349,225,127);await wait(850);await capture('ac-options-scroll');
        }
        await page('ac-nursery-dial-back','dial',right);
        await control('nursery-off',()=>press(138,162));
        await control('nursery-on',()=>press(138,162));
      }
      await page(label+'-list','rooms',right);
    }
    if(hashes.size!==4)result.issues.push('Expected four distinct dial screenshots in '+group);
  }
  await right();await wait(650);await capture('breezers-return');
  if(config.app.version.code>=1000027){
    const startX=sharedRooms?280:paired?252:272;
    const endX=sharedRooms?175:125;
    await drag(startX,48,endX,48);await wait(850);await capture('title-splits');
    await drag(endX,48,startX,48);await wait(850);await capture('title-breezers');
  }
  await wait(1100);
  verifyAssets();
  finished=true;
}
let timer;
try{
  await Promise.race([run(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('timeout')),90000)})]);
}catch(err){result.issues.push(stage+' '+(err.message?.startsWith('Missing ')||err.message==='timeout'?err.message:err.code||err.name));process.exitCode=1}
finally{
  clearTimeout(timer);
  send('exit');ws?.close();client?.end();server.close();if(allocator.listening)allocator.close();
  await wait(600);
  if(simulator&&simulator.exitCode===null&&!simulator.signalCode){simulator.kill();await wait(200)}
  if(simulator&&simulator.exitCode===null&&!simulator.signalCode)simulator.kill('SIGKILL');
  result.issues.push(...new Set(log.match(/Exception backtrace|Change event is error|JS HEAP OOM|ERR_OUT_OF_MEMORY|ERR_REF_COUNT_LIMIT|JS REF LIMIT|Eval JS file failed|failed to load (?:snapshot|js)|uncaught exception|SyntaxError|ReferenceError|TypeError|RangeError|JS heap size out of range|heap total size: \d+|peak allocated bytes: \d+|Peak allocated = \d+ bytes|\b[^\s]*?(?:snapshot|bytecode) failed/gi)||[]));
  result.configured=Number(log.match(/CommandParser js heap: (\d+)/)?.[1])||null;
  result.rootConfirmed=/CommandParser url: \/\s*$/m.test(log);
  result.lifecycle=log.match(/\bAB\d\d (?:create|destroy|(?:start |rooms |dial |history |settings )?(?:init|module|ready|show|tap|offline|engine|load)|locale ready|router ready)\b/g)||[];
  result.simulatorMessages=[...new Set(log.match(/No persistent properties path found|connect socket failed|TraceTool::pipe connect failed|current state\(\d\) is invalid when changing .*? state|LIFECYCLE: JS Ability will be hidden|SendResult commandResult|statemachine init failed|no SM when performing show/gi)||[])];
  if(!result.rootConfirmed)result.issues.push('Simulator did not confirm root URL');
  if(/statemachine init failed|no SM when performing show|Start args is invalid/i.test(log))result.issues.push('Lite initialization failed');
  const loggedPeak=Number(log.match(/peak allocated bytes: (\d+)/i)?.[1]);
  result.peakSource=result.peakBytes!==null?'memoryUsage':loggedPeak?'Simulator log':null;
  if(loggedPeak)result.peakBytes=Math.max(result.peakBytes||0,loggedPeak);
  if(!result.lifecycle.some(event=>event.endsWith('start ready')))result.issues.push('Missing first page ready event');
  result.demoEvents=log.match(/\bAB\d+ (?:start|rooms|dial|history|settings) (?:init|ready|show|registered|reply|offline|demo|engine|timeout|list \d+ \d+|invalid json|to \w+)\b/g)||[];
  if(result.demoEvents.some(e=>/offline|invalid json/.test(e)&&!(paired&&e.endsWith(' start offline'))))result.issues.push('Demo offline or invalid JSON');
  if(result.configured!==heap)result.issues.push('Unexpected heap limit');
  if(!finished)result.issues.push('Incomplete demo at '+stage);
  if(result.exited?.code!==0)result.issues.push('Simulator did not exit cleanly');
  result.ok=finished&&result.controls.length===(fastScroll||exitRoot||exitDemo||retry||idle||slides||stress||filters||returns||fixture?0:config.app.version.code>=1000054?10:config.app.version.code>=1000040?6:5)&&result.issues.length===0&&result.samples.length>0;
  if(!result.ok)process.exitCode=1;
  if(!result.ok)fs.writeFileSync(out+'/simulator.log',log);
  result.logHints=[...new Set(log.match(/(?:load|run|parse|file|read|execute|eval|use) (?:js|bc|snapshot|bytecode)\b|\b(?:app|home|index)\.(?:bc|js)\b/gi)||[])];
  result.durationMs=elapsed();
  result.transitions=transitions.map(({probe,jpg,ms},i)=>{
    const file=probe+'-'+i+'.jpg';
    fs.mkdirSync(out+'/motion',{recursive:true});
    fs.writeFileSync(out+'/motion/'+file,jpg);
    return {file,ms};
  });
  fs.writeFileSync(out+'/report.json',JSON.stringify(result,null,2)+'\n');
  console.log(result.ok?'PASS':'FAIL',out,'peak',result.peakBytes,'frames',result.frames.length,'controls',result.controls,'issues',result.issues);
}
