var listener,timer,russian;
function stop() {
    clearTimeout(timer);
    listener=null;
}
function start(receive,connected,fail,ru) {
    stop();
    listener=receive;
    russian=ru;
    connected();
}
function initial(trial) {
    var names=russian?['Кабинет','Детская','Спальня','Гостиная']:['Office','Nursery','Bedroom','Living room'];
    var devices={
        b:[['b1',names[0],2,4,19,752,3,0,1,1,0,0,2,2,1,164],
           ['b2',names[1],1,3,22,615,5,0,0,1,1,0,1,2,1,203],
           ['b3',names[2],3,2,20,928,12,1,1,0,0,2,2,3,1,187],
           ['b4',names[3],0,6,21,1285,38,0,1,1,0,0,2,1,1,173]],
        s:[['s1',names[0],2,0,23,2,164,39],['s2',names[1],4,2,22,4,203,2],
           ['s3',names[2],0,1,20,2,187,0],['s4',names[3],5,3,24,5,173,1]],
        f:[[82,59,0],[22,9,1],[57,46,0],[8,75,1]],
        g:[[1,1,1,0,0,0,1,0,0,1,1,0],[0,1,0,0,0,0,0,0,0,1,0,0],
           [0,0,0,0,0,0,0,0,0,1,0,0],[1,0,0,0,0,0,0,0,0,1,1,0]],
        end:[0,0,0,0],last:[2,1,3,1],rev:1
    };
    if(trial){
        for(var i=0;i<4;i++){
            devices.b[i][0]='b000000'+i;
            devices.s[i][0]='a000000'+i;
        }
    }
    return devices;
}
function split(r,f,k,x) {
    var field=k.charAt(0),i;
    if (k==='O') r[2]=x?r[5]:0;
    else if (k==='M'||k==='A') r[2]=x;
    else if (field==='s'||field==='t') {
        if (k.length===2) r[2]=+k.charAt(1);
        r[field==='s'?3:4]=x;
    } else {
        i='hvegcqiundb'.indexOf(k);
        if (i>=0) f[i]=x;
    }
    if (r[2]) r[5]=r[2];
    if (r[2]===5) { r[3]=r[3]||1; f[8]=0; }
    if (r[2]!==2) f[2]=0;
    if (r[2]!==2&&r[2]!==4) f[7]=0;
    r[7]=0;
    if (r[2]) for (i=0;i<8;i++) r[7]|=f[i<4?i:i+1]<<i;
}
function breezer(db,i,r,f,k,x) {
    var n='riublna'.indexOf(k);
    if (k==='p') r[2]=x?db.last[i]:0;
    else if (k==='m') r[2]=x;
    else if (k==='f') { r[2]=x?1:2; r[7]=x===1?1:0; }
    else if (k==='t') r[4]=x;
    else if (k==='s'||k.charAt(0)==='S') { r[2]=1; r[3]=x; }
    else if (n>=0) r[n+7]=x;
    else if ('FPd'.indexOf(k)>=0) f['FPd'.indexOf(k)]=x;
    if (r[2]===3) r[3]=r[12];
    if (r[2]===4) {
        if (!db.end[i]) db.end[i]=Date.now()+900000;
    } else {
        db.end[i]=0;
        if (r[2]) db.last[i]=r[2];
    }
}
function series(value,scale) {
    var wave=[0,-1,-3,-5,-4,-1,2,5,7,6,4,2,0,-1,-2,1,3,6,8,7,5,2,1,0],h=[];
    for (var i=0;i<24;i++) h.push(Math.max(0,value+wave[i]*scale));
    return {now:value,age:0,h:h,out:2};
}
function answer(q) {
    var data=getApp().data,i,ac=q.a===1,db,rev;
    if(data.trial&&!q.l&&data.changed){
        var saved=JSON.parse(data.changed);
        if(saved[0][0]===q.u){
            db={b:[],last:[saved[2]],end:[saved[3]],rev:saved[4]};
            db[ac?'s':'b']=[saved[0]];
            db[ac?'g':'f']=[saved[1]];
        }
    }
    if(!db)db=data.demo?JSON.parse(data.demo):initial(data.trial);
    rev=db.rev;
    if(data.changed&&(!data.trial||q.l||db.b.length===4)){
        var change=JSON.parse(data.changed),id=change[0][0],slot=data.trial?+id.slice(-1):+id.charAt(1)-1;
        if(id.charAt(0)!=='b'){
            db.s[slot]=change[0];db.g[slot]=change[1];
        }else{
            db.b[slot]=change[0];db.f[slot]=change[1];db.last[slot]=change[2];db.end[slot]=change[3];
        }
        db.rev=change[4]||db.rev+1;
        data.changed='';
    }
    var group=ac?db.s:db.b,a={id:q.id,v:1,w:1,a:ac?1:0};
    for (i=0;i<db.end.length;i++) if (db.end[i]&&Date.now()>=db.end[i]) {
        db.b[i][2]=db.last[i]; db.end[i]=0; db.rev++;
    }
    if (!data.demo||db.rev!==rev) {
        if(db.b.length===4)data.demo=JSON.stringify(db);
        else data.changed=JSON.stringify([group[0],ac?db.g[0]:db.f[0],db.last[0],db.end[0],db.rev]);
    }
    if (q.op==='get'&&q.c===db.rev) { a.n=db.rev; return a; }
    if (q.l) {
        a.r=db.b;a.o=db.s;a.c=db.rev;
        for(i=0;i<4;i++)if(db.end[i]&&(!a.until||db.end[i]<a.until))a.until=db.end[i];
        return a;
    }
    for (i=0;i<group.length;i++) if (group[i][0]===(q.u||q.d)) break;
    if (i===group.length) return null;
    var r=group[i],f=ac?db.g[i]:db.f[i];
    if (q.op==='history') {
        a.z=q.z;
        if (q.z===6) { a.a=series(r[5],32); a.b=series(r[15],5); }
        else { a.a=series(r[6],1); a.b=series(r[6]*2,2); a.c=series(r[6]*3,3); }
        return a;
    }
    if (q.op==='set'&&q.d===r[0]) {
        if (ac) split(r,f,q.k,q.x);
        else breezer(db,i,r,f,q.k,q.x);
        db.rev++;
        if(!data.trial)data.demo=JSON.stringify(db);
    }
    if(data.trial)data.changed=JSON.stringify([r,f,ac?0:db.last[i],ac?0:db.end[i],db.rev]);
    a.r=[r]; a.u=r[0]; a.c=db.rev;
    if (q.h&&!ac) {
        function packed(value,scale) { return value+',0,'+series(value,scale).h.join(','); }
        a.h=[packed(r[5],32),packed(Math.round(r[15]/10),1),packed(r[6],1),packed(r[6]*2,2),packed(r[6]*3,3),2];
    }
    if (q.f) a.f=f;
    if (!ac&&db.end[i]) a.turbo=Math.ceil((db.end[i]-Date.now())/1000);
    return a;
}
function send(body,fail) {
    clearTimeout(timer);
    var respond=listener,q=JSON.parse(body),trial=getApp().data.trial,a=q.op==='set'?answer(q):null;
    timer=setTimeout(function(){
        timer=null;
        if (!respond||respond!==listener||trial!==getApp().data.trial) return;
        if(q.op!=='set')a=answer(q);
        if (a) respond(trial&&!q.l?a:JSON.stringify(a)); else fail();
    },q.op==='set'&&q.k==='p'&&q.x===1?600:60);
}
export default {start:start,stop:stop,send:send};
