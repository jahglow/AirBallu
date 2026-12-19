// Produce the platform launcher sizes from the same full-bleed artwork.
// The Android adaptive layer is 108 dp, of which the center 72 dp is visible.
const sharp = require('sharp'), path = require('node:path');
async function launcher() {
  const root=path.resolve(__dirname,'..');
  const icon=await sharp(path.join(root,'art/airballu.png')).resize(1254)
    .composite([{input:path.join(root,'art/gauges.svg')}]).png().toBuffer();
  const source=sharp(icon);
  await source.clone().resize(448).png({palette:true,colours:256,dither:0})
    .toFile(path.join(root,'art/launcher.png'));
  const foreground=path.join(root,'phone/app/src/main/res/drawable-nodpi/balloon.png');
  await source.clone().resize(288,288)
    .extend({left:72,right:72,top:72,bottom:72,extendWith:'copy'})
    .png({palette:true,colours:128,dither:0}).toFile(foreground);
  await watchIcons(source,root);
}
async function watchIcons(source,root) {
  const media=path.join(root,'watch/entry/src/main/resources/base/media');
  for(const [name,size] of [['icon',114],['icon_small',41]])
    await source.clone().resize(size,size).ensureAlpha().png({palette:false})
      .toFile(path.join(media,name+'.png'));
}
module.exports=launcher;
module.exports.watchIcons=watchIcons;
if(require.main===module)launcher().catch(e=>{console.error(e);process.exit(1)});
