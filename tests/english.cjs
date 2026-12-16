// Check the generated templates, independently of the phone's configured locale.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  for(const name of ['AirBallu-Android','AirBallu','AirBallu-Fit4']){
   const mobile=name.endsWith('Android');
   const p=await browser.newPage({viewport:mobile?{width:390,height:850}:{width:720,height:740}});
   const errors=[];p.setDefaultTimeout(4500);p.on('pageerror',err=>errors.push(err.message));
   await p.setContent(fs.readFileSync(path.resolve(__dirname,'../'+name+'-en.html'),'utf8'));
   await p.waitForSelector('.room');
   assert.equal(await p.locator('.heading').first().textContent(),'Breezers');
   await p.locator('.room').first().click();
   await p.waitForSelector('.speed');
   await p.waitForTimeout(430);
   assert.doesNotMatch(await p.locator('body').innerText(),/[А-Яа-яЁё]/);
   assert.match(await p.locator('.temperature').first().textContent(),/16[.]4/);
   if(mobile){
    await p.locator('.action').filter({hasText:'Melody'}).click();
    await p.getByText('Ocean…',{exact:true}).waitFor();
    assert.match(await p.locator('.action').filter({hasText:'Melody'}).innerText(),/Ocean…/);
   }
   assert.deepEqual(errors,[]);
   await p.close();
  }
  console.log('English Android, round and rectangular watch templates passed');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)});
