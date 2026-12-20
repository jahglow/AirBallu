var pairRun=0,pairRevision,starting;
function dropPairRead(){
    if(writing)return;
    clearTimeout(limit);
    clearTimeout(poll);
    ticket='';
}
function disconnectPair(){
    pairRun++;
    online=writable=writing=starting=false;
    dropPairRead();
    link.stop();
}
function pairFailed(view,msg){
    var sent=writing;
    disconnectPair();
    view.updateView();
    view.note(sent?(ru?'Нет подтверждения':'Not confirmed'):msg||(ru?'Нет связи':'Offline'),amber,true);
}
function schedulePair(view,revision,ms){
    clearTimeout(poll);
    var run=pairRun;
    poll=setTimeout(function(){
        if(run!==pairRun||!active||!online)return;
        if(!draft&&!pendingChoice&&view.screen!==4)requestPair(view,{op:'get',c:revision});
    },ms);
}
function requestPair(view,q){
    var set=q.op==='set';
    if(!active||!online||writing||draft||pendingChoice)return;
    if(set){
        if(!writable||q.d!==selected||!q.k||q.x!==(q.x|0)||q.old!==(q.old|0))return;
    }else if(q.op!=='get'||ticket)return;
    if(!selected||selected.length!==8)return;
    dropPairRead();
    q.v=2;q.f=1;
    q.u=selected;
    if(view.ac)q.a=q.b=1;
    else if(!set&&Date.now()>=until){q.h=q.j=1;delete q.c;}
    pairRevision=q.c;
    serial=(serial+1)%1000;
    var id=ticket=q.id=String(Date.now())+serial;
    writing=set;
    starting=set&&q.k==='p'&&q.x===1;
    if(starting)view.flowAlpha=0.35;
    sendingSong=q.k==='l'?q.x:-1;
    if(set)view.note(ru?'Отправка…':'Sending…',green,true);
    var run=pairRun;
    function fail(){
        if(active&&run===pairRun&&ticket===id)pairFailed(view);
    }
    limit=setTimeout(fail,9500);
    link.send(JSON.stringify(q),fail);
}
function connectPair(view){
    if(!active||writing)return;
    if(!selected||selected.length!==8)return;
    var run=++pairRun;
    online=writable=writing=false;
    dropPairRead();
    until=0;
    function fail(msg){
        if(active&&run===pairRun)pairFailed(view,msg);
    }
    limit=setTimeout(fail,5000);
    link.start(function(raw){
        var a;
        if(!active||run!==pairRun||!ticket)return;
        try{a=typeof raw==='string'?JSON.parse(raw):raw;}catch(ignore){return;}
        if(!a||a.v!==2||a.id!==ticket)return;
        if(a.n){
            if(writing||a.n!==pairRevision)return;
            dropPairRead();
            schedulePair(view,a.n,5000);
            return;
        }
        if(a.u!==selected||(view.ac?a.a!==1:!!a.a)||!validRows(a.r,view.ac?7:16)||a.r.length!==1||a.r[0][0]!==selected)return;
        var r=a.r[0];
        if(typeof r[1]!=='string')return;
        for(var i=2;i<r.length;i++)if(typeof r[i]!=='number')return;
        if(!view.ac&&(r[2]!==Math.floor(r[2])||r[2]<-1||r[2]>4))return;
        writing=false;
        dropPairRead();
        if(starting&&a.e){
            writable=false;
            view.updateView();
            view.note(ru?'Нет подтверждения':'Not confirmed',amber);
            schedulePair(view,0,2000);
            return;
        }
        log(view.screen===1?'dial':view.screen===2?'history':'settings','reply');
        writable=a.w===1&&r[2]>=0;
        rows=a.r;
        current=r;
        session.row=JSON.stringify(r);
        extras=Array.isArray(a.f)?a.f:[];
        if(!view.ac){
            view.lastIntake=formatTemp(r[15]);
            trackTurbo(a);
            session.turbo=JSON.stringify(deadlines);
            if(Array.isArray(a.g)&&a.g.length===8&&view.history(a.g)){
                until=Date.now()+300000;
            }else if(Date.now()>=until)until=Date.now()+120000;
        }
        view.updateView();
        if(starting&&r[2]<=0)view.note(ru?'Нет подтверждения':'Not confirmed',amber);
        else if(a.e)view.note(ru?'Команда не выполнена':'Command failed',amber);
        if(!session.trial)schedulePair(view,a.c,2000);
        else if(a.turbo>0)schedulePair(view,0,a.turbo*1000);
    },function(){
        if(!active||run!==pairRun||online)return;
        online=true;
        requestPair(view,{op:'get',j:1});
    },fail,ru,session);
}
