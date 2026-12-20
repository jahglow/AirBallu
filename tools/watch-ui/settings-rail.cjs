module.exports=function settingsRail(list,width,flat){
  const {viewportHeight:viewport,headerHeight:header,rowHeight:row,visibleRows:visible}=list;
  const px=n=>Math.round(width*n/466);
  const height=flat?480:width;
  const length=flat?px(152):38;
  const top=Math.round((height-length)/2);
  const show='if="{{screen === 3 && actionCount > '+visible+'}}"';
  const opacity='opacity: {{hints ? 1 : 0}};';
  const geometry=flat
    ?'width:'+px(6)+'px; left:'+px(457)+'px; border-radius:'+px(3)+'px;'
    :'width:28px; height:160px; left:438px; top:153px; center-x:-205px; center-y:80px; radius:227px; stroke-width:6px;'.replace(/(\d+)px/g,(_,n)=>px(n)+'px');
  const track=flat?'top:'+top+'px; height:'+length+'px;':'start-angle:71deg; total-angle:38deg;';
  const position=flat?"top: {{("+top+"+rail)+'px'}}; height: {{railSize+'px'}};":"start-angle: {{(71+rail)+'deg'}}; total-angle: {{railSize+'deg'}};";
  const widget=(cls,style)=>flat
    ?'<div class="'+cls+'" '+show+' style="'+opacity+style+'"></div>'
    :'<progress type="arc" class="'+cls+'" '+show+' percent="100" style="'+opacity+style+'"></progress>';
  const css=(cls,token,extra)=>'.'+cls+' { '+geometry+' '+extra+' background-color:var(--'+token+');'+(flat?'':' color:var(--'+token+');')+' }\n';
  return {
    html:widget('listRail','')+'\n'+widget('listThumb',position),
    css:css('listRail','inactive',track)+css('listThumb','accent',''),
    events:' on:touchstart="railStart" on:touchmove="railMove" on:scrollend="railStopped"',
    fields:'rail:0,railSize:0,',
    runtime:'var railY,railX,railBase,railScale;',
    methods:`railStopped:function(state,index){
        if(typeof index!=='number'||index<0||index%1||index>this.actionCount)return;
        var last=(this.actionCount-${visible})*${row};
        if(last<=0)return;
        var size=Math.round(${length*viewport}/(${viewport}+last));
        railScale=(${length}-size)/last;
        if(size!==this.railSize)this.railSize=size;
        var value=index?Math.round(Math.min(last,${header}+(index-1)*${row})*railScale):0;
        if(this.rail!==value)this.rail=value;
    },
    railStart:function(e){
        showHints(this);
        railX=e.globalX;railY=e.globalY;railBase=this.rail;
    },
    railMove:function(e){
        var dy=railY-e.globalY;
        if(!(Math.abs(dy)>8&&Math.abs(dy)>Math.abs(railX-e.globalX))||!railScale)return;
        var next=Math.max(0,Math.min(${length}-this.railSize,Math.round(railBase+dy*railScale)));
        if(this.rail!==next)this.rail=next;
    },`
  };
};
