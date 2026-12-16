const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  const p=await browser.newPage({viewport:{width:412,height:886},isMobile:true,hasTouch:true,deviceScaleFactor:+process.env.SCALE||2});
  const errors=[];p.setDefaultTimeout(3000);
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  p.on('request',req=>{if(req.url().startsWith('http'))errors.push('Unexpected request')});
  await p.setContent(require('node:fs').readFileSync(path.resolve(__dirname,'../AirBallu-Android.html'),'utf8'));
  await p.waitForSelector('.room');
  const save=async name=>{await p.waitForTimeout(140);await p.screenshot({path:'../AirBallu-'+name+'.png'})};
  assert.equal(await p.locator('.room').count(),8);
  await save('Home');
  await p.locator('#grouping').tap();await save('Grouped');
  assert.equal(await p.locator('.heading').count(),4);
  assert.deepEqual(await p.locator('.name').allTextContents(),Array(4).fill(['Бризер','Сплит']).flat());
  await p.locator('#grouping').tap();
  const driver=await p.context().newCDPSession(p);
  const stroke=async(a,b,hold)=>{
    const press=async(type,x,y)=>driver.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
    await press('touchStart',a.x,a.y);
    await p.waitForTimeout(hold);
    for(let i=1;i<=8;i++)await press('touchMove',a.x+(b.x-a.x)*i/8,a.y+(b.y-a.y)*i/8);
    await press('touchEnd');
    await p.waitForTimeout(550);
  };
  const middle=async e=>{const b=await e.boundingBox();return {x:b.x+b.width/2,y:b.y+b.height/2}};
  const first=await middle(p.locator('.room').first()),second=await middle(p.locator('.room').nth(1));
  for(const name of ['Большая детская','Малая детская']){
    await stroke(first,second,485);
    assert.equal(await p.locator('.room .name').first().textContent(),name);
  }
  await p.locator('.room').first().tap();await p.waitForSelector('.curve');await save('Room');
  const dial=await p.locator('#bezel').boundingBox();
  const a={x:dial.x+18,y:dial.y+dial.height*.65},b={x:a.x,y:a.y-dial.height*.22};
  await stroke(a,b,40);
  assert.equal(await p.locator('.speed').textContent(),'4');
  a.x=b.x=dial.x+dial.width-21;
  await stroke(a,b,50);
  assert.equal(await p.locator('.target').textContent(),'Цель 22°');
  const arc=async(from,to)=>{
    const pts=await p.evaluate(([a,b])=>{
      const path=document.querySelector('#fanPath');
      return Array.from({length:17},(_,i)=>{
        const pt=path.getPointAtLength(path.getTotalLength()*(a+(b-a)*i/16)).matrixTransform(path.getScreenCTM());
        return {x:pt.x,y:pt.y};
      });
    },[from,to]);
    const y=await p.evaluate(()=>scrollY);
    for(const [i,pt] of pts.entries())await driver.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[pt]});
    await driver.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await p.waitForTimeout(350);await p.waitForFunction(()=>!writing&&!drag&&!draft);
    assert.equal(await p.evaluate(()=>scrollY),y);
  };
  assert.deepEqual(await p.evaluate(()=>[current[2],current[7]]),[1,0]);
  await p.evaluate(()=>{devices[0][2]=2;devices[0][7]=1;window.airRefresh()});
  await p.waitForFunction(()=>current[2]===2&&current[7]===1);
  assert.equal(await p.locator('#ticks g').first().locator('path').count(),9);
  await arc(3/8,3.4/8);
  assert.deepEqual(await p.evaluate(()=>[current[2],current[3]]),[2,4]);
  await arc(3/8,4/8);
  assert.deepEqual(await p.evaluate(()=>[current[2],current[3],current[7]]),[1,5,1]);
  const turbo=p.locator('#quick button').filter({hasText:'Турбо'});
  const clock=p.locator('#turboClock');
  await arc(4/8,1);
  await p.waitForSelector('#turboClock:visible');
  assert.equal(await p.locator('.speed').textContent(),'9');
  assert.equal(await p.locator('.target').textContent(),'Цель 5°');
  assert.equal(await p.locator('.temperature').textContent(),'16,4');
  assert.equal(await turbo.evaluate(n=>n.classList.contains('on')),true);
  await p.waitForFunction(()=>document.querySelector('#turboClock').textContent==='14:59');
  await save('Turbo');
  await arc(1,7/8);
  assert.equal(await p.locator('.speed').textContent(),'8');
  assert.equal(await p.locator('.target').textContent(),'Цель 22°');
  assert.equal(await clock.isVisible(),false);
  await turbo.tap();
  await p.waitForSelector('#turboClock:visible');
  assert.equal(await p.locator('.speed').textContent(),'9');
  assert.ok(Math.abs(Number(await p.locator('#fanKnob').getAttribute('cy'))-15)<.01);
  await turbo.tap();
  await clock.waitFor({state:'hidden'});
  assert.equal(await p.locator('.target').textContent(),'Цель 22°');
  for(const name of ['Ночная скорость','Объём притока']){
    const btn=p.locator('#functions button').filter({hasText:name});
    assert.equal(await btn.locator('.disc b').textContent(),'2');
    await btn.tap();
    await btn.locator('.disc b').filter({hasText:'3'}).waitFor();
  }
  await p.evaluate(()=>{devices[0][6]=22;window.airRefresh()});
  await p.waitForFunction(()=>current[6]===22);
  await p.locator('#tabs button').last().tap();await p.waitForFunction(()=>document.querySelectorAll('polyline').length===3);
  // Capture the same dial and latest point together, as one scrolling screenshot.
  await p.evaluate(()=>window.scrollTo(0,0));
  await p.waitForFunction(()=>document.querySelector('.legend b').textContent===document.querySelector('.tr .reading').textContent);
  const bottom=await p.locator('#graph').evaluate(n=>n.getBoundingClientRect().bottom);
  await p.screenshot({path:'../AirBallu-LiveChart.png',fullPage:true,clip:{x:0,y:0,width:412,height:Math.ceil(bottom)+18}});
  await p.locator('#detail .back').tap();
  await p.locator('.split').first().tap();await p.waitForSelector('.powerKey');await save('Split');
  await p.evaluate(()=>{conditioners[0][2]=5;conditioners[0][3]=1;window.airRefresh()});
  await p.waitForFunction(()=>current[2]===5&&current[3]===1);
  await arc(0,.5);assert.equal(await p.locator('.speed').textContent(),'2');
  await arc(.5,1);assert.equal(await p.locator('.speed').textContent(),'3');
  await p.locator('#detail .back').tap();await p.waitForSelector('#home:visible');await p.locator('#catalogOpen').tap();
  assert.equal(await p.locator('#matches details').count(),121);
  await p.fill('#query','59');assert.equal(await p.locator('#matches details').count(),1);
  await p.locator('#matches summary').tap();
  await p.locator('.try input').first().fill('6');
  assert.equal(await p.locator('.try .settingValue').first().textContent(),'6');
  await save('Catalog');
  await p.fill('#query','');
  assert.equal(await p.locator('.try').count(),10);
  assert.deepEqual(errors,[]);
  console.log('Home, controls, chart, AC, catalog passed');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
