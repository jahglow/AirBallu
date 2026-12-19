const zlib=require('node:zlib');
function number(n){
  const b=Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}
function chunk(type,data){
  const body=Buffer.concat([Buffer.from(type),data]);
  let crc=-1;
  for(const byte of body){
    crc^=byte;
    for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  return Buffer.concat([number(data.length),body,number((~crc)>>>0)]);
}
module.exports=function png(width,height,pixel){
  const raw=Buffer.alloc((width*4+1)*height);
  let p=0;
  for(let y=0;y<height;y++){
    p++;
    for(let x=0;x<width;x++){
      raw.set(pixel(x,y),p);
      p+=4;
    }
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([number(width),number(height),Buffer.from([8,6,0,0,0])])),
    chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
};
