const path = require('node:path');
const sharp = require('sharp');

async function watchDeviceArt() {
  const src = path.resolve(__dirname, '../phone/app/src/main/res/drawable-nodpi');
  const dest = path.resolve(__dirname, '../watch/entry/src/main/js/MainAbility/common/art');
  for (const [phone, watch] of [['breezer', 'unit'], ['conditioner', 'conditioner']]) {
    await sharp(path.join(src, phone + '.png'))
      .resize(64, 64, {fit:'contain', background:{r:0,g:0,b:0,alpha:0}})
      .png({compressionLevel:9}).toFile(path.join(dest, watch + '.png'));
  }
}
module.exports = watchDeviceArt;
if (require.main === module) watchDeviceArt().catch(error => { console.error(error); process.exitCode = 1; });
