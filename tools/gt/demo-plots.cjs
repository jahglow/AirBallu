const png=require('./png.cjs');

module.exports=function plots(files,prefix,source){
  const clamp=n=>Math.min(1,Math.max(0,n));
  files[prefix+'common/demo/wash.png']=png(16,235,(_,y)=>{
    const a=clamp(y/233+0.29*clamp((y-67)/97)**1.5);
    return [0,0,0,Math.round(a*255)];
  });
  const series=source.slice(source.indexOf('function series('),source.indexOf('function answer('));
  return series;
};
