module.exports=function fit(files,prefix) {
  const page=name=>prefix+'pages/'+name+'/'+name+'.';
  const app=prefix+'app.js';
  if(!files[app].includes('flat:null'))throw Error('Missing GT screen shape cache');
  files[app]=files[app].replace('flat:null','flat:true');
  const styles={
    viewport:{height:480},root:{height:480},panels:{height:480},landing:{height:480},
    position:{top:456},flatRail:{top:174},exitEdge:{height:480},
    rooms:{height:480,'padding-top':16},titleRow:{width:350,height:48},
    titles:{width:202,height:48},heading:{width:202,height:48,'font-size':23},
    qrKey:{width:96,height:46,'border-radius':23,'font-size':21},
    refreshKey:{width:124,height:46,'border-radius':23,'font-size':20},
    groups:{height:384},devicePage:{height:384},devices:{height:384},notice:{height:384},
    deviceRow:{height:128},room:{width:372,height:118,'border-radius':38},
    roomInfo:{width:195},unit:{width:68,height:68},degrees:{width:68},
    settings:{height:480},menu:{height:351},menuRow:{height:117},
    action:{width:372,height:107,'border-radius':35},actionName:{width:197,'font-size':24},
    icon:{width:48,height:48},mark:{width:89,'font-size':21},
    filterRow:{width:372,height:107},life:{width:246,'margin-left':20},
    lifeTitle:{width:246},remaining:{width:246},reset:{width:56,height:56,'border-radius':28,'margin-left':35},
    cancelReset:{'margin-top':45},confirmReset:{'margin-top':16},
    dial:{height:480},fanArc:{height:480,'center-y':240},heatArc:{height:480,'center-y':240},
    face:{height:480,'padding-top':34},countdown:{top:10},
    numbers:{height:268},column:{height:257},rule:{height:230},
    reading:{height:73},divider:{'margin-top':29,'margin-bottom':15},
    flowButton:{top:207},powerKey:{top:139},powerSpace:{height:100},
    inspect:{height:264},readHalf:{height:264},readMiddle:{height:264},readForward:{height:264},
    touch:{top:264,height:216},half:{height:216},edgeControl:{height:216},tempHalf:{height:216},
    stat:{top:16,height:60},plotSub:{top:76,height:40},
    wash:{height:484},cap:{top:120,height:220},plot:{top:138,height:184},curve:{top:138,height:184},
    hours:{top:324,height:38,'font-size':19},
    keys:{top:369,height:73,width:324,left:42},range:{top:367,height:76,'font-size':34},
    indoor:{width:108,height:73,'font-size':22},outside:{width:108,height:73,'font-size':22},
    coarse:{width:108,height:73,'font-size':22},plotSide:{top:210},side:{top:217},
    qrLayer:{height:480},companion:{height:480,'padding-top':50},
    content:{height:480,'padding-top':20},title:{height:60,'font-size':27},
    paper:{width:264,height:264},code:{width:224,height:224},trial:{width:180,height:72,'border-radius':36,'font-size':28},
    options:{width:272,height:72,'margin-top':4},retryPhone:{width:72,height:72,'border-radius':36},arrows:{width:40,height:40}
  };
  function adapt(css,name){
    return css.replace(/^\.(\w+) \{[^}]+\}/gm,(rule,cls)=>{
      const props=name==='index'&&cls==='status'?{height:48,'font-size':21}:styles[cls];
      if(!props)return rule;
      return rule.replace(/([\w-]+):\d+px/g,(value,key)=>Object.hasOwn(props,key)?key+':'+props[key]+'px':value);
    });
  }
  for(const name of ['index','companion','rooms','dial','climate','history','settings']){
    const key=page(name);
    if(!files[key+'css'])continue;
    let css=files[key+'css'];
    if(name==='index'||name==='companion'){
      css=css.replace(/^\.(?:start|companion) \{[^}]*\}/,rule=>rule.replace('height:408px;','height:480px;')
        .replace(/ (?:padding-top|justify-content):[^;]+;/g,'').replace(' }',' justify-content:center; }'));
    }else if(!css.includes('.viewport { width:408px; height:408px;')){
      throw Error('Expected FIT base layout for '+name);
    }
    files[key+'css']=adapt(css,name);
    files[key+'hml']=files[key+'hml'].replace('137+rail*','174+rail*');
    files[key+'js']=files[key+'js'].replace('flat:false','flat:true').replace("navShape:'r'","navShape:'f'")
      .replace('railDistance=(last*110)','railDistance=(last*128)').replace('railDistance=(last*99)','railDistance=(last*117)')
      .replace(/d\.y < (\d+)/,(_,y)=>'d.y < '+(Number(y)+36));
  }
  return files;
};
