module.exports=function connectedRooms(files,prefix){
  const page=prefix+'pages/rooms/rooms.';
  const css=files[page+'css'];
  const width=Number(css.match(/\.root \{ width:(\d+)px/)[1]);
  const px=n=>Math.round(width*n/466)+'px';
  files[page+'hml']=files[page+'hml']
    .replace('class="qrKey" value="QR" on:click="companion"','class="refreshKey" if="{{!trial}}" value="{{refreshLabel}}" on:click="refresh"')
    .replace(/<swiper if="{{qrOpen}}"[\s\S]*?<\/swiper>\n/,'');
  files[page+'hml']=files[page+'hml']
    .replace(' if="{{screen === 0}}"','')
    .replaceAll('<div class="roomMode">',`<text class="mode" if="{{cell($item,'label')}}">{{cell($item,'detail')}}</text>
                    <div class="roomMode" if="{{cell($item,'active')}}">`)
    .replaceAll(`<stack class="fanBadge" if="{{cell($item,'active')}}">`,'<stack class="fanBadge">')
    .replaceAll(`<image class="runMode" if="{{cell($item,'active')}}"`,'<image class="runMode"')
    .replace(/^ {24}<text class="mode".*$/gm,'')
    .replace(/(<list-item class="deviceRow" for="{{sKeys}}">[\s\S]*?)<image class="airPath".*$/m,'$1');
  files[page+'css']=css.replace(/^\.qrLayer [\s\S]*?(?=^\.groups )/m,'')
    .replace(/^(\.(?:titles|heading) \{ width:)\d+px/gm,'$1'+px(138))
    .replace(/^(\.heading .*font-size:)\d+px/m,'$1'+px(24))
    .replace(/^\.qrKey .*$/m,'.refreshKey { width:'+px(114)+'; height:'+px(44)+'; border-radius:'+px(22)+'; background-color:var(--surface); color:var(--accent); font-size:'+px(19)+'; }');
  const js=files[page+'js']
    .replace('q.v=1','q.v=2').replace('a.v!==1','a.v!==2')
    .replace("qrOpen:false,qrLabel:'',","trial:true,refreshLabel:'',")
    .replace(/stopTemps: function\(\)\{\},[\s\S]*?\n\};/,'};')
    .replace(/            music=\(ru\?[\s\S]*?flowNames=.*?;/,'')
    .replace(/    back: function\(\) \{[\s\S]*?    exitRooms: function/,'    exitRooms: function')
    .replace(/\s*this\.unitIcon = .*?;\s*this\.upperLabel = .*?;/,'')
    .replace("breezer:true,room:'',roomSize:'28px',status:'',statusColor:gray,", '')
    .replace('this.breezer = !ac;', '')
    .replace('function beginPage(view) {',`var visible=false;
function equalRows(left,right){
    if(!Array.isArray(right)||left.length!==right.length)return false;
    for(var i=0;i<left.length;i++){
        var row=right[i];
        if(!Array.isArray(row)||left[i].length!==row.length)return false;
        for(var j=0;j<row.length;j++)if(left[i][j]!==row[j])return false;
    }
    return true;
}
function showLists(view,b,s){
    var ac=s.length>0&&(view.ac||b.length===0);
    view.category(ac);
    view.both=!!(b.length&&s.length);
    rows=ac?s:b;
    other=ac?b:s;
    view.updateView();
    if(!active&&!rows.length)view.help=ru?'Нет связи с телефоном':'Phone offline';
}
function restoreLists(view){
    var value=currentSnapshot();
    if(!value)return false;
    var lists;
    try{lists=JSON.parse(value);}catch(ignore){}
    if(!validSnapshot(lists)){
        if(!session.trial)session.snapshot='';
        return false;
    }
    retrySnapshot();
    showLists(view,lists[0],lists[1]);
    return true;
}
function beginPage(view) {`)
    .replace('session = getApp().data;',`session = getApp().data;
    view.trial=session.trial===true;
    if(view.trial)logStage('demo');
    visible=true;
    view.refreshLabel=ru?'Обновляю…':'Updating…';`)
    .replace(/    if \(0\) \{[\s\S]*?(?=    opening = setTimeout)/,`    view.revision=0;
    if(!restoreLists(view)){
        view.retry=view.help='';
        view.heading=ru?'Устройства':'Devices';
        view.info=ru?'Запрашиваю список…':'Loading devices…';
        view.rooms=[];
        view.both=false;
        rows=[];other=[];
    }
`)
    .replaceAll('function(){ shutdown(); }','function(){ visible=false;shutdown(); }')
    .replace(/    fail: function\(msg\) \{[\s\S]*?    refresh: function\(\)\{/,`    fail: function() {
        logStage('offline');
        shutdown();
        this.refreshLabel=ru?'Повторить':'Retry';
        this.hints=false;
        if(!restoreLists(this)){
            visible=false;
            router.replace({uri:'pages/index/index'});
        }
    },
    leaveDemo:function(){
        if(!visible||!session.trial)return;
        visible=false;
        shutdown();
        session.trial=session.ac=false;
        session.row=session.demo=session.changed=session.trialSnapshot=session.turbo=session.names='';
        router.replace({uri:'pages/index/index'});
    },
    refresh: function(){
        if(!visible||session.trial)return;`)
    .replace("logStage('exit');app.terminate();","if(!visible)return;logStage('exit');if(session.trial)this.leaveDemo();else{visible=false;shutdown();app.terminate();}")
    .replace('if (!online) { this.refresh(); return; }','if (!visible) return;')
    .replace("go(this.ac?'climate':'dial');",`visible=false;
        shutdown();
        router.replace({uri:this.ac?'pages/climate/climate':'pages/dial/dial'});`)
    .replace("!online ? (ru?'Обновить':'Retry')", "!active ? (ru?'Нет связи':'Offline')")
    .replace('active:run,label:!run','active:active&&run,label:!active||!run')
    .replace('showAir:!!state.direction','showAir:active&&!!state.direction')
    .replace('extra:extra,hasExtra:extra.length','extra:active?extra:[],hasExtra:active&&extra.length')
    .replace(/        if \(a\.o\) \{[\s\S]*?        this\.updateView\(\);\n        this\.schedule\(a\.c,5000\);/,`        var same=currentSnapshot()&&equalRows(this.ac?other:rows,a.r)&&equalRows(this.ac?rows:other,a.o);
        if(!same&&!storeList(a.r,a.o)){this.fail();return;}
        if(same)retrySnapshot();
        logStage('list '+a.r.length+' '+a.o.length);
        this.refreshLabel=ru?'Обновить':'Refresh';
        this.revision=a.c;
        if(!same)showLists(this,a.r,a.o);
        this.schedule(a.c,5000);`);
  if(!js.includes('storeList(a.r,a.o)')||!js.includes('if(!restoreLists(view))')||
      !js.includes('pages/climate/climate')||/qrOpen/.test(js)||/qrcode|qrKey/.test(files[page+'hml']))
    throw Error('Missing connected room list binding');
  files[page+'js']=js;
};
