module.exports=function({html,css,js},name,scale,files,prefix){
  if(name!=='history')return {html,css,js};
  const png=require('./png.cjs');
  const px=n=>parseInt(scale(n+'px'),10);
  const step=px(14),width=24*step,height=px(62),radius=px(4),center=px(7.5),pad=px(5);
  const alpha=d=>Math.round(255*Math.max(0,Math.min(1,d+0.5)));
  const art=prefix+'common/';
  const bar=Math.floor(step*0.8),dot=px(3);
  for(const end of ['top','bottom']){
    files[art+'bar-'+end+'.png']=png(width,radius,(x,y)=>{
      const dx=Math.max(0,Math.abs(x%step+0.5-Math.round((step-bar)/2)-bar/2)-bar/2+radius);
      const dy=end==='top'?radius-y-0.5:y+0.5;
      return [28,28,30,alpha(Math.hypot(dx,dy)-radius)];
    });
  }
  files[art+'bar-dots.png']=png(width,2*dot,(x,y)=>{
    const d=Math.hypot(x%step+0.5-center,y+0.5-dot);
    return [127,127,132,alpha(dot-d)];
  });
  files[art+'bar-tip.png']=png(pad*2,pad*2,(x,y)=>{
    const d=Math.hypot(x+0.5-pad,y+0.5-pad);
    return [255,255,255,alpha(1.05-Math.abs(d-pad*0.68))];
  });
  const styles={
    combined:'width:390px; height:250px; background-color:var(--black); flex-direction:column; align-items:center; justify-content:space-between;',
    legend:'width:332px; height:43px; align-items:center; justify-content:space-between;',
    gas:'width:198px; height:38px; font-size:23px; color:var(--legacy-blue);',
    intakeLabel:'width:198px; height:38px; font-size:23px; color:var(--heat);',
    amount:'width:128px; height:43px; text-align:right; font-size:32px; color:var(--white);',
    detail:'width:390px; height:250px; border-radius:32px; background-color:var(--surface); flex-direction:column; align-items:center;',
    sample:'width:12px; height:12px; border-radius:6px; margin-right:6px;',
    place:'color:var(--secondary); font-size:19px; height:26px;',
    level:'width:39px; font-size:16px; text-align:right; color:var(--secondary);',
    grid:'width:322px; height:1px; left:4px; background-color:var(--legacy-grid);'
  };
  html=html.replace('class="place"','class="pmPlace"');
  css=css.replace(/^\.(\w+) \{ .* \}$/gm,(line,key)=>Object.hasOwn(styles,key)?'.'+key+' { '+scale(styles[key])+' }':line)
    .replace('.place {','.pmPlace {')
    .replace(/^\.(spark|strip) .*$/gm,'');
  css+='.strip { width:'+width+'px; height:'+(height+pad*2)+'px; }\n'
    +'.spark { width:'+width+'px; height:'+height+'px; top:'+pad+'px; }\n'
    +'.barTop { width:'+width+'px; height:'+radius+'px; top:'+pad+'px; }\n'
    +'.barBottom { width:'+width+'px; height:'+radius+'px; top:'+(pad+height-radius)+'px; }\n'
    +'.barDots { width:'+width+'px; height:'+(2*dot)+'px; top:'+(pad+height-2*dot)+'px; }\n'
    +'.barTip { width:'+(pad*2)+'px; height:'+(pad*2)+'px; }\n';
  js=js.replaceAll('"fillColor":"var(--legacy-track)"','"fillColor":"var(--legacy-bars)"')
    .replace('series: [],intakeBars: []','gasMarker:[],intakeMarker:[],series: [],intakeBars: []')
    .replace('this.series = []; this.intakeBars = [];','this.series = []; this.intakeBars = []; this.gasMarker=[]; this.intakeMarker=[];')
    .replace('this.series = bars(a.a.h,green,false); this.intakeBars = bars(a.b.h,amber,true);',`function marker(sets) {
            for (var i=23;i>=0;i--) {
                var value=sets[i%2].data[Math.floor(i/2)];
                if (value>0) return [{x:(i*${step}+${center-pad})+'px',y:Math.round((100-value)*${height-1}/100)+'px'}];
            }
            return [];
        }
        this.series = bars(a.a.h,'var(--legacy-blue)',false); this.intakeBars = bars(a.b.h,amber,true);
        this.gasMarker=marker(this.series); this.intakeMarker=marker(this.intakeBars);`);
  if(!js.includes('gasMarker:[]')||!js.includes('this.gasMarker=marker('))throw Error('Check GT history marker bindings');
  return {html,css,js};
};
