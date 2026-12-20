const fs=require('node:fs'),path=require('node:path');
const {inflateSync}=require('node:zlib');
const png=require('./png.cjs');

function round(source,name,width){
  const size=source.readUInt32BE(16),stride=1+4*size;
  if(size!==source.readUInt32BE(20)||source[24]!==8||source[25]!==6||source[28]!==0)
    throw Error('Expected square RGBA8 launcher PNG: '+name);
  const chunks=[];
  for(let offset=8;offset<source.length;){
    const length=source.readUInt32BE(offset);
    if(source.toString('ascii',offset+4,offset+8)==='IDAT')
      chunks.push(source.subarray(offset+8,offset+8+length));
    offset+=length+12;
  }
  const raw=inflateSync(Buffer.concat(chunks));
  if(raw.length!==stride*size)throw Error('Invalid launcher PNG: '+name);
  for(let y=0;y<size;y++)if(raw[y*stride]!==0)
    throw Error('Expected unfiltered launcher PNG from tools/launcher.cjs: '+name);
  const center=(width-1)/2;
  const wordmarkY=size*186/448;
  const step=size/(width*0.86);
  const radius=width*0.47;
  return png(width,width,(x,y)=>{
    const distance=Math.hypot(x-center,y-center);
    const alpha=Math.max(0,Math.min(1,radius+0.5-distance));
    if(!alpha)return [0,0,0,0];
    const sx=size/2+(x-width/2)*step,sy=wordmarkY+(y-width/2)*step;
    const rgb=[0,0,0];
    for(let row=Math.floor(sy);row<sy+step;row++){
      const dy=Math.min(row+1,sy+step)-Math.max(row,sy);
      for(let col=Math.floor(sx);col<sx+step;col++){
        const weight=dy*(Math.min(col+1,sx+step)-Math.max(col,sx))/(step*step);
        const offset=row<0||row>=size||col<0||col>=size?1:row*stride+1+4*col;
        for(let i=0;i<3;i++)rgb[i]+=weight*raw[offset+i];
      }
    }
    const ring=Math.min(1,Math.max(0,distance-radius+width*0.019));
    const pixel=[0,0,0,Math.round(255*alpha)];
    for(let i=0;i<3;i++){
      pixel[i]=Math.round(rgb[i]*(1-ring)+[146,215,95][i]*ring);
    }
    return pixel;
  });
}

module.exports=function launcher(files){
  const media='entry/src/main/resources/base/media/';
  const source=fs.readFileSync(path.join(__dirname,'../../watch',media,'icon.png'));
  files[media+'icon.png']=round(source,'icon.png',104);
  files[media+'icon_small.png']=round(source,'icon.png',41);
};
