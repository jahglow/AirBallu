// Run after node tools/phone.cjs. No connection to a real device.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  for(const en of [false,true]){
   const page=await browser.newPage({viewport:{width:360,height:800},timezoneId:'Europe/Moscow',isMobile:true,hasTouch:true});
   const errors=[];page.setDefaultTimeout(3600);page.on('pageerror',err=>errors.push(err.message));
   await page.clock.setFixedTime(new Date('2026-03-01T22:04:00Z'));
   await page.setContent(fs.readFileSync(path.resolve(__dirname,'../AirBallu-Android'+(en?'-en':'')+'.html'),'utf8'));
   const tap=selector=>page.locator(selector).first().tap();
   async function layout(){
    for(const width of [320,390]){
     await page.setViewportSize({width,height:820});
     assert.equal(await page.evaluate(()=>document.body.scrollWidth<=innerWidth),true);
     assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('#timers button,#timers label')]
      .filter(el=>el.clientWidth>0&&el.scrollWidth>el.clientWidth+1).map(el=>el.textContent)),[]);
    }
   }
   for(const ac of [false,true]){
    await tap(ac?'.room.split':'.room:not(.split)');
    await page.waitForSelector('.axis');
    assert.deepEqual(await page.locator('.axis span').allTextContents(),['01','07','13','19','01']);
    await tap('#openTimers');
    assert.equal(await page.locator('.timerCard').count(),0);
    await tap('#timerAdd');
    await page.selectOption('#timerHour','7');await page.selectOption('#timerMinute','5');
    await tap('[data-mask="31"]');
    await page.fill('#timerName','Morning <b> & "test"');
    await page.selectOption('#timerMode',ac?'5':'1');
    assert.equal(await page.locator('#timerTemp').isVisible(),!ac);
    if(ac){
     assert.equal(await page.locator('#timerSpeed option[value="0"]').count(),0);
     await tap('#timerNight');
    }else{
     await page.selectOption('#timerAir','1');
     await page.selectOption('#timerSpeed','7');
     await tap('#timerUV');await tap('#timerIon');
    }
    await layout();
    if(en)assert.doesNotMatch(await page.locator('body').innerText(),/[А-Яа-яЁё]/);
    if(!en&&process.env.AIRBALLU_SCREENS)await page.screenshot({path:process.env.AIRBALLU_SCREENS+'-form-'+ac+'.png',fullPage:true});
    await tap('#timerSave');await page.waitForSelector('.timerCard');
    assert.equal(await page.locator('.timerCard strong').innerText(),'07:05');
    assert.equal(await page.locator('.timerCard .grow div').innerText(),'Morning <b> & "test"');
    await tap('[data-toggle]');assert.equal(await page.getAttribute('[data-toggle]','aria-checked'),'false');
    await tap('[data-edit]');
    assert.equal(await page.isChecked('#timerEnabled'),false);
    assert.equal(await page.isChecked(ac?'#timerNight':'#timerUV'),true);
    assert.equal(await page.inputValue('#timerSpeed'),ac?'1':'7');
    await tap('#timerEnabled');await page.fill('#timerName','Morning');
    await tap('#timerSave');
    await tap('#timerAdd');await page.selectOption('#timerMode','0');
    await page.selectOption('#timerHour','23');await page.selectOption('#timerMinute','30');
    await tap('#timerSave');await layout();
    assert.equal(await page.locator('.timerCard').count(),2);
    if(!en&&process.env.AIRBALLU_SCREENS)await page.screenshot({path:process.env.AIRBALLU_SCREENS+'-list-'+ac+'.png',fullPage:true});
    await tap('[data-edit]');await tap('#timerDelete');
    await page.evaluate(()=>airBack());assert.equal(await page.isVisible('#timerConfirm'),false);
    await tap('#timerDelete');await tap('#timerRemove');assert.equal(await page.locator('.timerCard').count(),1);
    await page.evaluate(()=>airBack());await page.waitForSelector('#detail');
    await tap('#openTimers');assert.equal(await page.locator('.timerCard').count(),1);
    await page.evaluate(()=>airBack());await page.evaluate(()=>airBack());await page.waitForSelector('#home');
   }
   assert.deepEqual(errors,[]);await page.close();
  }
  console.log('Schedule editing, switches, Back, narrow layouts and midnight rollover passed in both languages.');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
