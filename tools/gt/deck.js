import router from '@system.router';
__helpers__
var session,active,unit,commands,originX,originY;
__rail__
__source__
function log(page,event){console.info('AB38 '+page+' '+event);}
function latest(h){
    return h&&h[23]!==-1000?h[23]:'–';
}
function bounds(h){
    var low=Infinity,high=-Infinity;
    for(var i=0;h&&i<h.length;i++)if(h[i]!==-1000){
        low=Math.min(low,h[i]);high=Math.max(high,h[i]);
    }
    return low<=high?[low,high]:null;
}
function hourLabel(h){return (h<10?'0':'')+h+':00';}
function close(){
    active=false;stopHints();finishRail();disconnectPair();
    online=false;
    clearTimeout(choiceTimer);
    clearTimeout(tempTimer);
    clearTimeout(turboTimer);
    clearTimeout(noteTimer);
    clearTimeout(poll);
    draft=drag=pendingChoice=tempTimer=null;
}
export default {
    data:{__railfields__menuRevision:0,__fields__},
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
        connectPair(this);
        this.turn({index:this.panel});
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
    legend:function(){
        function summary(i){
            var span=bounds(readSeries(i));
            if(!span)return ru?'Нет данных':'No data';
            return '▲ '+(i?formatTemp(span[1]):span[1])+'   ▼ '+(i?formatTemp(span[0]):span[0]);
        }
        this.co2Range=summary(0);
        this.intakeRange=summary(1);
        var indoor=readSeries(2),outdoor=readSeries(3),coarse=readSeries(4);
        this.p1=(ru?'Дома':'Indoor')+'\n'+latest(indoor);
        this.p2=(ru?'Улица':'Outdoor')+'\n'+latest(outdoor);
        this.p3='PM10\n'+latest(coarse);
        return indoor&&outdoor&&coarse&&indoor.indexOf(-1000)<0&&outdoor.indexOf(-1000)<0&&coarse.indexOf(-1000)<0;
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
            this.screen=3;reset=null;
            this.panel=e.index;this.panel=this.ac?1:2;
            return;
        }
        showHints(this);
        finishRail();
        this.panel=e.index;
        this.screen=!e.index?1:this.ac||e.index===2?3:2;
        var name=this.screen===1?'dial':this.screen===2?'history':'settings';
        log(name,'show');__trace__
        if(this.screen===1){this.updateView();}
        else this.updateMenu();
        __reply__
    },
    __railmethods__stopped:function(state,index){centerRail(this,this.actions.length,index);},
    command:function(index){return commands[index];},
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
        if(this.screen===4){this.screen=3;reset=null;this.stopped(0,0);this.refresh();}
        else if(this.panel)this.turn({index:this.panel-1});
    },
    ask:function(q){requestPair(this,q);},
    refresh:function(){this.ask({op:'get'});},
    schedule:function(c,ms){schedulePair(this,c,ms);},
    dropRead:function(){dropPairRead();},
    updateView:function(){
        countdown(this);
        __dial__
        if(this.screen!==1||this.ac)this.updateMenu();
    },
    updateMenu:function(){
        var c=current;
        var sig=[writable,songPreview(),c[2],c.slice(8,15),extras].join('/');
        if(sig!==menuKey){
            menuKey=sig;
            var items=menu(c,this.ac,ru,extras,item,writable,music,songPreview(),nextSong,green,gray,amber);
            commands=items;
            if(items.length!==this.actions.length){
                var visible=[];
                for(var k=0;k<items.length;k++)visible.push(k);
                this.actions=visible;
                this.stopped(0,0);
            }else this.menuRevision++;

        }
    },
    airChart:function(){if(Date.now()-lastSwipe>180)this.chart(6);},
    particleChart:function(){if(Date.now()-lastSwipe>180)this.chart(7);},
    __controls__
};
