const assert=require('node:assert/strict');
const vm=require('node:vm');
const createList=require('../tools/watch-ui/list.cjs');

for(const width of [390,408,454,466]){
  const scale=s=>s.replace(/(\d+)px/g,(_,n)=>Math.round(n*width/466)+'px');
  const {devices,settings}=require('../tools/gt/lists.cjs')(width,false);
  assert.equal(settings.events,'grab:swipe="menuSwipe"');
  assert.doesNotMatch(settings.fields+settings.runtime,/rail/i);
  assert.equal(settings.html,undefined);
  assert.equal(settings.css,undefined);
  {
    const {html,css,runtime,fields,events,methods}=devices;
    const countKey='rooms';
    const row=parseInt(scale('126px'),10);
    assert.ok(html.includes("!flat && ")&&html.includes("{{flat && "));
    assert.ok(html.includes("info==='' && rooms.length>3"));
    assert.match(css,/total-angle:38deg/);
    assert.match(css,new RegExp('radius:'+scale('227px')));
    assert.match(events,/on:touchmove="railMove"/);
    assert.match(events,/on:touchend="railEnd"/);
    assert.doesNotMatch(methods.slice(methods.indexOf('railMove:'),methods.indexOf('railEnd:')),/setTimeout|setInterval|showHints|this\.(?:actions|rooms|flat|railSize)/);
    assert.ok(css.includes('width:'+scale('28px')+'; height:'+scale('160px')));
    let tick,serial=0;
    const view=vm.runInNewContext(runtime+`({navShape:'r',${fields}${methods}
      stop:function(index){centerRail(this,this.${countKey}.length,index);},
      close:finishRail
    })`,{setTimeout(fn,ms){assert.equal(ms,2000);tick=fn;return ++serial;},clearTimeout(){tick=null;}});
    view[countKey]=[1,2,3,4];
    view.railBegin({globalX:200,globalY:200});
    tick();
    assert.equal(view.hints,false);
    view.railBegin({globalX:200,globalY:200});
    assert.equal(view.hints,true);
    for(const count of [4,5,7,9,13,16,24]){
      const list=view[countKey]=Array.from({length:count},(_,i)=>Object.freeze({id:i}));
      Object.freeze(list);
      const size=Math.round(38*3/count);
      const last=count-3;
      const offset=i=>Math.round((38-size)*Math.min(i,last)/last);
      for(let index=0;index<count;index++){
        view.stop(index);
        assert.equal(view.railSize,size);
        assert.equal(view.rail,offset(index));
      }
      for(const bad of [undefined,null,NaN,'2',-1,0.5,count,Infinity]){
        view.stop(bad);
        assert.equal(view.rail,38-size);
      }
      view.stop(0);
      view.railBegin({globalX:220,globalY:310});
      view.railMove({globalX:60,globalY:300});
      view.railMove({globalX:222,globalY:310-row});
      assert.equal(view.rail,0);
      view.railBegin({globalX:220,globalY:310});
      view.railMove({globalX:220,globalY:NaN});
      assert.equal(view.rail,0);
      view.railMove({globalX:222,globalY:310-row});
      view.railMove({globalX:220,globalY:310});
      assert.equal(view.rail,0);
      view.railMove({globalX:222,globalY:310-row});
      assert.equal(view.rail,offset(1));
      view.railMove({globalX:224,globalY:310-(last+1)*row});
      assert.equal(view.rail,38-size);
      view.railEnd();
      view.railMove({globalX:224,globalY:330});
      assert.equal(view.rail,38-size);
      view.railBegin({globalX:220,globalY:90});
      view.railMove({globalX:220,globalY:90+(last+1)*row});
      assert.equal(view.rail,0);
      view.stop(1);
      view.railMove({globalX:220,globalY:360});
      assert.equal(view.rail,offset(1));
      view.railBegin({globalX:220,globalY:90});
      view.close();
      view.railMove({globalX:220,globalY:360});
      assert.equal(view.rail,offset(1));
      assert.equal(view[countKey],list);
    }
    view[countKey]=[1,2,3];
    view.stop(0);
    assert.equal(view.rail,0);
    view.flat=true;
    view[countKey]=[1,2,3,4];
    view.stop(1);
    view.railBegin({globalX:200,globalY:300});
    view.railMove({globalX:200,globalY:100});
    assert.equal(view.rail,38-Math.round(38*3/4));
    view.stop(0);
    view.railBegin({globalX:200,globalY:300});
    view.railMove({globalX:200,globalY:300-row/4});
    assert.equal(view.rail,2.25);
    view.railEnd();
    view.railMove({globalX:200,globalY:300});
    assert.equal(view.rail,2.25);
  }
}
console.log('GT list arcs, proportions, drag, scrollend, invalid indexes, shutdown and FIT passed');

{
  const config={display:{width:360,height:440},rowHeight:80,visibleRows:4,contentWidth:320,indicator:{count:'exercises.length',when:'shown'},back:'goBack',idleMs:1400};
  const list=createList(config);
  assert.throws(()=>createList({...config,rowHeight:120}),/geometry/);
  assert.match(list.events,/grab:swipe="goBack"/);
  assert.match(list.html,/exercises.length>4/);
  const page=vm.runInNewContext(list.runtime+`({flat:true,exercises:[1,2,3,4,5,6,7,8],${list.fields}${list.methods}
    stop:function(i){centerRail(this,this.exercises.length,i);}
  })`,{setTimeout(fn,ms){assert.equal(ms,1400);return 1},clearTimeout(){}});
  page.stop(0);
  assert.equal(page.railSize,19);
  page.railBegin({globalX:140,globalY:300});
  page.railMove({globalX:152,globalY:140});
  assert.equal(page.rail,9.5);
  page.railEnd();
  page.stop(4);
  assert.equal(page.rail,19);
}
