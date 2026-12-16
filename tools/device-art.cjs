// The dashboard's SVG symbols are also the source for native Android lists.
// Run "node tools/device-art.cjs" after editing the symbols or their gradients.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

async function deviceArt() {
  const page = fs.readFileSync(path.join(__dirname, 'mobile/page.html'), 'utf8');
  const gradients = page.match(/<linearGradient\b[\s\S]*?<\/linearGradient>/g).join('');
  const dir = path.join(__dirname, '../phone/app/src/main/res/drawable-nodpi');
  fs.mkdirSync(dir, {recursive:true});
  for (const [id, file] of [['asp', 'breezer'], ['split', 'conditioner']]) {
    const symbol = page.match(new RegExp('<symbol id="' + id + '" viewBox="([^"]+)">([\\s\\S]*?)</symbol>'));
    if (!symbol) throw new Error('Missing product illustration #' + id);
    const [, viewBox, body] = symbol;
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + viewBox +
      '"><defs>' + gradients + '</defs>' + body + '</svg>';
    // The largest native ImageView is 51 dp wide. Preserve aspect ratio at xxxhdpi.
    await sharp(Buffer.from(svg), {density: 288}).resize({width: 51 * 4})
      .png({compressionLevel:9}).toFile(path.join(dir, file + '.png'));
  }
}
module.exports = deviceArt;
if (require.main === module) deviceArt().catch(error => { console.error(error); process.exitCode = 1; });
