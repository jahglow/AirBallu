import {checkProgram} from './watch-gt-bytecode.mjs';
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
assert(process.argv[2],'Usage: node tests/watch-gt-simulator.mjs <trusted-local.hap> [heap-bytes] [--tap]');
const input=path.resolve(process.argv[2]);
const flags=process.argv.slice(3);
const heap=Number(flags.find(x=>/^\d+$/.test(x))||131072);
const tap=flags.includes('--tap');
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
const sharedRooms=config.app.version.code>=1000043;
const ext=sharedRooms?checkProgram(assets,manifest):'.js';
if(sharedRooms)assert.equal(manifest.versionCode,config.app.version.code);
const paired=sharedRooms||manifest.pages.includes('pages/samples/samples');
const auto=!paired&&config.app.version.code>=1000025;
if(sharedRooms)assert(pos<bin.length,'Expected an embedded signed BIN');
if(paired&&!sharedRooms){
  const page=assets.get('pages/index/index.js');
  assert(page?.includes('qrcode')&&page.includes('https://github.com/jahglow/AirBallu/releases/latest'));
  assert(page.includes('demo')&&page.includes('"button"'),'Missing Demo button');
}
const name='boot-'+version.replaceAll('.','-')+'-'+heap+(tap?'-tap':'');
const out=fs.mkdtempSync('/private/tmp/airballu-'+name+'-');
const app=out+'/MainAbility';
for(const [file,data] of assets){
  const dest=path.join(app,file);
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  fs.writeFileSync(dest,data);
}
assert.deepEqual(config.module.js[0].pages,manifest.pages);
assert.equal(manifest.versionName,version);
const result={version,heap,tap,folder:path.basename(out),hapSha256:hash(fs.readFileSync(input)),files:[...assets].filter(([key])=>/\.(js|bc)$/.test(key)).map(([key,b])=>({file:key,size:b.length,sha256:hash(b)})),samples:[],frames:[],issues:[],peakBytes:null};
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
function send(command,args={},type='action'){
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
  const size=['466','466'];
  const args=['-device','liteWearable','-shape','circle','-or',...size,'-cr',...size,'-j',app,'-url',result.urlArg,'-n',manifest.appID,'-s','airballu'+id,'-lws',String(port),'-sid',id,'-hs',String(heap)];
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
    assert.equal(f.readUInt32BE(12),466);
    assert.equal(f.readUInt32BE(16),466);
    assert.equal(f.readUInt16BE(40),0xffd8);
    latest=f.subarray(40);frames++;
    result.firstFrameMs??=elapsed();
  };
  if(!await Promise.race([once(ws,'open').then(()=>true),stopped]))return;
  await wait(auto?65:1000);snap('01-before');
  if(paired&&log.includes('rooms show'))result.issues.push('Expected QR before demo entry');
  if(auto){await wait(1100);}
  if(tap){
    const point={x:paired?278:233,y:paired?402:auto?305:270};
    result.tapMs=elapsed();
    send('MousePress',point);await wait(100);send('MouseRelease',point);
  }
  await wait(600);snap('02-after');
  await wait(5400);snap('03-plus6s');
}
let timer;
try{
  await Promise.race([run(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('timeout')),13000)})]);
}catch(err){result.issues.push(err.message==='timeout'?'timeout':err.code||err.name);process.exitCode=1}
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
  if((auto||tap)&&(!result.lifecycle.some(event=>event.endsWith('rooms show'))||
    result.frames[0]?.sha256===result.frames.at(-1)?.sha256))result.issues.push('Failed to open rooms');
  if(auto&&tap&&result.lifecycle.filter(e=>e.endsWith('rooms engine')).length<2)result.issues.push('Missing reconnect');
  if(paired&&!tap&&log.includes('rooms show'))result.issues.push('Unexpected navigation from QR');
  if(paired&&tap){
    const prefix='AB'+version.split('.').at(-1)+' rooms ';
    for(const event of ['show','demo','reply','list 4 4'])if(!log.includes(prefix+event))result.issues.push('Missing demo rooms '+event);
  }
  if(result.configured!==heap)result.issues.push('Unexpected heap limit');
  if(result.exited?.code!==0)result.issues.push('Simulator did not exit cleanly');
  result.ok=result.frames.length===3&&result.issues.length===0&&result.samples.length>0;
  if(!result.ok)process.exitCode=1;
  result.logHints=[...new Set(log.match(/(?:load|run|parse|file|read|execute|eval|use) (?:js|bc|snapshot|bytecode)\b|\b(?:app|home|index)\.(?:bc|js)\b/gi)||[])];
  fs.writeFileSync(out+'/report.json',JSON.stringify(result,null,2)+'\n');
  console.log(out,result.configured,result.peakBytes,'samples',result.samples.length,'frames',frames,'issues',result.issues,'hints',result.logHints);
}
