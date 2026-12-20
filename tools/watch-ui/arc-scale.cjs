const png=require('../gt/png.cjs');
const {rgb}=require('../gt/colors.cjs');

module.exports=function arcScale(width,height,ac,files,prefix){
  const px=n=>Math.round(n*width/466);
  const cx=width/2,cy=height/2,r=px(224)-px(14)/2,half=64*Math.PI/180;
  let html='',css='',serial=0;
  function marks(fan,count,positions,condition=''){
    const points=positions.map(i=>{
      const a=half*(2*i/count-1),major=count<=8||i%4===0;
      const dx=(fan?-1:1)*Math.cos(a),dy=-Math.sin(a);
      const len=px(major?7:4);
      return {x:cx+dx*(r-px(12)),y:cy+dy*(r-px(12)),dx,dy,len,ink:rgb(major?'muted':'tertiary')};
    });
    const bounds=k=>points.flatMap(p=>[p[k],p[k]-p.len*p['d'+k]]);
    const left=Math.floor(Math.min(...bounds('x')))-2,top=Math.floor(Math.min(...bounds('y')))-2;
    const w=Math.ceil(Math.max(...bounds('x')))+2-left,h=Math.ceil(Math.max(...bounds('y')))+2-top;
    const id='tick'+serial++,name='common/nav/'+(ac?'a':'b')+id+'.png';
    files[prefix+name]=png(w,h,(x,y)=>{
      for(const p of points){
        const u=x+left+.5-p.x,v=y+top+.5-p.y;
        const t=Math.max(-p.len,Math.min(0,u*p.dx+v*p.dy));
        const alpha=Math.min(1,1.8-Math.hypot(u-t*p.dx,v-t*p.dy));
        if(alpha>0)return [...p.ink,Math.round(255*alpha)];
      }
      return [0,0,0,0];
    });
    css+='.'+id+' { left:'+left+'px; top:'+top+'px; width:'+w+'px; height:'+h+'px; }\n';
    html+='<image class="'+id+'" src="/'+name+'"'+(condition?' if="{{'+condition+'}}"':'')+'></image>\n';
  }
  if(ac){
    marks(true,3,[0]);
    marks(true,3,[1,2],'!fanOnly');
    marks(true,2,[1],'fanOnly');
    marks(true,3,[3]);
  }else{
    for(const i of [0,2,4,6,8])marks(true,8,i===8?[i]:[i,i+1]);
  }
  const span=ac?16:20;
  for(let i=0;i<=span;i+=4)marks(false,span,Array.from({length:Math.min(4,span-i+1)},(_,k)=>i+k));
  const runtime=`function scaleTap(view,x,y){
    x-=${cx};y=${cy}-y;
    var rr=x*x+y*y;
    if(!(rr>=${px(179)**2}&&rr<=${px(239)**2}))return false;
    var angle=Math.atan2(y,Math.abs(x));
    if(Math.abs(angle)>${half+.086})return false;
    if(!active||!writable||!current||current[2]<=0||writing||draft||pendingChoice||view.screen!==1)return true;
    var fan=x<0,old=fan?${ac?'current[3]':'current[2]===4?9:current[3]'}:current[4];
    var min=fan?${ac?'view.fanOnly?1:0':1}:${ac?16:5},max=fan?${ac?3:9}:${ac?32:25};
    var value=min+Math.round((max-min)*Math.max(0,Math.min(1,.5+angle/${2*half})));
    if(value!==old){
        view.adjust(fan?'s':'t',value-old);
        if(draft){
            ${ac?'':"if(!fan){view.stopTemps();view.tempPage=1;view.target=String(value);view.right=(value-5)*5;}"}
            view.commit();
        }
    }
    return true;
}`;
  return {html,css,runtime};
};
