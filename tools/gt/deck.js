import router from '@system.router';
__helpers__
var session,active,unit,commands,originX,originY;
__ARC__
__hints__
__source__
__settings__
function log(page,event){console.info('AB38 '+page+' '+event);}
__legacy__
function hourLabel(h){return (h<10?'0':'')+h+':00';}
function close(){
    active=false;stopHints();disconnectPair();
    online=false;
    clearTimeout(choiceTimer);
    clearTimeout(tempTimer);
    clearTimeout(turboTimer);
    clearTimeout(noteTimer);
    clearTimeout(poll);
    draft=drag=pendingChoice=tempTimer=null;
}
export default {
    data:{__hintfields__menuRevision:0,__fields__},
    onInit:function(){log('dial','init');},
    onReady:function(){log('dial','ready');},
    onShow:function(){
        ru=this.$t('strings.lang')!=='en';
        __language__
        session=getApp().data;
        this.flat=!!session.flat;
        this.navShape=this.flat?'f':'r';
        this.ac=!!session.ac;
        this.upperLabel=this.ac?(ru?'Приток °C':'Intake °C'):(ru?'PM2.5 · мкг/м³':'PM2.5 · µg/m³');
        var r=JSON.parse(session.row); selected=r[0];
        current=r;rows=[r];
        active=true;
        if(!this.ac){
            this.lastIntake=formatTemp(r[15]);
            var hour=new Date().getHours();
            var space='                ';
            this.hours=hourLabel(hour)+space+hourLabel((hour+12)%24)+space+hourLabel(hour);
            this.chartSource=ru?'Частицы · мкг/м³':'Particles · µg/m³';
            if(!this.revision){this.co2Range=this.intakeRange=ru?'Нет данных':'No data';}
            else this.legend();
        }
        this.turn({index:this.panel});
        __connect__
    },
    onHide:close,onDestroy:close,
    inspectStart:function(e){
        originX=e.globalX;
        originY=e.globalY;
    },
    inspectEnd:function(e){
        var dx=e.globalX-originX;
        if(dx>=84&&dx>Math.abs(e.globalY-originY)*1.4)this.exitDial({direction:'right'});
    },
    inspectSwipe:function(e){
        if(!active||this.panel||draft||pendingChoice)return;
        if(e.direction==='right')this.exitDial(e);
    },
    exitDial:function(e){
        if(!active||this.panel||draft||pendingChoice||e.direction!=='right')return;
        close();
        router.replace({uri:'pages/rooms/rooms'});
    },
    __plots__
    chart:function(index){
        if(!active||this.ac)return;
        this.chartChanged({index:index===7?2:0});
        this.turn({index:1});
    },
    chartChanged:function(e){
        showHints(this);
        this.chartIndex=e.index;
    },
    nextChart:function(){this.chartChanged({index:(this.chartIndex+1)%3});},
    turn:function(e){
        if(!active)return;
        if(this.screen===4){
            this.screen=3;reset=null;__resetrail__
            this.panel=e.index;this.panel=this.ac?1:2;
            return;
        }
        showHints(this);
        this.panel=e.index;
        this.screen=!e.index?1:this.ac||e.index===2?3:2;
        var name=this.screen===1?'dial':this.screen===2?'history':'settings';
        log(name,'show');__trace__
        if(this.screen===1){this.updateView();}
        else refreshSettings(this);
        __reply__
    },
    __railmethods__menuSwipe:function(e){
        if(this.screen===3&&e.direction==='right')this.back();
    },
    command:function(index){return commands&&commands[index]||{};},
    field:function(i,rev,key){return commands&&commands[i]?commands[i][key]:'';},
    choose:function(index){
        if(this.screen!==3)return;
        var a=commands[index];
        if(!a)return;
        if(a.filter)this.resetAsk(a);else this.act(a);
    },
    panelChanged:function(e){
        if(e.index!==this.panel)this.turn(e);
    },
    back:function(){
        if(this.screen===4){this.screen=3;reset=null;__resetrail__this.refresh();}
        else if(this.panel)this.turn({index:this.panel-1});
    },
    ask:function(q){requestPair(this,q);},
    refresh:function(){this.ask({op:'get'});},
    schedule:function(c,ms){schedulePair(this,c,ms);},
    dropRead:function(){dropPairRead();},
    updateView:function(){
        countdown(this);
        __dial__
        if(this.screen!==1||this.ac)refreshSettings(this);
    },
    dialTap:function(e){
        if(!active||this.screen!==1||drag||draft||writing||Date.now()-lastSwipe<140)return;
        if(!scaleTap(this,e.globalX,e.globalY)&&e.globalY<__SPLIT__){
            if(e.globalX<__MID__)this.airChart();else this.particleChart();
        }
    },
    airChart:function(){if(Date.now()-lastSwipe>180)this.chart(6);},
    particleChart:function(){if(Date.now()-lastSwipe>180)this.chart(7);},
    __controls__
};
