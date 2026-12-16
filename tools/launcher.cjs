// Produce the platform launcher sizes from the same full-bleed artwork.
// The Android adaptive layer is 108 dp, of which the center 72 dp is visible.
const sharp = require('sharp'), path = require('node:path');
async function launcher() {
  const root=path.resolve(__dirname,'..'), source=sharp(path.join(root,'art/airballu.png'));
  const foreground=path.join(root,'phone/app/src/main/res/drawable-nodpi/balloon.png');
  await source.clone().resize(288,288)
    .extend({left:72,right:72,top:72,bottom:72,extendWith:'copy'})
    .png({palette:true,colours:128,dither:0}).toFile(foreground);
  await source.resize(100,100).png({palette:true,colours:128,dither:0})
    .toFile(path.join(root,'watch/entry/src/main/resources/base/media/icon.png'));
}
module.exports=launcher;
if(require.main===module)launcher().catch(e=>{console.error(e);process.exit(1)});
