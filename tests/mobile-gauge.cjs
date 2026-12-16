// Geometry and command coverage for the Android dashboard, including narrow phones.
const {chromium}=require('playwright');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  const p=await browser.newPage({viewport:{width:412,height:886},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(2800);
  const errors=[];p.on('pageerror',err=>errors.push(err.message));
  await p.setContent(fs.readFileSync(path.resolve(__dirname,'../phone/app/src/main/assets/demo.html'),'utf8'));
  await p.waitForSelector('.room');
  async function check(ac){
   const issues=await p.evaluate(ac=>{
    const issues=[],visible=sel=>[...document.querySelectorAll(sel)].filter(n=>n.getClientRects().length);
    const rect=n=>n.getBoundingClientRect(),dial=rect(document.querySelector('#bezel'));
    const cx=dial.x+dial.width/2,cy=dial.y+dial.width/2;
    const mode=rect(document.querySelector('.cycle'));
    for(const q of visible('.quad')){
     const n=q.querySelector('b'),m=q.querySelector('.metric');
     if(!n.hidden&&rect(n).bottom>rect(m).top)issues.push('Order '+q.className);
    }
    for(const n of visible('.quad b,.quad .metric,.quad .target,.powerKey')){
     const r=rect(n);
     const x=Math.max(Math.abs(r.left-cx),Math.abs(r.right-cx));
     const y=Math.max(Math.abs(r.top-cy),Math.abs(r.bottom-cy));
     const edge=.45*dial.width-Math.hypot(x,y);
     const dist=Math.hypot(Math.max(0,cx-r.right,r.left-cx),Math.max(0,cy-r.bottom,r.top-cy))-mode.width/2;
     if(edge<5||dist<2)issues.push([n.className,n.textContent,edge,dist]);
    }
    const items=visible('#quick button,#functions button');
    const names=items.map(e=>e.querySelector('.actionName').textContent);
    if((new Set(names)).size!==names.length)issues.push('Repeated actions');
    if(names.some(v=>['Скорость','Приток','Цель','Авто','Рециркуляция','Холод','Тепло','Вентиляция'].includes(v)))issues.push('Duplicate dial command');
    if(visible('.powerKey').length!==(ac?1:0)||names.filter(v=>v==='Питание').length!==(ac?0:1))issues.push('Power');
    if(visible('.cycle img').some(n=>items.some(v=>v.querySelector('img')?.src===n.src)))issues.push('Repeated cycle glyph');
    const graph=rect(document.querySelector('#graph'));
    if(items.some(n=>rect(n).bottom>=graph.top))issues.push('Actions overlap chart');
    if(visible('#more h3').length)issues.push('Redundant heading');
    if(items.some(n=>n.clientWidth<48||n.scrollWidth>n.clientWidth))issues.push('Narrow tap target or overflow');
    for(const n of visible('.disc b')){
     const badge=rect(n),disc=rect(n.parentElement);
     if(badge.left>disc.right||badge.top>disc.bottom||badge.right<disc.left||badge.bottom<disc.top)issues.push('Value outside button');
    }
    if(!ac){
     const clock=document.querySelector('#turboClock');
     if(current[2]===4){
      const time=rect(clock),knob=rect(document.querySelector('#fanKnob'));
      const other=dial.right-dial.width*(135+6)/340;
      if(clock.hidden||time.left<knob.right+2||time.right>other-2||clock.clientWidth<clock.scrollWidth||
         time.top<dial.top||time.bottom>rect(document.querySelector('.tl b')).top)issues.push('Turbo timer collision');
     }else if(!clock.hidden)issues.push('Orphan timer');
     if(visible('.disc b').length!==2)issues.push('Missing setting value');
    }
    if(ac){
     const key=visible('.powerKey')[0],r=rect(key),glyph=rect(key.querySelector('img')),text=rect(key.querySelector('span'));
     if(r.width<1.6*r.height||glyph.right>text.left||r.height<44)issues.push('Power geometry');
     if(document.elementFromPoint(r.left+10,r.y+r.height/2).closest('.powerKey')!==key)issues.push('Grip intercepts power');
    }
    return issues;
   },ac);
   assert.deepEqual(issues,[],JSON.stringify([p.viewportSize(),ac,issues]));
  }
  for(const ac of [false,true]){
   await p.locator(ac?'.room.split':'.room:not(.split)').first().tap();
   await p.waitForSelector('.action');
   await p.waitForTimeout(140);
   for(const width of [320,360,375,393,412,450,600]){
    await p.setViewportSize({width,height:886});
    await check(ac);
   }
   await p.setViewportSize({width:320,height:780});
   if(ac){
    await p.locator('.powerKey').tap();
    await p.waitForFunction(()=>document.querySelector('.powerText').textContent==='OFF');
    await check(ac);
    await p.locator('.powerKey').tap();
    await p.waitForFunction(()=>document.querySelector('.powerText').textContent==='ON');
   }else{
    await p.locator('#quick button').filter({hasText:'Турбо'}).tap();
    await p.waitForSelector('#turboClock:visible');
    for(const width of [320,360,375,393,412,450,600]){
     await p.setViewportSize({width,height:886});
     await check(ac);
    }
    await p.setViewportSize({width:320,height:780});
    await p.evaluate(()=>{devices[0][5]=12345;devices[0][6]=1000;devices[0][15]=-225;window.airRefresh()});
    await p.waitForFunction(()=>document.querySelector('.temperature').textContent==='-22,5');
    await check(ac);
   }
   await p.locator('#detail .back').tap();
   await p.waitForSelector('.room');
  }
  assert.deepEqual(errors,[]);
  console.log('Both gauges passed at 7 widths, long readings, labels, power ON/OFF, no duplicate buttons');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
