// Exercise the packaged live dial at phone size with a fake Android interface.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const src=fs.readFileSync(path.resolve(__dirname,'../phone/app/src/main/assets/dial.html'),'utf8');
 assert.doesNotMatch(src,/devices=|детская|Тестовые данные/i);
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  const p=await browser.newPage({viewport:{width:360,height:670}});
  p.setDefaultTimeout(2800);
  const errors=[];p.on('pageerror',err=>errors.push(err.message));
  p.on('request',req=>{if(req.url().startsWith('http'))errors.push('Unexpected request');});
  await p.evaluate(()=>{
   const row=window.testRow=['b','Большая детская',1,4,19,691,4,0,1,1,0,0,2,2,1,165];
   window.sent=[];window.enabled=0;window.extra=[44,36,1];
   window.AirBallu={order:()=>JSON.stringify([["c","b"],["a"]]),roomIndex:()=>1,closePage:()=>{},request:body=>{
    const q=JSON.parse(body);
    window.sent.push(q);
    if(q.op==='set'){
      if(q.k==='F'||q.k==='P'||q.k==='d')window.extra[{F:0,P:1,d:2}[q.k]]=q.x;
      else row[q.k==='t'?4:q.k==='l'?11:3]=q.x;
    }
    const r={v:1,id:q.id,w:window.enabled,r:[['a','Первая',...row.slice(2)],row]};
    if(q.l)r.o=[['c','Большая детская',2,1,24,2,122]];
    if(q.u){r.u=q.u;r.r=[row];if(q.f===1)r.f=window.extra;r.turbo=window.turbo;}
    if(q.h)r.h=[691,17,4,36,100].map(v=>[v,0,...Array(24).fill(v)].join(',')).concat(1);
    setTimeout(()=>window.onAirReply(JSON.stringify(r)),20);
   }};
  });
  await p.setContent(src);
  await p.waitForSelector('.roomTitle');
  assert.equal(await p.locator('.roomTitle').textContent(),'Большая детская');
  assert.ok(await p.locator('.roomTitle').evaluate(n=>n.scrollWidth<=n.clientWidth));
  assert.equal(await p.locator('.status').textContent(),'Только чтение');
  assert.equal(await p.locator('.temperature').first().textContent(),'16,5');
  assert.equal(await p.locator('#tempLabel').textContent(),'Приток °C');
  assert.equal(await p.locator('.reading').first().textContent(),'691');
  const box=await p.locator('#bezel').boundingBox();
  assert.ok(box.width<=360 && box.width>285 && box.x>=0);
  async function up(){
   await p.mouse.move(box.x+22,box.y+box.height*.65);
   await p.mouse.down();await p.mouse.move(box.x+25,box.y+box.height*.4,{steps:5});await p.mouse.up();
   await p.waitForTimeout(250);
  }
  await up();assert.equal(await p.evaluate(()=>window.sent.length),2);
  assert.equal(await p.evaluate(()=>window.sent[1].u),'b');
  await p.evaluate(()=>{window.enabled=1;vm.refresh()});await p.waitForTimeout(90);
  await up();assert.equal(await p.locator('.speed').textContent(),'6');
  assert.equal(await p.evaluate(()=>window.sent.at(-1).d),'b');
  const x=box.x+box.width-22;
  await p.mouse.move(x,box.y+box.height*.65);await p.mouse.down();
  await p.mouse.move(x,box.y+box.height*.4,{steps:6});await p.waitForTimeout(240);
  assert.equal(await p.evaluate(()=>vm.target),'23');assert.equal(await p.evaluate(()=>vm.tempPage),1);
  assert.equal(await p.evaluate(()=>window.sent.at(-1).k),'s');
  await p.mouse.up();await p.waitForTimeout(265);
  assert.equal(await p.evaluate(()=>window.sent.at(-1).x),23);
  assert.equal(await p.evaluate(()=>window.sent.at(-1).k),'t');
  await p.mouse.click(box.x+box.width*.3,box.y+box.height*.3);
  await p.waitForSelector('#plot svg');
  const amounts=()=>p.locator('.legend b').allTextContents();
  assert.deepEqual(await amounts(),['691']);
  await p.locator('#tabs button').nth(1).click();assert.deepEqual(await amounts(),['16,5']);
  await p.locator('#tabs button').last().click();
  assert.equal(await p.locator('polyline').count(),3);
  assert.deepEqual(await amounts(),['4','36','100']);
  assert.deepEqual(await p.locator('.legend b').evaluateAll(nodes=>nodes.map(x=>x.style.color)),
    ['rgb(71, 223, 161)','rgb(255, 98, 111)','rgb(255, 181, 83)']);
  const oldTip=await p.locator('.tip').first().getAttribute('cy');
  await p.evaluate(()=>{window.airPause();testRow[6]=22;testRow[15]=72;testRow[5]=885});
  const scroll=await p.evaluate(()=>window.scrollY);
  await p.waitForTimeout(100);
  await p.evaluate(()=>window.airResume());
  await p.waitForFunction(()=>document.querySelector('.legend b').textContent==='22');
  assert.equal(await p.evaluate(()=>window.scrollY),scroll);
  assert.equal(await p.locator('.tr .reading').textContent(),'22');
  assert.notEqual(await p.locator('.tip').first().getAttribute('cy'),oldTip);
  assert.deepEqual(await amounts(),['22','36','100']);
  assert.ok(await p.locator('#plot text').count()>=3);
  const tip=await p.locator('.tip').first().boundingBox();assert.ok(Math.abs(tip.height-tip.width)<.01);
  await p.locator('#tabs button').first().click();assert.deepEqual(await amounts(),['885']);
  await p.locator('#tabs button').nth(1).click();assert.deepEqual(await amounts(),['7,2']);
  const beforeZero=await p.locator('#functions button').first().elementHandle();
  await p.evaluate(()=>{testRow[6]=0;window.airRefresh()});
  await p.locator('#tabs button').last().click();
  await p.waitForFunction(()=>document.querySelector('.legend b').textContent==='0');
  assert.ok(await beforeZero.evaluate(n=>n.isConnected));
  assert.deepEqual(await p.locator('.percent').allTextContents(),['44%','36%']);
  await p.locator('.reset').first().click();await p.locator('.confirmReset').click();
  await p.waitForFunction(()=>actions.some(x=>x.key==='F'&&x.old===100));
  assert.deepEqual(await p.evaluate(()=>window.extra),[100,36,1]);
  assert.equal(await p.evaluate(()=>window.sent.at(-1).u),'b');
  await p.locator('.action').filter({hasText:'Автооткл.'}).click();
  await p.waitForFunction(()=>actions.some(x=>x.key==='d'&&x.old===0));
  assert.deepEqual(await p.evaluate(()=>window.extra),[100,36,0]);
  const track=p.locator('.action').filter({hasText:'Мелодия'});
  const selectedSong=()=>track.locator('small').textContent();
  const writes=()=>p.evaluate(()=>sent.filter(q=>q.k==='l').map(q=>[q.old,q.x]));
  await track.click();await p.waitForTimeout(700);
  assert.equal(await selectedSong(),'Море…');
  await track.click();await p.waitForTimeout(1450);
  assert.equal(await selectedSong(),'Лес…');assert.deepEqual(await writes(),[]);
  await p.waitForFunction(()=>testRow[11]===3);
  await p.waitForTimeout(85);assert.equal(await selectedSong(),'Лес');
  assert.deepEqual(await writes(),[[0,3]]);
  for(const name of ['Птицы…','Костёр…','Выкл…']){
   await track.click();await p.waitForTimeout(70);assert.equal(await selectedSong(),name);
  }
  await p.waitForFunction(()=>testRow[11]===0);
  assert.deepEqual(await writes(),[[0,3],[3,0]]);
  await p.waitForTimeout(100);
  await track.click();await p.evaluate(()=>window.airPause());await p.waitForTimeout(2070);
  assert.deepEqual(await writes(),[[0,3],[3,0]]);
  await p.evaluate(()=>{testRow[11]=1;window.airResume()});
  await p.waitForFunction(()=>current[11]===1);
  assert.equal(await selectedSong(),'Выкл');
  await track.click();await p.waitForTimeout(70);assert.equal(await selectedSong(),'Море…');
  await p.evaluate(()=>{window.airPause();window.airResume()});await p.waitForTimeout(125);
  await p.evaluate(()=>{window.turbo=65;testRow[2]=4;window.airRefresh()});
  const clock=p.locator('#turboClock');
  await clock.waitFor();
  assert.equal(await clock.textContent(),'01:05');
  assert.equal(await p.locator('.speed').textContent(),'9');
  const requests=await p.evaluate(()=>window.sent.length);
  await p.waitForFunction(()=>document.querySelector('#turboClock').textContent==='01:04');
  assert.equal(await p.evaluate(()=>window.sent.length),requests);
  await p.evaluate(()=>window.airPause());
  assert.equal(await clock.isVisible(),false);
  await p.evaluate(()=>{window.turbo=2;window.airResume()});
  await clock.waitFor();
  assert.equal(await clock.textContent(),'00:02');
  await p.evaluate(()=>{window.turbo=-1;window.airRefresh()});
  await clock.waitFor({state:'hidden'});
  // Use the live WebView bridge, including the round trip of before/after values.
  await p.evaluate(()=>{
   let items=[];
   AirBallu.timers=id=>id==='b'?JSON.stringify({items,used:items.map(x=>x.id)}):'offline';
   AirBallu.editTimer=(room,body,serial)=>{
    const edit=JSON.parse(body);
    window.lastEdit={room,...edit};
    window.confirmEdit=error=>{
     if(!error)items=edit.after?[{...edit.after,id:edit.id}]:[];
     window.timerResult(serial,error);
    };
    return true;
   };
  });
  await p.locator('#openTimers').click();await p.locator('#timerAdd').click();
  await p.locator('#timerName').fill('Weekdays');
  await p.locator('[data-mask="31"]').click();await p.locator('#timerSave').click();
  assert.equal(await p.getAttribute('#timers','aria-busy'),'true');
  const edit=await p.evaluate(()=>lastEdit);
  assert.equal(edit.room,'b');assert.equal(edit.before,null);
  assert.deepEqual(edit.after.repeat,[true,true,true,true,true,false,false]);
  assert.equal(edit.after.state.speed,0);assert.equal(edit.after.state.mode,2);
  await p.evaluate(()=>confirmEdit(''));
  await p.locator('[data-toggle]').click();
  assert.equal(await p.getAttribute('[data-toggle]','aria-checked'),'true');
  const disabled=await p.evaluate(()=>lastEdit);
  assert.deepEqual(disabled.before,edit.after);
  assert.deepEqual(disabled.after,{...edit.after,enable:false});
  await p.evaluate(()=>confirmEdit('stale'));
  assert.equal(await p.getAttribute('[data-toggle]','aria-checked'),'true');
  await p.locator('[data-toggle]').click();await p.evaluate(()=>confirmEdit(''));
  assert.equal(await p.getAttribute('[data-toggle]','aria-checked'),'false');
  await p.evaluate(()=>airBack());
  for(const [mode,dir,key] of [[2,0,'S0'],[2,1,'S1'],[3,1,'N1']]){
   await p.evaluate(([mode,dir])=>{testRow[2]=mode;testRow[3]=3;testRow[7]=dir;window.scrollTo(0,0);airRefresh()},[mode,dir]);
   await p.waitForFunction(([m,d])=>current[2]===m&&current[7]===d&&current[3]===3,[mode,dir]);
   await up();
   assert.deepEqual(await p.evaluate(()=>{const q=sent.filter(r=>r.op==='set').at(-1);return [q.k,q.old,q.x]}),[key,3,5]);
  }
  await p.locator('#detail .back').click();
  await p.waitForFunction(()=>vm.rooms.length===2&&document.querySelectorAll('.room').length===3);
  assert.equal(await p.locator('.room').count(),3);
  assert.deepEqual(await p.locator('.heading').allTextContents(),['Бризеры','Сплиты']);
  await p.locator('#grouping').click();
  assert.deepEqual(await p.locator('.heading').allTextContents(),['Большая детская','Первая']);
  assert.deepEqual(await p.locator('.room').evaluateAll(nodes=>nodes.map(el=>el.dataset.id)),['b','c','a']);
  await p.locator('#grouping').click();
  for(const sample of require('./indicators.json')){
    const result=await p.evaluate(({row,ac})=>{
      const container=document.createElement('div');
      container.innerHTML=card(row,ac);
      const src=el=>Object.keys(assets).find(k=>assets[k]===el.getAttribute('src')).split('/').pop().split('.')[0];
      const status=container.querySelector('.state');
      return [status.textContent,Array.from(status.querySelectorAll(':scope>img'),src),status.getAttribute('aria-label')];
    },sample);
    assert.deepEqual(result,[sample.fan||sample.spoken,sample.icons,sample.spoken]);
    assert.equal(new Set(result[1]).size,result[1].length);
  }
  const acPage=await browser.newPage({viewport:{width:360,height:670}});
  acPage.on('pageerror',err=>errors.push(err.message));
  await acPage.evaluate(()=>{
    window.sent=[];
    const rows=[['c','Зал',2,1,24,2,122],['d','Спальня',4,0,23,4,-1000]];
    window.AirBallu={roomGroup:()=>1,roomIndex:()=>1,request:body=>{
      const q=JSON.parse(body);
      window.sent.push(q);
      if(q.k==='O')rows[1][2]=q.x?rows[1][5]:0;
      if(q.k==='t1'){rows[1][2]=rows[1][5]=1;rows[1][4]=q.x;}
      setTimeout(()=>window.onAirReply(JSON.stringify(q.l?{v:1,id:q.id,w:1,r:[],o:rows}:{v:1,a:1,id:q.id,w:1,r:[rows[1]],u:q.u})),10);
    }};
  });
  await acPage.setContent(src);
  await acPage.waitForSelector('.powerKey:visible');
  assert.equal(await acPage.locator('.roomTitle').textContent(),'Спальня');
  assert.equal(await acPage.locator('.speed').textContent(),'Авто');
  assert.equal(await acPage.locator('.powerText').textContent(),'ON');
  assert.equal(await acPage.evaluate(()=>window.sent[0].a),1);
  await acPage.locator('.powerKey').click();
  await acPage.waitForFunction(()=>vm.powerText==='OFF');
  const dial=await acPage.locator('#bezel').boundingBox();
  await acPage.mouse.click(dial.x+dial.width/2,dial.y+dial.height/2);
  await acPage.waitForFunction(()=>document.querySelector('.status').textContent==='Авто…');
  const tx=dial.x+dial.width-22;
  await acPage.mouse.move(tx,dial.y+dial.height*.65);
  await acPage.mouse.down();await acPage.mouse.move(tx,dial.y+dial.height*.57,{steps:5});
  await acPage.mouse.up();
  await acPage.waitForFunction(()=>vm.powerText==='ON' && vm.status==='Авто');
  const last=await acPage.evaluate(()=>window.sent.at(-1));
  assert.deepEqual([last.d,last.k,last.x,last.old],['d','t1',24,23]);
  await acPage.waitForTimeout(2110);
  assert.deepEqual(await acPage.evaluate(()=>sent.filter(q=>q.op==='set').map(q=>q.k)),['O','t1']);
  await acPage.evaluate(()=>{window.nav=[];AirBallu.navigate=k=>nav.push(k);airBack()});
  assert.deepEqual(await acPage.evaluate(()=>window.nav),['stepBack','close']);
  await acPage.evaluate(()=>vm.back());
  await acPage.waitForSelector('.rooms');assert.match(await acPage.locator('.heading').textContent(),/Сплиты/);assert.equal(await acPage.locator('.rooms .dots').count(),0);
  const stopped=await browser.newPage({viewport:{width:320,height:680}});
  stopped.on('pageerror',err=>errors.push(err.message));
  await stopped.evaluate(()=>{
    window.events=[];
    window.AirBallu={roomGroup:()=>0,roomIndex:()=>-1,stopped:()=>true,
      navigate:k=>events.push(k),request:body=>{
        const q=JSON.parse(body);
        events.push(q.op);
        const row=['a','Очень длинное название комнаты',-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,0,-1000];
        setTimeout(()=>onAirReply(JSON.stringify({v:1,id:q.id,w:0,r:[row],o:[]})),20);
      }};
  });
  await stopped.setContent(src);await stopped.waitForSelector('.room');
  assert.equal(await stopped.locator('.gate').count(),0);
  await stopped.locator('#home .refresh').click();
  assert.deepEqual(await stopped.evaluate(()=>events),['get','connect']);
  await stopped.evaluate(()=>airConnected(true));
  await stopped.waitForFunction(()=>events.length>2);
  assert.equal(await stopped.locator('#home .gate').isVisible(),false);
  assert.equal(await stopped.locator('#home .room').count(),1);
  assert.deepEqual(await stopped.evaluate(()=>events.slice(0,3)),['get','connect','get']);
  assert.ok(await stopped.evaluate(()=>document.documentElement.scrollWidth<=320));
  await stopped.locator('#catalogOpen').click();
  await stopped.evaluate(()=>airBack());
  assert.equal(await stopped.locator('#home').isVisible(),true);
  assert.equal(await stopped.evaluate(()=>events.at(-1)),'stepBack');
  await stopped.evaluate(()=>airBack());
  assert.equal(await stopped.evaluate(()=>events.at(-1)),'close');
  assert.deepEqual(errors,[]);
  console.log('Live phone dial, room selection, read-only gate, continuous controls, charts and offline rendering passed.');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)});
