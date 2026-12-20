var snapshotKey='airballu1',snapshotBusy=false;
function validSnapshot(data){
    var seen={},i,j,k,r,g;
    if(!Array.isArray(data)||data.length!==2)return false;
    for(i=0;i<2;i++){
        g=data[i];
        if(!Array.isArray(g)||g.length>4)return false;
        for(j=0;j<g.length;j++){
            r=g[j];
            if(!Array.isArray(r)||(i?r.length!==7&&r.length!==8:r.length!==16))return false;
            if(typeof r[0]!=='string'||r[0].length!==8||seen[r[0]]||typeof r[1]!=='string'||!r[1].length||r[1].length>64)return false;
            for(k=0;k<8;k++)if('0123456789abcdef'.indexOf(r[0].charAt(k))<0)return false;
            seen[r[0]]=true;
            for(k=2;k<r.length;k++)if(r[k]!==(r[k]|0))return false;
        }
    }
    return true;
}
function checkedSnapshot(value){
    try{
        if(typeof value==='string'&&value.length<=2048&&validSnapshot(JSON.parse(value)))return value;
    }catch(ignore){}
    return '';
}
function snapshotIO(key,value,next){
    var called=false;
    function finish(data){
        if(called)return;
        called=true;
        clearTimeout(timer);
        next(data);
    }
    function fail(){finish(null);}
    var timer=setTimeout(fail,600);
    try{
        var store=require('@system.storage');
        var opts={key:snapshotKey+key,success:finish,fail:fail};
        if(value===null){opts.default='';store.get(opts);}
        else{opts.value=value;opts.success=function(){finish(true);};store.set(opts);}
    }catch(ignore){fail();}
}
function readSnapshot(done){
    var state=session;
    setTimeout(function(){
        if(state.trial)return done('');
        if(state.snapshot)return done(checkedSnapshot(state.snapshot));
        snapshotIO('',null,function(head){
            var n=typeof head==='string'&&+head.slice(1),value='',index=0;
            function finish(){
                if(state.trial)return done('');
                var result=checkedSnapshot(state.snapshot||value);
                if(result)state.snapshot=result;
                done(result);
            }
            function part(chunk){
                if(!chunk||typeof chunk!=='string'){value='';return finish();}
                value+=chunk;
                if(++index===n)return finish();
                snapshotIO(head.charAt(0)+index,null,part);
            }
            if(!(n>0&&n<=32&&n===(n|0))||'ab'.indexOf(head.charAt(0))<0)return finish();
            snapshotIO(head.charAt(0)+0,null,part);
        });
    },1);
}
function writeSnapshot(state){
    var value=state.snapshot,index=0,start=0;
    snapshotBusy=true;
    function stop(committed){
        snapshotBusy=false;
        if(committed&&state.snapshot===value)state.snapshotDirty=false;
        if(!state.trial&&state.snapshotDirty&&state.snapshot!==value)writeSnapshot(state);
    }
    snapshotIO('',null,function(head){
        if(typeof head!=='string')return stop();
        var slot=head.charAt(0)==='a'?'b':'a';
        function part(result){
            if(result===null||state.trial||state.snapshot!==value)return stop();
            if(start===value.length)return snapshotIO('',slot+index,stop);
            var end=start,bytes=0,c;
            while(end<value.length&&bytes<=120){
                c=value.charCodeAt(end++);
                bytes+=c<128?1:c<2048?2:3;
                if(c>=55296&&c<56320&&end<value.length){end++;bytes+=3;}
            }
            var chunk=value.slice(start,end);
            start=end;
            snapshotIO(slot+index++,chunk,part);
        }
        part(true);
    });
}
function saveSnapshot(b,s){
    if(session.trial||!validSnapshot([b,s]))return false;
    var value=JSON.stringify([b,s]);
    if(value!==session.snapshot||session.snapshotDirty){
        if(value!==session.snapshot)session.snapshot=value;
        session.snapshotDirty=true;
        if(!snapshotBusy)writeSnapshot(session);
    }
    return true;
}

function currentSnapshot(){
    return session.trial?session.trialSnapshot:session.snapshot;
}
function retrySnapshot(){
    if(!session.trial&&session.snapshotDirty&&!snapshotBusy)writeSnapshot(session);
}
function storeList(b,s){
    if(!session.trial)return saveSnapshot(b,s);
    if(!validSnapshot([b,s]))return false;
    session.trialSnapshot=JSON.stringify([b,s]);
    return true;
}
