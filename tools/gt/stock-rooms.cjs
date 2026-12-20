module.exports=function rooms({html,css,js},scale,files,prefix){
  const rail=require('./list-rail.cjs')(files,prefix,scale,true);
  html=html.replace('class="rooms" on:swipe="swipe"','class="rooms"')
    .replace('class="devicePage"','class="devicePage" on:swipe="swipe"')
    .replace('class="devices"',`class="devices" on:scrollend="stopped" ${rail.events}`);
  html+=rail.html;
  css+=rail.css;
  js=js.replace(/    swipe: function\(e\) \{[\s\S]*?\n    chart: function\(index\).*?\n/,`    swipe: function(e) {
        if (this.both && e.direction===(this.ac?'right':'left')) this.otherList();
    },
    ${rail.methods}stopped: function(state,index) {centerRail(this,this.rooms.length,index);},
`)
    .replace('function shutdown() {',rail.runtime+'\nfunction shutdown() {\n    stopHints();finishRail();')
    .replace('this.rooms = list;', 'this.rooms = list; centerRail(this,list.length,0);')
    .replace('data:{screen:0,','data:{screen:0,'+rail.fields);
  if(!js.includes('function centerRail')||!js.includes('e.direction===(this.ac?'))throw Error('Missing rooms gesture or layout binding');
  return {html,css,js};
};

module.exports.demo=function demo(files,prefix){
  const page=prefix+'pages/rooms/rooms.';
  const html=files[page+'hml'],js=files[page+'js'],css=files[page+'css'];
  const width=Number(css.match(/\.root \{ width:(\d+)px/)[1]);
  const list=html.match(/<list class="devices"[\s\S]*?<\/list>/)?.[0];
  const build=js.match(/var list = \[\];[\s\S]*?(?=this.rooms = list;)/)?.[0];
  if(!list||!build)throw Error('Missing GT room list or row formatter');
  function panel(keys,icon){
    const body=list.replace(' if="{{info === \'\'}}"','')
      .replace('on:scrollend="stopped"',`ref="${keys}List" on:scrollend="${keys}Stopped"`)
      .replace('for="{{rooms}}"',`for="{{${keys}}}"`)
      .replace('{{unitIcon}}',`/common/art/${icon}.png`)
      .replace('open($item.id)','chooseRoom($item)')
      .replace(/<image class="feature".*?$|\$item\.(\w+)/gm,(match,key)=>key?`cell($item,'${key}')`:match.replace('$item.extra',"cell($item,'extra')"));
    return `<div class="devicePage" if="{{${keys}.length>0}}">${body}</div>`;
  }
  const qr=prefix+'pages/companion/companion.';
  const card=files[qr+'hml'].replace(' on:swipe="back"',` style="border-radius: {{flat?'0px':'${Math.round(width/2)}px'}};"`).replace('{{label}}','{{qrLabel}}');
  const log=files[qr+'js'].match(/console.info\('[^']+ companion show'\);/)[0];
  files[page+'hml']=html.replace('<image class="position"', '<image class="position" style="opacity: {{hints ? 1 : 0}};"')
    .replace('class="devicePage" on:swipe="swipe"','class="devicePage"')
    .replaceAll('rooms.length>3','(ac?sKeys.length:bKeys.length)>3')
    .replace(list,`<swiper class="groups" if="{{info === ''}}" index="{{both?groupIndex:0}}" loop="false" duration="210" on:change="groupChanged">
                ${panel('bKeys','unit')}
                ${panel('sKeys','conditioner')}
            </swiper>`)
    .replace(/<\/stack>\s*$/,`<div class="exitEdge" if="{{!ac || !both}}" grab:swipe="exitRooms"></div>
<swiper if="{{qrOpen}}" class="qrLayer" loop="false" index="1" duration="210" on:change="closeQr">
    <div class="qrLayer"></div>
    ${card}
</swiper>
</stack>\n`);
  files[page+'css']=css+`.qrLayer { width:${width}px; height:${width}px; background-color:transparent; }\n`+files[qr+'css']+css.match(/^\.devicePage \{ width:\d+px; height:\d+px;/m)[0].replace('devicePage','groups')+' }\n'
    +`.exitEdge { width:${Math.round(width*0.07)}px; height:${width}px; left:0px; top:0px; }\n`;
  files[page+'js']=js.replace('rooms:[],',"bKeys:[],sKeys:[],qrOpen:false,qrLabel:'',")
    .replace(/    companion: function\(\)\{[\s\S]*?    refresh: function/, `    companion: function(){
        this.qrLabel=ru?'Скачать приложение':'Download the app';
        this.qrOpen=true;
        ${log}
    },
    closeQr: function(e){
        if(!e.index&&this.qrOpen){
            this.qrOpen=false;
            logStage('resume');
        }
    },
    refresh: function`)
    .replace('session = getApp().data;', 'session = getApp().data;showHints(view);')
    .replace('export default {',`var cards={},groups=[[],[]],tops=[0,0];
function formatRooms(rows,ac) {
    ${build.replaceAll('this.ac','ac')}return list;
}
function keysFor(list,group) {
    var keys=[],i,key;
    for(i=0;i<list.length;i++){
        key=(group?'s':'b')+list[i].id;
        cards[key]=list[i];
        keys.push(key);
    }
    tops[group]=Math.max(0,Math.min(tops[group],list.length-3));
    return keys;
}
export default {`)
    .replace(/    swipe: function\(e\) \{[\s\S]*?\n    \},/,`    exitRooms: function(e) {
        if ((!this.ac || !this.both) && e.direction==='right') {logStage('exit');app.terminate();}
    },
    cell: function(key,field) {
        return cards[key] && cards[key][field];
    },
    chooseRoom: function(key) {
        if (!this.info && cards[key] && key.charAt(0)===(this.ac?'s':'b')) this.open(cards[key].id);
    },`)
    .replace('stopped: function(state,index) {centerRail(this,this.rooms.length,index);}',`bKeysStopped:function(state,index){this.stopped(state,index,0);},
    sKeysStopped:function(state,index){this.stopped(state,index,1);},
    stopped:function(state,index,group){
        if(group===undefined)group=this.groupIndex;
        var count=groups[group].length;
        if(typeof index!=='number'||index%1!==0||index<0||index>=count)return;
        tops[group]=Math.min(index,Math.max(0,count-3));
        if(group===this.groupIndex)centerRail(this,count,index);
    }`)
    .replace(/    updateView: function\(\)\{[\s\S]*?    otherList: function\(\) \{/,`    updateView: function(){
        groups=[formatRooms(this.ac?other:rows,false),formatRooms(this.ac?rows:other,true)];
        cards={};
        this.rooms=groups[this.groupIndex];
        this.bKeys=keysFor(groups[0],0);
        this.sKeys=keysFor(groups[1],1);
        this.info=this.rooms.length?'':(ru?'Нет устройств':'No devices');
        this.retry=this.info?(ru?'Обновить':'Refresh'):'';
        this.help=this.info?(ru?'Добавьте прибор в AirBallu на телефоне':'Add a device in AirBallu on your phone'):'';
        centerRail(this,this.rooms.length,tops[this.groupIndex]);
        var refs=this.$refs;
        if(refs&&tops[0]&&refs.bKeysList)refs.bKeysList.scrollTo({index:tops[0]});
        if(refs&&tops[1]&&refs.sKeysList)refs.sKeysList.scrollTo({index:tops[1]});
    },
    otherList: function() {`)
    .replace('this.category(!this.ac); this.updateView();',`this.category(!this.ac);
        session.ac=this.ac;
        showHints(this);
        this.rooms=groups[this.groupIndex];
        centerRail(this,this.rooms.length,tops[this.groupIndex]);`);
};
