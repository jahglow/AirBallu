const {chromium}=require('playwright');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');

(async()=>{
 const src=fs.readFileSync(path.resolve(__dirname,'../phone/app/src/main/assets/dial.html'),'utf8');
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  for(const disconnected of [false,true]){
   const p=await browser.newPage({viewport:{width:360,height:640},isMobile:true,hasTouch:true});
   p.setDefaultTimeout(3000);
   const errors=[];
   p.on('pageerror',err=>errors.push(err.message));
   await p.evaluate(disconnected=>{
    const rooms=Array.from({length:4},(_,i)=>['r'+i,'Room '+i,1,4,19,691,4,0,1,1,0,0,2,2,1,165]);
    window.calls=[];
    window.AirBallu={
     roomIndex:()=>-1,stopped:()=>disconnected,navigate:k=>calls.push(k),
     reorder:(src,dst)=>calls.push([src,dst]),
     request:body=>{
      const q=JSON.parse(body);
      if(q.j===2||q.op==='set')calls.push([q.op,q.j,q.u||'']);
      const r=q.u?rooms.filter(row=>row[0]===q.u):rooms;
      const o=q.l?[['a','Office',2,1,24,2,122],['b','Kitchen',2,1,23,2,166]]:undefined;
      setTimeout(()=>onAirReply(JSON.stringify({v:1,id:q.id,w:0,u:q.u,r,o})),20);
     }
    };
   },disconnected);
   await p.setContent(src);
   const cards=p.locator('#sections .room');
   await cards.first().waitFor();
   assert.equal(await p.locator('#home .refresh').count(),0);
   assert.equal(await p.locator('#detail .refresh').count(),1);
   await p.evaluate(()=>{
    const refresh=vm.refresh;
    vm.refresh=function(){calls.push('vm.refresh');return refresh.call(this)};
   });
   const driver=await p.context().newCDPSession(p);
   const touch=(type,...touchPoints)=>driver.send('Input.dispatchTouchEvent',{type,touchPoints});
   const center=async locator=>{
    const b=await locator.boundingBox();
    return {x:b.x+b.width/2,y:b.y+b.height/2};
   };
   const events=()=>p.evaluate(()=>calls);
   const first=await center(cards.first());
   async function stroke({start=first,dx=0,dy=140,hold=false,cancel=false,ready=false}={}){
    await touch('touchStart',start);
    if(hold)await p.waitForSelector('.room.moving');
    for(let i=1;i<=8;i++)await touch('touchMove',{x:start.x+dx*i/8,y:start.y+dy*i/8});
    assert.deepEqual(await events(),[],'No refresh before release');
    assert.equal(await p.locator('#pullRefresh.ready').count(),Number(ready));
    await touch(cancel?'touchCancel':'touchEnd');
   }
   if(disconnected){
    await stroke({ready:true});
    assert.deepEqual(await events(),['connect']);
   }else{
    for(const gesture of [{dy:35},{dx:130,dy:94},{cancel:true,ready:true}]){
     await stroke(gesture);
     assert.deepEqual(await events(),[],JSON.stringify(gesture));
     assert(await p.locator('#home').isVisible());
    }
    await p.evaluate(()=>scrollTo(0,80));
    assert(await p.evaluate(()=>scrollY>0));
    await stroke({start:await center(cards.first())});
    await p.waitForFunction(()=>scrollY===0);
    assert.deepEqual(await events(),[],'Returning to the top is ordinary scrolling');
    const third=await center(cards.nth(2));
    await stroke({hold:true,dy:third.y-first.y});
    assert.deepEqual(await events(),[['r0','r2']]);
    await p.evaluate(()=>calls.length=0);
    await stroke({ready:true});
    await p.waitForSelector('#pullRefresh.busy');
    await p.waitForSelector('#pullRefresh.busy',{state:'detached'});
    assert.deepEqual(await events(),['refresh','vm.refresh',['get',2,'']]);
    await p.evaluate(()=>calls.length=0);
    await cards.first().tap();
    await p.waitForSelector('#detail:visible');
    await stroke({start:await center(p.locator('#detail .roomTitle'))});
    assert.deepEqual(await events(),[],'Taps and detail swipes must not refresh');
    await p.locator('#detail .refresh').tap();
    assert.deepEqual(await events(),['refresh','vm.refresh',['get',2,'r0']]);
   }
   assert.deepEqual(errors,[]);
   await p.close();
  }
  console.log('Home pull-to-refresh, cancellation, scroll, reorder, reconnect and detail actions passed.');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)});
