import router from '@system.router';
import app from '@system.app';
import link from '../../common/link.js';

var session;
var active,connecting,started,ready,pending,ru,run=0,attempt=0,id;
function cancel(){
    run++;
    clearTimeout(pending);
    pending=null;
    connecting=ready=false;
    id='';
    if(started){
        started=false;
        try{link.stop();}catch(ignore){}
    }
}
function close(){
    active=false;
    cancel();
}
function rooms(){
    close();
    router.replace({uri:'pages/rooms/rooms'});
}
function schedule(view,delay){
    var token=run;
    pending=setTimeout(function(){
        if(token!==run)return;
        pending=null;
        view.refresh();
    },delay);
}
function failed(view,reset){
    if(reset)run++;
    connecting=true;
    id='';
    clearTimeout(pending);
    var token=run;
    pending=setTimeout(function(){
        if(token!==run)return;
        pending=null;
        if(reset)cancel();
        console.info('AB25 start offline');
        connecting=false;
        view.status=ru?'Нет связи с телефоном':'Phone offline';
        schedule(view,15000);
    },600);
}
function request(view){
    var ticket=id=String(Date.now())+(++attempt);
    function fail(){
        if(ticket===id)failed(view,false);
    }
    try{link.send(JSON.stringify({op:'get',v:2,l:1,b:1,id:ticket}),fail);}
    catch(ignore){fail();}
}
function search(view){
    var token=run;
    function fail(){
        if(token===run)failed(view,true);
    }
    function receive(raw){
        if(token!==run||!id)return;
        var a;
        try{a=typeof raw==='string'?JSON.parse(raw):raw;}catch(ignore){return;}
        if(!a||a.v!==2||a.id!==id||!Array.isArray(a.r)||!Array.isArray(a.o))return;
        if(saveSnapshot(a.r,a.o)){
            console.info('AB25 start list received');
            id='';
            active=false;
            var next=++run;
            clearTimeout(pending);
            pending=setTimeout(function(){if(next===run)rooms();},1);
        }
    }
    function connected(){
        if(token!==run||ready||!connecting)return;
        ready=true;
        request(view);
    }
    console.info('AB25 start search');
    pending=setTimeout(function(){if(token===run){pending=null;fail();}},12000);
    if(ready){request(view);return;}
    started=true;
    try{link.start(receive,connected,fail,ru,session);}catch(ignore){fail();}
}
export default {
    data:{visible:false,title:'',label:'',status:''},
    onReady:function(){console.info('AB25 start ready');},
    onShow:function(){
        if(active)return;
        active=true;
        session=getApp().data;
        session.trial=false;
        if(checkedSnapshot(session.snapshot)){rooms();return;}
        session.snapshot='';
        var view=this,token=++run;
        this.visible=false;
        ru=true;
        try{ru=this.$t('strings.lang')!=='en';}catch(ignore){}
        function loaded(snapshot){
            if(token!==run)return;
            cancel();
            if(snapshot){
                session.snapshot=snapshot;
                rooms();
                return;
            }
            view.title=ru?'Скачать AirBallu':'Download AirBallu';
            view.label=ru?'Демо':'Demo';
            view.status=ru?'Поиск телефона…':'Looking for phone…';
            view.visible=true;
            schedule(view,350);
        }
        readSnapshot(loaded);
    },
    onHide:close,
    onDestroy:close,
    exitApp:function(e){
        if(!active||!e||e.direction!=='right')return;
        close();
        console.info('AB25 start exit');
        app.terminate();
    },
    refresh:function(){
        if(!active||!this.visible||connecting)return;
        connecting=true;
        clearTimeout(pending);
        this.status=ru?'Поиск телефона…':'Looking for phone…';
        var view=this,token=run;
        pending=setTimeout(function(){if(token===run)search(view);},16);
    },
    demo:function(){
        if(!active||!this.visible)return;
        close();
        session.trial=true;
        if(session.changed)session.changed='';
        session.demo=session.trialSnapshot=session.row='';
        session.ac=false;
        router.replace({uri:'pages/rooms/rooms'});
    }
};
