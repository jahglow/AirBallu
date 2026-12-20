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
  await p.evaluate(()=>{
   const send=link.send;
   window.commands=[];
   link.send=body=>{
    const q=JSON.parse(body);
    if(q.op==='set')commands.push([q.k,q.x]);
    send(body);
   };
  });
  const scalePoint=(side,index,tick)=>p.evaluate(([side,index,tick])=>{
    commands.length=0;
    const marks=document.querySelectorAll('#ticks g')[side==='fan'?0:1].children;
    const path=tick?marks[index]:document.querySelector('#'+side+'Path');
    const at=tick ? .5 : index/(marks.length-1);
    const pt=path.getPointAtLength(path.getTotalLength()*at).matrixTransform(path.getScreenCTM());
    return [pt.x,pt.y,scrollY];
  },[side,index,tick]);
  async function tapScale(side,index,command,tick=false){
   const [x,y,scroll]=await scalePoint(side,index,tick);
   await p.touchscreen.tap(x,y);
   await p.waitForFunction(()=>!writing&&!drag&&!draft);
   assert.deepEqual(await p.evaluate(()=>commands),command?[command]:[],side+' '+index);
   assert.equal(await p.evaluate(()=>scrollY),scroll);
  }
  async function interruptedScale(){
   const client=await p.context().newCDPSession(p);
   const [x,y]=await scalePoint('temp',16,true);
   const touch=(type,...touchPoints)=>client.send('Input.dispatchTouchEvent',{type,touchPoints});
   for(const cancel of [true,false]){
    await touch('touchStart',{x,y});
    await touch('touchMove',{x,y:y+64});
    if(!cancel)await touch('touchMove',{x,y});
    await touch(cancel?'touchCancel':'touchEnd');
    await p.waitForFunction(()=>!writing&&!drag&&!draft);
    assert.deepEqual(await p.evaluate(()=>commands),[]);
   }
   await client.detach();
  }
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
    await tapScale('fan',0,['s',0],true);
    await tapScale('temp',16,['t',32]);
    await tapScale('temp',5,['t',21],true);
    await tapScale('fan',2.6,['s',3]);
    await p.locator('.powerKey').tap();
    await p.waitForFunction(()=>document.querySelector('.powerText').textContent==='OFF');
    await tapScale('temp',0,null);
    await check(ac);
    await p.locator('.powerKey').tap();
    await p.waitForFunction(()=>document.querySelector('.powerText').textContent==='ON');
    await p.evaluate(()=>{conditioners[0][2]=5;window.airRefresh()});
    await p.waitForFunction(()=>document.querySelectorAll('#ticks g:first-child path').length===3);
    await tapScale('fan',0,['s',1],true);
    await tapScale('fan',1,['s',2]);
   }else{
    await interruptedScale();
    await p.evaluate(()=>{writable=false});
    await tapScale('temp',0,null);
    await p.evaluate(()=>{writable=true});
    await tapScale('fan',6,['S0',7],true);
    await tapScale('fan',6,null);
    await tapScale('temp',13.3,['t',18]);
    await tapScale('temp',13.7,['t',19]);
    await tapScale('temp',0,['t',5],true);
    await tapScale('temp',20,['t',25]);
    await tapScale('fan',8,['m',4]);
    await tapScale('temp',8,null);
    await tapScale('fan',0,['s',1]);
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
  console.log('Both gauges passed at 7 widths, ticks, arc taps, long readings, labels, power ON/OFF, no duplicate buttons');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
