module.exports=function rail(files,prefix,scale,rooms){
  const row=parseInt(scale(rooms?'126px':'113px'),10);
  const items=rooms?'rooms':'actions';
  const visible=rooms?"info==='' && rooms.length>3":"screen===3 && actions.length>3";
  const geometry='width:28px; height:160px; left:438px; top:153px; center-x:-205px; center-y:80px; radius:227px; stroke-width:6px;';
  const css=scale(`.listRail { ${geometry} start-angle:71deg; total-angle:38deg; background-color:var(--inactive); color:var(--inactive); }
.listThumb { ${geometry} background-color:var(--accent); color:var(--accent); }
.flatRail { width:6px; height:152px; top:157px; left:457px; background-color:var(--inactive); border-radius:3px; }
.flatThumb { width:6px; left:457px; background-color:var(--accent); border-radius:3px; }
`);
  const unit=parseInt(scale('152px'),10)/38;
  const start=parseInt(scale('157px'),10);
  const html=`<progress type="arc" class="listRail" if="{{!flat && ${visible}}}" percent="100" style="opacity: {{hints ? 1 : 0}};"></progress>
<progress type="arc" class="listThumb" if="{{!flat && ${visible}}}" percent="100" style="opacity: {{hints ? 1 : 0}}; start-angle: {{(71+rail)+'deg'}}; total-angle: {{railSize+'deg'}};"></progress>
<div class="flatRail" if="{{flat && ${visible}}}" style="opacity: {{hints ? 1 : 0}};"></div>
<div class="flatThumb" if="{{flat && ${visible}}}" style="opacity: {{hints ? 1 : 0}}; top: {{(${start}+rail*${unit})+'px'}}; height: {{(railSize*${unit})+'px'}};"></div>\n`;
  const fields=`hints:true,rail:0,railSize:${Math.round(38*3/(rooms?4:9))},`;
  const runtime=`var hintTimer,railStart,railX,railY,railDragging,railDistance,railSpan,railSteps,railPrev;
function finishRail(){railStart=undefined;}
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
    },2000);
}
function centerRail(view,count,index){
    if(typeof count!=='number'||count%1!==0||count<0)return;
    if(count<=3){finishRail();if(view.rail)view.rail=0;return;}
    if(typeof index!=='number'||index%1!==0||index<0||index>=count)return;
    finishRail();
    var size=Math.max(1,Math.round(114/count)),last=count-3;
    var next=Math.round((38-size)*Math.min(last,index)/last);
    if(view.railSize!==size)view.railSize=size;
    if(view.rail!==next)view.rail=next;
}
`;
  const events='on:touchstart="railBegin" on:touchmove="railMove" on:touchend="railEnd"';
  const methods=`railBegin:function(e){
        showHints(this);
        finishRail();
        var last=this.${items}.length-3;
        if(last<=0||!e||typeof e.globalY!=='number'||typeof e.globalX!=='number')return;
        railX=e.globalX;railY=e.globalY;railStart=railPrev=this.rail;railDragging=false;
        railSpan=38-this.railSize;
        railDistance=(last*${row});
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
  return {css,html,runtime,fields,events,methods};
};
