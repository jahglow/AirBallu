module.exports = function round(css,hml,js,width) {
  if (![390,408,454,466].includes(width)) throw Error('Unsupported round size');
  const scale = n => Math.max(1,Math.round(Number(n)*width/466));
  const pixels = text => text.replace(/(\d+)px/g,(_,n)=>scale(n)+'px');
  css = pixels(css.split('@media')[0]);
  hml = pixels(hml);
  js = pixels(js);
  for (const [source,target] of [
    ['Math.min(22,Math.floor(109 /','Math.min('+scale(22)+',Math.floor('+scale(109)+' /'],
    ['x = 4 + start * 14','x = '+scale(4)+' + Math.round(start * 14 * '+width+' / 466)'],
    ["x:(x - 4) + 'px',y:(103 - data[0]) + 'px'","x:(x - "+scale(4)+") + 'px',y:Math.round((103 - data[0]) * "+width+" / 466) + 'px'"],
    ["width:(14 * n + 1) + 'px'","width:(Math.round(14 * n * "+width+" / 466) + 1) + 'px'"],
    ['Math.abs(dy)) >= 12','Math.abs(dy)) >= '+scale(12)],
    ["drag.key==='s' ? 34 : 18","drag.key==='s' ? "+scale(34)+' : '+scale(18)],
    ['d.y < 235','d.y < '+scale(235)]
  ]) {
    if (js.split(source).length !== 2) throw Error('Check round layout near '+source);
    js = js.replace(source,target);
  }
  return {css,hml,js};
};
