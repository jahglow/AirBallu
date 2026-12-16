// English README screenshots, generated only from the offline demos.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),out=path.join(root,'media');
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  for(const name of ['Android','GT','Fit4']){
   const mobile=name==='Android';
   const page=await browser.newPage({viewport:mobile?{width:412,height:886}:{width:720,height:740},deviceScaleFactor:mobile?1.5:1});
   page.setDefaultTimeout(4500);
   await page.route('http*/**',route=>route.abort());
   const demo='AirBallu'+(name==='GT'?'':'-'+name)+'-en.html';
   await page.setContent(fs.readFileSync(path.join(root,demo),'utf8'));
   const capture=async (label,extra={})=>{
    await page.waitForTimeout(360);
    const shot={path:path.join(out,label+'.png'),...extra};
    if(!mobile){
     const b=await page.locator('#bezel').boundingBox();
     shot.clip={x:b.x-13,y:b.y-13,width:b.width+26,height:b.height+26};
    }
    await page.screenshot(shot);
   };
   await page.waitForSelector('.room');
   if(mobile)await capture('home');
   else if(name==='GT')await capture('watch-list');
   await page.locator('.room').first().click();
   await page.waitForSelector('.speed');
   if(mobile){
    await capture('breezer');
    await page.locator('#tabs button').last().click();
    await page.waitForFunction(()=>document.querySelectorAll('polyline').length===3);
    await page.locator('#graph').screenshot({path:path.join(out,'particles.png')});
    await page.locator('#detail .back').click();
    await page.locator('.split').first().click();await page.waitForSelector('.powerKey');
    await capture('ac');
   }else{
    await capture(name==='GT'?'watch-dial':'fit-dial');
    if(name==='GT'){
     await page.evaluate(()=>vm.chart(6));
     await capture('watch-history');
    }
   }
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)});
