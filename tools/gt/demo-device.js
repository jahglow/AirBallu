function connectDemo(view){
    var r=current;
    if(!view.ac)view.revision=1;
    var db=JSON.parse(session.demo),i=+selected.charAt(1)-1;
    unit={last:[db.last[i]],end:[db.end[i]]};
    extras=view.ac?db.g[i]:db.f[i];
    if(session.changed){
        var change=JSON.parse(session.changed);
        if(change[0][0]===selected){
            r=change[0];extras=change[1];unit.last[0]=change[2];unit.end[0]=change[3];
        }
    }
    current=r;rows=[r];online=writable=true;
    view.ask({op:'get'});
}
function requestDemo(view,q){
    if(writing)return;
    if(view.screen===1&&q.op==='set'&&q.k==='p'&&q.x===1){
        writing=true;
        view.flowAlpha=0.35;
        limit=setTimeout(function(){
            writing=false;
            if(active)applyDemo(view,q);
        },600);
        return;
    }
    applyDemo(view,q);
}
function applyDemo(view,q){
    var end=unit.end[0];
    if(!view.ac&&end&&end<=Date.now()){
        current[2]=unit.last[0];
        unit.end[0]=0;
    }
    if(q.op==='set'){
        if(view.ac)split(current,extras,q.k,q.x);
        else breezer(unit,0,current,extras,q.k,q.x);
    }
    if(q.op==='set'||end!==unit.end[0])session.changed=JSON.stringify([current,extras,unit.last[0],unit.end[0]]);
    if(!view.ac){
        deadlines['#'+selected]=unit.end[0];
        clearTimeout(poll);
        if(unit.end[0])poll=setTimeout(function(){if(active)view.refresh();},Math.max(1,unit.end[0]-Date.now()));
    }
    view.updateView();
    log(view.screen===1?'dial':view.screen===2?'history':'settings','reply');
}
function demoSeries(i){
    var r=current;
    return series(i===0?r[5]:i===1?r[15]:r[6]*(i-1),i===0?32:i===1?5:i-1).h;
}
