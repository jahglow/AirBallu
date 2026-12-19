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
assert(process.argv[2],'Usage: node tests/watch-gt-demo-simulator.mjs <signed-demo.hap> [--en] [--fit]');
const input=path.resolve(process.argv[2]);
const flags=process.argv.slice(3);
const heap=131072;
const language=flags.includes('--en')?'en':'ru';
const fit=flags.includes('--fit');
const size=fit?['408','480']:['466','466'];
assert(flags.every(f=>f==='--en'||f==='--fit'));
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
assert(/^\d+\.\d+\.\d+$/.test(version));
assert(pos<bin.length,'Expected an embedded signed BIN');
const js=[...assets].filter(([key])=>key.endsWith('.js'));
assert(js.length>=6,'Expected multi-page JS demo');
assert(!js.some(([,code])=>code.includes('@system.wearengine')),'Use an offline demo HAP only');
assert.equal(manifest.pages[0],'pages/index/index');
for(const page of ['index','rooms','dial','history','settings'])assert(assets.has('pages/'+page+'/'+page+'.js'));
const name='demo-'+version.replaceAll('.','-')+'-'+language+'-';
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
const result={version,heap,language,localeOverride,transport:'embedded offline demo',gestures:[],controls:[],visits:[],folder:path.basename(out),hapSha256:hash(fs.readFileSync(input)),files:[...assets].filter(([key])=>/\.(js|bc)$/.test(key)).map(([key,b])=>({file:key,size:b.length,sha256:hash(b)})),samples:[],frames:[],issues:[],peakBytes:null};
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
  if(fit&&command.startsWith('Mouse'))args={x:Math.round(args.x*408/466),y:36+Math.round(args.y*408/466)};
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
    if(probe)transitions.push({probe,jpg:latest,ms:elapsed()});
    result.firstFrameMs??=elapsed();
  };
  if(!await Promise.race([once(ws,'open').then(()=>true),stopped]))return;
  await drive();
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
async function drag(x,y,endX,endY){
  const gesture={ms:elapsed(),drag:[x,y,endX,endY]};
  result.gestures.push(gesture);
  const start=transitions.length;
  probe='drag'+result.gestures.length;
  send('MousePress',{x,y});
  for(let i=1;i<=9;i++){
    await wait(28);
    send('MouseMove',{x:Math.round(x+(endX-x)*i/9),y:Math.round(y+(endY-y)*i/9)});
  }
  await wait(25);
  gesture.held=elapsed()-gesture.ms;
  gesture.frames=transitions.length-start;
  if(gesture.frames)gesture.first=transitions[start].ms-gesture.ms;
  probe='';
  send('MouseRelease',{x:endX,y:endY});
}
const left=()=>drag(350,240,85,240);
const right=()=>drag(85,240,350,240);
async function page(label,target,action){
  stage=label;
  const from=log.length;
  if(action)await action();
  const released=elapsed();
  if(['breezer-1-office','breezer-settings','history-air','breezer-dial-back'].includes(label))probe=label;
  await until(()=>seen(target,'show',from)&&seen(target,'demo',from)&&seen(target,'reply',from),target+' show/demo/reply at '+label);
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
async function drive(){
  await until(()=>latest&&seen('start','ready'),'start ready');
  await capture('start');
  await page('breezers','rooms');
  if(config.app.version.code>=1000027){
    await press(329,44);
    await until(()=>seen('companion','show'),'companion QR');
    await wait(340);await capture('qr');
    await page('back-from-qr','rooms',()=>press(229,405));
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
        await control('breezer-speed',()=>drag(135,300,135,262));
        await page('history-air','history',()=>press(142,141));
        if(config.app.version.code>=1000027){
          await drag(236,307,236,132);await wait(800);await capture('history-up');
          await drag(236,132,236,307);await wait(800);await capture('history-down');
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
      if(ac&&i===1){
        await control('ac-nursery-temperature',()=>drag(328,290,328,270));
        await page('ac-nursery-settings','settings',left);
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
    await drag(272,48,136,48);await wait(850);await capture('title-splits');
    await drag(136,48,272,48);await wait(850);await capture('title-breezers');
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
  result.issues.push(...new Set(log.match(/JS HEAP OOM|ERR_OUT_OF_MEMORY|Eval JS file failed|failed to load (?:snapshot|js)|uncaught exception|SyntaxError|ReferenceError|TypeError|RangeError|JS heap size out of range|heap total size: \d+|peak allocated bytes: \d+|Peak allocated = \d+ bytes|\b[^\s]*?(?:snapshot|bytecode) failed/gi)||[]));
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
  if(result.demoEvents.some(e=>/offline|invalid json/.test(e)))result.issues.push('Demo offline or invalid JSON');
  if(result.configured!==heap)result.issues.push('Unexpected heap limit');
  if(!finished)result.issues.push('Incomplete demo at '+stage);
  if(result.exited?.code!==0)result.issues.push('Simulator did not exit cleanly');
  result.ok=finished&&result.controls.length===5&&result.issues.length===0&&result.samples.length>0;
  if(!result.ok)process.exitCode=1;
  if(!result.ok)fs.writeFileSync(out+'/simulator.log',log);
  result.logHints=[...new Set(log.match(/(?:load|run|parse|file|read|execute|eval|use) (?:js|bc|snapshot|bytecode)\b|\b(?:app|home|index)\.(?:bc|js)\b/gi)||[])];
  result.transitions=transitions.map(({probe,jpg,ms},i)=>{
    const file=probe+'-'+i+'.jpg';
    fs.mkdirSync(out+'/motion',{recursive:true});
    fs.writeFileSync(out+'/motion/'+file,jpg);
    return {file,ms};
  });
  fs.writeFileSync(out+'/report.json',JSON.stringify(result,null,2)+'\n');
  console.log(result.ok?'PASS':'FAIL',out,'peak',result.peakBytes,'frames',result.frames.length,'controls',result.controls,'issues',result.issues);
}
