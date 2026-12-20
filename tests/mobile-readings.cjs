const {chromium}=require('playwright');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  for(const lang of ['ru','en']){
   const p=await browser.newPage({viewport:{width:320,height:780},isMobile:true,hasTouch:true});
   const errors=[];
   p.on('pageerror',err=>errors.push(err.message));
   p.setDefaultTimeout(3000);
   const asset='demo'+(lang==='en'?'-en':'')+'.html';
   await p.setContent(fs.readFileSync(path.resolve(__dirname,'../phone/app/src/main/assets',asset),'utf8'));
   const readings=p.locator('.room[data-ac="0"] .co2');
   await readings.first().waitFor();
   const values=p.locator('.room[data-ac="0"] .value');
   const split=p.locator('.split .value');
   for(const grouped of [false,true]){
    if(grouped)await p.locator('#grouping').tap();
    assert.deepEqual(await readings.allTextContents(),['752 ppm','634 ppm','864 ppm']);
    assert.equal(await values.first().innerText(),'16°\n752 ppm');
    assert.equal(await values.last().innerText(),'');
    assert.equal(await split.filter({hasText:'23°'}).innerText(),'23°\n'+(lang==='en'?'Target':'Цель'));
    assert.equal(await split.locator('.co2').count(),0);
   }
   const cached=await p.evaluate(()=>{
    const r=devices[0].slice();
    r[5]=1480;r[15]=-1000;
    card(r,false);
    r[2]=-1;
    const row=document.createElement('div');
    row.innerHTML=card(r,false);
    return row.querySelector('.co2').textContent;
   });
   assert.equal(cached,'1480 ppm');
   for(const [ppm,expected] of [[799,0],[800,1],[1199,1],[1200,2],[0,-1],[-1,-1],[65535,-1],[65534,2]]){
    await p.evaluate(ppm=>{devices[0][5]=ppm;window.airRefresh()},ppm);
    const label=expected<0?'–':ppm+' ppm';
    await readings.first().filter({hasText:label}).waitFor();
    assert.equal(await readings.first().getAttribute('aria-label'),'CO₂ '+label);
    const colors=['rgb(71, 223, 161)','rgb(255, 181, 83)','rgb(255, 98, 111)'];
    assert.equal(await readings.first().evaluate(el=>getComputedStyle(el).color),colors[expected]||'rgb(161, 175, 194)');
   }
   for(const width of [320,360,375,393,412,450,600]){
    await p.setViewportSize({width,height:780});
    assert(await readings.first().evaluate(el=>{
     const box=node=>node.getBoundingClientRect();
     const room=el.closest('.room'),line=box(el),value=box(el.parentElement);
     return line.left>box(room.querySelector('.product')).right&&line.right<box(room).right
      &&line.top>value.top&&line.bottom<box(room.querySelector('.name')).top&&el.scrollWidth<=el.clientWidth;
    }),lang+' '+width);
   }
   await readings.first().tap();
   await p.waitForSelector('#detail:visible');
   assert.equal(await p.locator('.tl .reading').innerText(),'65534');
   await p.evaluate(()=>{
    devices[0][5]=1725;
    window.taps=[];
    vm.chart=index=>taps.push(index);
    const send=link.send;
    link.send=body=>{if(JSON.parse(body).op==='set')taps.push('set');send(body)};
    window.airRefresh();
   });
   await p.waitForFunction(()=>document.querySelector('.tl .reading').textContent==='1725');
   for(const width of [320,412]){
    await p.setViewportSize({width,height:725});
    const box=await p.locator('.tl .reading').boundingBox();
    await p.touchscreen.tap(box.x+box.width*.08,box.y+box.height*.31);
   }
   assert.deepEqual(await p.evaluate(()=>taps),[6,6]);
   assert.deepEqual(errors,[]);
   await p.close();
  }
  console.log('Breezer temperatures and CO2 passed in RU/EN, both groupings and 7 widths');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
