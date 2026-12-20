const assert=require('node:assert/strict');
const vm=require('node:vm');
const rail=require('../tools/gt/list-rail.cjs');

for(const width of [390,408,454,466]){
  const scale=s=>s.replace(/(\d+)px/g,(_,n)=>Math.round(n*width/466)+'px');
  for(const rooms of [true,false]){
    const files={};
    const {html,css,runtime,fields,events,methods}=rail(files,'',scale,rooms);
    const countKey=rooms?'rooms':'actions';
    const row=parseInt(scale(rooms?'126px':'113px'),10);
    assert.ok(html.includes("!flat && ")&&html.includes("{{flat && "));
    assert.ok(html.includes(rooms?"info==='' && rooms.length>3":"screen===3 && actions.length>3"));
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
