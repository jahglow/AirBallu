// Original, small bitmap resources for ACE Lite. Rebuild only after editing, with Node and sharp.
const sharp = require('sharp'), path = require('path'), fs = require('fs');
const res = path.resolve(__dirname,'../watch/entry/src/main');
const dir = res+'/js/MainAbility/common/art';
fs.mkdirSync(dir,{recursive:true});
const mint='#58edd1', golden='#ffb66c';
async function png(file,w,h,body,view='0 0 '+w+' '+h) {
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+w*3+'" height="'+h*3+'" viewBox="'+view+'">'+body+'</svg>';
  await sharp(Buffer.from(svg)).resize(w,h).png().toFile(file+'.png');
}
async function make() {
 await png(dir+'/unit',64,64,`
 <defs>
 <linearGradient id="top" x1="0" x2="0.8" y1="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#d5e0e6"/></linearGradient>
 <linearGradient id="bottom"><stop stop-color="#c5d3d9"/><stop offset="1" stop-color="#92a5af"/></linearGradient>
 </defs>
 <path d="M14 8Q18 2 50 5Q57 6 55 15L54 53Q53 59 45 60Z" fill="#9aafb9"/>
 <path d="M11 12Q12 6 46 5Q52 5 50 11Q46 28 48 53Q49 61 43 60L15 53Q11 52 11 48Q9 30 11 12" fill="url(#top)"/>
 <path d="M10.5 36L47.5 41L48 55Q48 61 43 60L15 53Q11 52 11 48Z" fill="url(#bottom)"/>
 <path d="M28 10L35 10L34 17L27 17Z" fill="#293942"/><circle cx="31" cy="14" r="1.5" fill="#c6fc49"/>
 <circle cx="51" cy="48" r="1.5" fill="#627887"/>`);
 await png(dir+'/conditioner',64,64,`
 <defs><linearGradient id="ac" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#b3c5d3"/></linearGradient></defs>
 <rect x="2" y="12" width="60" height="29" rx="7" fill="url(#ac)"/>
 <path d="M7 36H57L55 41H9Z" fill="#546d7c"/><path d="M9 39H55" stroke="#92b1bf"/>
 <rect x="48" y="21" width="8" height="3" rx="1.5" fill="#268c87"/>
 <path d="M19 46q0 6-5 9M32 46v10M45 46q0 6 5 9" stroke="#58edd1" stroke-width="2.8" stroke-linecap="round" fill="none"/>`);
 await require('./device-art.cjs')();
 const icons={
  manual:'<path d="M5 26V6l11 15L27 6v20"/>',
  swingBoth:'<path d="M16 3V29M11 8L16 3L21 8M11 24L16 29L21 24M3 16H29M8 11L3 16L8 21M24 11L29 16L24 21"/>',
  quiet:'<path d="M3 11H9L16 5V27L9 21H3ZM22 12L30 20M30 12L22 20"/>',
  shield:'<path d="M16 2Q21 6 28 6V14Q28 24 16 30Q4 24 4 14V6Q11 6 16 2ZM10 15L14 19L22 11"/>',
  snow:Array.from({length:6},(_,n)=>'<path transform="rotate('+n*60+' 16 16)" d="M16 16V2M12 5L16 9L20 5"/>').join(''),
  dry:'<path d="M16 2Q26 14 26 19A10 10 0 0 1 6 19Q6 14 16 2ZM11 19Q11 23 15 24"/>',
  sound:'<path d="M3 11H9L16 5V27L9 21H3ZM21 11Q26 16 21 21M25 7Q34 16 25 25"/>',
  swingH:'<path d="M4 5H28V11H4ZM16 12V28M9 16L4 22L9 28M23 16L28 22L23 28"/>',
  swingV:'<path d="M4 6V26H10V6ZM11 16H28M16 10L22 4L28 10M16 22L22 28L28 22"/>',
  leaf:'<path d="M27 4C24 7 11 3 6 14C2 24 12 30 20 25C27 21 28 11 27 4ZM4 29L20 13"/>',
  clean:'<path d="M14 5Q15 16 25 17Q15 18 14 29Q13 18 3 17Q13 16 14 5ZM25 2V10M21 6H29"/>',
  fan:'<circle cx="16" cy="16" r="2.5"/>'+[0,90,180,270].map(a=>'<path transform="rotate('+a+' 16 16)" d="M12 12Q6 10 8 6Q10 2 16 3Q20 4 17 10L16 11"/>').join(''),
  heat:'<path d="M13 18V6a3 3 0 0 1 6 0v12a6 6 0 1 1-6 0ZM16 12V23 M23 8H26M23 13H25"/><circle cx="16" cy="23" r="1.5"/>',
  moon:'<path d="M16 3A13 13 0 1 0 29 17A11 11 0 0 1 16 3Z"/>',
  power:'<path d="M16 3V16M10 7a11.5 11.5 0 1 0 12 0"/>',
  auto:'<path d="M5 13A11.5 11.5 0 0 1 25.8 10M26 5V10H21 M27 19A11.5 11.5 0 0 1 6.2 22M6 27V22H11 M12 20L16 11L20 20M13.5 17H18.5"/>',
  autoWind:'<path d="M10.8 14L16 2.5L21.2 14M12.5 10.5H19.5 M3 20H26a3 3 0 1 0-2.7-4.4 M5 25H16a3 3 0 1 1-3 3"/>',
  autoOnly:'<path d="M8 25L16 6L24 25M11 19H21"/>',
  display:'<rect x="3" y="5" width="26" height="19" rx="4"/><path d="M11 28H21M9 10H16M9 15H13"/>',
  recirc:'<path d="M4.6 14A11.6 11.6 0 0 1 25.8 9.8L26.8 11 M27 4.8V11H20.8 M27.4 18A11.6 11.6 0 0 1 6.2 22.2L5.2 21 M5 27.2V21H11.2"/>',
  turbo:'<path d="M9 17Q15 4 28 4Q28 17 15 23Z M10 15L4 14L9 9L14 10 M17 22L18 28L23 23L22 18 M5 23L2 26M10 26L7 29"/><circle cx="20" cy="12" r="2.5"/>',
  wind:'<path d="M3 11H17a4 4 0 1 0-4-4M2 16H25a4 4 0 1 0-4-4M4 21H17a4 4 0 1 1-4 4"/>',
  music:'<path d="M11 22V7L26 4V19M11 12L26 9"/><ellipse cx="7" cy="23" rx="4" ry="3"/><ellipse cx="22" cy="20" rx="4" ry="3"/>',
  sun:'<circle cx="16" cy="16" r="6"/>'+Array.from({length:8},(_,n)=>'<path transform="rotate('+n*45+' 16 16)" d="M16 2V6"/>').join('')
 };
 for(let [k,d] of Object.entries(icons)) {
   const size=['auto','autoWind','autoOnly','recirc','wind'].includes(k)?46:40;
   await png(dir+'/'+k,size,size,'<g fill="none" stroke="'+(k==='heat'?golden:mint)+'" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">'+d+'</g>','0 0 32 32');
 }
 for(const icon of ['fan','manual','wind','recirc','auto','autoWind','autoOnly','moon','turbo','music',
   'snow','sun','dry','swingBoth','swingH','swingV','leaf','shield','quiet']){
   fs.copyFileSync(dir+'/'+icon+'.png',path.resolve(__dirname,'../phone/app/src/main/res/drawable-nodpi/'+icon.toLowerCase()+'.png'));
 }
 await png(res+'/resources/base/media/icon',100,100,'<circle cx="50" cy="50" r="50" fill="#0B1421"/><path d="M43 14 A37 37 0 0 0 43 86" stroke="'+mint+'" stroke-width="10" stroke-linecap="round" fill="none"/><path d="M57 14 A37 37 0 0 1 57 86" stroke="'+golden+'" stroke-width="10" stroke-linecap="round" fill="none"/><circle cx="50" cy="50" r="10" fill="white"/>');
}
make().catch(e=>{console.error(e);process.exit(1)});
