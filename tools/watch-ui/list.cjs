module.exports=function createList({display,rowHeight,visibleRows,contentWidth=display.width,indicator,back,idleMs=2000}){
  const {width,height}=display;
  if(![width,height,rowHeight,visibleRows,contentWidth,idleMs].every(n=>Number.isInteger(n)&&n>0)||
     contentWidth>width||visibleRows*rowHeight>height)throw Error('Invalid list geometry');
  if(back&&!/^[a-zA-Z_]\w*$/.test(back))throw Error('Invalid list binding');
  const list={
    visibleRows,rowHeight,contentWidth,viewportHeight:visibleRows*rowHeight,
    events:back?'grab:swipe="'+back+'"':'',
    fields:'hints:true,',
    runtime:`var hintTimer;
function stopHints(){
    if(hintTimer)clearTimeout(hintTimer);
    hintTimer=null;
}
function showHints(view){
    stopHints();
    if(!view.hints)view.hints=true;
    hintTimer=setTimeout(function(){
        hintTimer=null;
        view.hints=false;
    },${idleMs});
}
`
  };
  if(!indicator)return list;
  const {count,when}=indicator;
  if(!/^[a-zA-Z_]\w*(?:\.length)?$/.test(count)||!when)throw Error('Invalid indicator binding');
  const scale=s=>s.replace(/(\d+)px/g,(_,n)=>Math.round(n*width/466)+'px');
  const visible=when+' && '+count+'>'+visibleRows;
  const flatLength=Math.round(width*152/466);
  const start=Math.round((height-flatLength)/2);
  const geometry='width:28px; height:160px; left:438px; top:153px; center-x:-205px; center-y:80px; radius:227px; stroke-width:6px;';
  const css=scale(`.listRail { ${geometry} start-angle:71deg; total-angle:38deg; background-color:var(--inactive); color:var(--inactive); }
.listThumb { ${geometry} background-color:var(--accent); color:var(--accent); }
.flatRail { width:6px; height:152px; top:__top__; left:457px; background-color:var(--inactive); border-radius:3px; }
.flatThumb { width:6px; left:457px; background-color:var(--accent); border-radius:3px; }
`).replace('__top__',start+'px');
  const unit=flatLength/38;
  const html=`<progress type="arc" class="listRail" if="{{!flat && ${visible}}}" percent="100" style="opacity: {{hints ? 1 : 0}};"></progress>
<progress type="arc" class="listThumb" if="{{!flat && ${visible}}}" percent="100" style="opacity: {{hints ? 1 : 0}}; start-angle: {{(71+rail)+'deg'}}; total-angle: {{railSize+'deg'}};"></progress>
<div class="flatRail" if="{{flat && ${visible}}}" style="opacity: {{hints ? 1 : 0}};"></div>
<div class="flatThumb" if="{{flat && ${visible}}}" style="opacity: {{hints ? 1 : 0}}; top: {{(${start}+rail*${unit})+'px'}}; height: {{(railSize*${unit})+'px'}};"></div>\n`;
  const fields=list.fields+`rail:0,railSize:0,`;
  const runtime=list.runtime+`var railStart,railX,railY,railDragging,railDistance,railSpan,railSteps,railPrev;
function finishRail(){railStart=undefined;}
function centerRail(view,count,index){
    if(typeof count!=='number'||count%1!==0||count<0)return;
    if(count<=${visibleRows}){finishRail();if(view.rail)view.rail=0;return;}
    if(typeof index!=='number'||index%1!==0||index<0||index>=count)return;
    finishRail();
    var size=Math.max(1,Math.round(${38*visibleRows}/count)),last=count-${visibleRows};
    var next=Math.round((38-size)*Math.min(last,index)/last);
    if(view.railSize!==size)view.railSize=size;
    if(view.rail!==next)view.rail=next;
}
`;
  const events=(list.events?list.events+' ':'')+'on:touchstart="railBegin" on:touchmove="railMove" on:touchend="railEnd"';
  const methods=`railBegin:function(e){
        showHints(this);
        finishRail();
        var last=this.${count}-${visibleRows};
        if(last<=0||!e||typeof e.globalY!=='number'||typeof e.globalX!=='number')return;
        railX=e.globalX;railY=e.globalY;railStart=railPrev=this.rail;railDragging=false;
        railSpan=38-this.railSize;
        railDistance=(last*${rowHeight});
        railSteps=this.flat?4:1;
    },
    railMove:function(e){
        if(railStart===undefined||!e||typeof e.globalY!=='number'||typeof e.globalX!=='number')return;
        var dy=railY-e.globalY;
        if(dy!==dy)return;
        if(!railDragging){
            var dx=Math.abs(railX-e.globalX);
            if(dx>8&&dx>Math.abs(dy))return finishRail();
            if(Math.abs(dy)<=8)return;
            railDragging=true;
        }
        var next=Math.round((railStart+dy*railSpan/railDistance)*railSteps)/railSteps;
        if(next<0)next=0;
        if(next>railSpan)next=railSpan;
        if(next!==railPrev)this.rail=railPrev=next;
    },
    railEnd:function(){if(railDragging&&railStart!==undefined)showHints(this);finishRail();},
    `;
  return {...list,css,html,runtime,fields,events,methods};
};
