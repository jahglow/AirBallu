const png=require('./png.cjs');
const {rgb}=require('./colors.cjs');
const selectedColor=rgb('accent'),inactiveColor=rgb('inactive');
function render(width,flat,vertical,angles,selected){
  const size=n=>Math.round(width*n/466);
  const span=angles.length===2?52:68;
  const w=size(vertical?14:span),h=size(vertical?span:14);
  const scale=width/466;
  const rad=Math.PI/180;
  const points=angles.map((a,i)=>({
    angle:a*rad,active:i===selected,
    x:flat?a*4:223*Math.sin(a*rad),
    y:flat?0:223*(Math.cos(a*rad)-1)
  }));
  return png(w,h,(x,y)=>{
    const u=((vertical?y:x)+0.5-(vertical?h:w)/2)/scale;
    const v=((vertical?x:y)+0.5-(vertical?w:h)/2)/scale;
    for(const p of points){
      let dx=u-p.x,dy=v-p.y;
      if(p.active){
        if(flat)dx=Math.max(0,Math.abs(dx)-8);
        else {
          const t=Math.max(p.angle-2*rad,Math.min(p.angle+2*rad,Math.atan2(u,223+v)));
          dx=u-223*Math.sin(t);
          dy=v+223*(1-Math.cos(t));
        }
      }
      const alpha=Math.min(1,Math.max(0,(5-Math.hypot(dx,dy))*scale+0.5));
      if(alpha)return [...(p.active?selectedColor:inactiveColor),Math.round(alpha*255)];
    }
    return [0,0,0,0];
  });
}
module.exports=function indicators(files,prefix,width){
  for(const flat of [false,true]){
    for(const [name,angles] of Object.entries({h2:[[-3,4],[-4,3]],v2:[[-3,4],[-4,3]],v3:[[-5,2,7],[-7,0,7],[-7,-2,5]],h3:[[-5,2,7],[-7,0,7],[-7,-2,5]]})){
      angles.forEach((a,i)=>{
        const id=(flat?'f':'r')+name+i;
        files[prefix+'common/nav/'+id+'.png']=render(width,flat,name[0]==='v',a,i);
      });
    }
  }
};
