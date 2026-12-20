const fs=require('node:fs'),path=require('node:path');
module.exports=function deck(files,prefix,list,paired=false){
  const rail=list.rail;
  const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
  const key=(name,ext)=>prefix+'pages/'+name+'/'+name+'.'+ext;
  const page=(name,ext)=>files[key(name,ext)];
  const width=parseInt(page('dial','css').match(/\.root \{ width:(\d+)/)[1]);
  const scale=s=>s.replace(/(\d+)px/g,(_,n)=>Math.round(n*width/466)+'px');
  function between(source,start,end){
    const from=source.indexOf(start),to=source.indexOf(end,from+start.length);
    if(from<0||to<0)throw Error('Missing deck fragment '+start+' to '+end);
    return source.slice(from,to);
  }
  const main=name=>between(page(name,'hml'),'<div class="root">','\n</div>\n')+'\n</div>';
  const dial=main('dial').replace('<div class="root">',`<div class="root" style="border-radius: {{flat?'0px':'${Math.round(width/2)}px'}};">`).replace('screen === 1','ac || screen < 3')
    .replace('<div class="touch">',`<div class="inspect" on:touchstart="inspectStart" on:touchend="inspectEnd">
              <div class="readHalf" grab:swipe="inspectSwipe" on:click="dialTap"></div>
              <div class="readMiddle" on:swipe="inspectSwipe" on:click="dialTap"></div>
              <div class="readForward" on:swipe="inspectSwipe" on:click="dialTap"></div>
            </div>
            <div class="touch">`)
    .replace('<div class="half"', '<div class="edgeControl" on:click="dialTap" grab:swipe="leftSwipe" on:touchstart="leftStart" on:touchmove="move" on:touchend="finish"></div><div class="half"')
    .replace('<div class="half" on:click="particleChart"', '<div class="tempHalf" on:click="particleChart"')
    .replace(/on:click="(?:airChart|particleChart)" on:swipe="(left|right)Swipe"/g,'on:click="dialTap" on:swipe="$1Swipe"');
  const settings=main('settings').replace('class="root"','class="panels"').replace('screen === 3','screen !== 4 && (ac || screen !== 1)')
    .replace(/<text class="message".*<\/text>/,'')
    .replace(/<list class="menu">[\s\S]*?<\/list>/,'__rows__')
    .replace(/(<text class="back".*?<\/text>\s*<text class="status".*?<\/text>)\s*__rows__/,
      '<list class="menu" '+list.events+(rail?rail.events:'')+'>\n            <list-item class="menuHeader">$1</list-item>\n            __rows__\n        </list>');
  const plots=require('./demo-plots.cjs')(files,prefix,read('demo.js'));
  const charts=require('./plot-pages.cjs')(scale);
  const history=charts.html;
  const dot=page('dial','hml').match(/<image class="position" .*/)[0].replace("(ac ? 'h20' : 'h30')","(ac ? 'h2' : 'h3') + panel");
  const layout=`<stack class="viewport">
  <swiper class="panels" index="{{panel}}" loop="false" duration="210" on:change="panelChanged">
    ${dial}
    ${history}
    ${settings}
  </swiper>
  ${rail?rail.html:''}
  ${dot}
</stack>\n`;
  const allStyles=['dial','settings'].map(name=>page(name,'css')).join('\n');
  const styles=html=>{
    const used=new Set();
  return allStyles.split('\n').filter(line=>{
    const cls=line.match(/^\.(\w+)/)?.[1];
    if(!cls||used.has(cls)||!html.includes('"'+cls+'"'))return false;
    used.add(cls);
    return true;
  }).join('\n').replace(/\.pmGraph \{.*\}/,scale('.pmGraph { width:336px; height:116px; }'))+'\n';
  };
  const d=page('dial','js'),h=page('history','js'),s=page('settings','js');
  const data=src=>between(src,'data:{','},\n    onInit');
  const methods=(src,start,end)=>between(src,start+': function(',end+': function(');
  const vars=data(d).replace(',breezer:true','').replace("panel:1,previous:'',following:'',","panel:0,")+','+
    "chartIndex:0,revision:"+(paired?0:1)+",co2Range:'',intakeRange:'',lastIntake:'',p1:'',p2:'',p3:'',hours:'',chartSource:'',caption3:''"+
    ','+data(s).slice(data(s).indexOf('actions:')).replace("empty:'',",'');
  const demoSource=between(read('demo.js'),'function split(', 'function series(')+read('demo-device.js');
  const offline=demoSource+`
function disconnectPair(){clearTimeout(limit);writing=false;}
function schedulePair(){}
function dropPairRead(){}
function readSeries(i){return demoSeries(i);}
function connectPair(view){connectDemo(view);}
function requestPair(view,q){requestDemo(view,q);}
`;
  const sections={
    legacy:paired?'':read('offline-history.js').split('    legend:function')[0],
    plots:paired?read('history-update.js'):
      read('offline-history.js').slice(read('offline-history.js').indexOf('    legend:function'))+
      read('chart-data.js').replace('id,revision,readSeries,bounds','id').replace('!revision','!this.revision'),
    connect:paired?'var view=this;limit=setTimeout(function(){if(active)connectPair(view);},40);':'connectPair(this);',
    settings:rail?read('settings-model.js').replace('view.menuRows=rows;', 'view.menuRows=rows;view.railStopped(0,0);'):read('settings-model.js'),
    hints:list.runtime+(rail?rail.runtime:''),hintfields:list.fields+(rail?rail.fields:''),
    railmethods:rail?rail.methods:'',resetrail:rail?'this.rail=0;':'',fields:vars.slice(6),
    source:paired?"import link from '../../common/link.js';\n"+read('paired.js'):offline,
    trace:paired?"if(session.trial)log(name,'demo');":"log(name,'demo');",
    reply:paired?"if(session.trial&&online&&writable)log(name,'ready');":"log(name,'reply');",
    helpers:between(s,'var ru;','var active = false').replace('function() { countdown(view); }','function() { turboTimer=null; countdown(view); }').replace('clearTimeout(turboTimer);','if(turboTimer)clearTimeout(turboTimer);'),
    language:between(d,'modes=(ru?', 'errors={')+between(d,'flowNames=(ru?', '\n        }')+between(d,'this.caption0=', 'beginPage(this);')+between(h,'this.caption3=', 'beginPage(this);')+between(s,'this.caption4=', 'beginPage(this);'),
    dial:between(d,'var c = current;','\n    },'),
    controls:methods(d,'numbers','dropRead')+methods(d,'power','airChart')+methods(s,'melody','defer')+d.slice(d.indexOf('defer: function('),d.lastIndexOf('};')),

  };
  const code=read('deck.js').replace(/__([a-z]+)__/g,(_,name)=>sections[name])
    .replace(/if \(!drag.axis&&Math.max[\s\S]*?if \(drag.axis!=='v'\) return;/, `drag.dx=dx;drag.dy=dy;
        if(!drag.axis){
            if(typeof e.steps==='number'||Math.abs(dy)>=(drag.key==='s'?12:8)&&Math.abs(dy)*1.4>=Math.abs(dx))drag.axis='v';
            else if(Math.abs(dx)>=${Math.round(width*0.18)}&&Math.abs(dx)>Math.abs(dy)*1.4)drag.axis='h';
        }
        if(drag.axis!=='v')return;`)
    .replace("Math.round(dy / (drag.key==='s' ? 34 : 18))","(dy<0?-1:1)*Math.max(Math.abs(dy)>=8&&drag.key==='t'?1:0,Math.round(Math.abs(dy)/(drag.key==='s'?34:18)))")
    .replace("if (e.direction==='right'||e.direction==='left') return;", "if(e.direction==='right'||e.direction==='left')return;")
    .replace("if (drag&&drag.axis==='v') return;", "if (drag) return;")
    .replace("dx>=84","dx>="+Math.round(width*0.18))
    .replace("if (d.axis==='h') return;", `if(d.axis==='h'){
            if(Math.abs(d.dx)>=${Math.round(width*0.18)}&&Math.abs(d.dx)>Math.abs(d.dy)*1.4){
                if(d.dx>0)this.exitDial({direction:'right'});
            }
            return;
        }`)
    .replace("else if (!d.axis&&d.y <", "else if (!d.axis&&Math.abs(d.dx||0)<12&&d.y <");

  files[key('rooms','js')]=page('rooms','js').replace("go('dial');","go(this.ac?'climate':'dial');");
  for(const name of ['dial','climate']){
    const ac=name==='climate';
    const ticks=require('../watch-ui/arc-scale.cjs')(width,list.display.height,ac,files,prefix);
    let html=layout.replace('<div class="face">',ticks.html+'<div class="face">');
    let js=code.replace('__ARC__',ticks.runtime).replace('__MID__',String(width/2))
      .replace('__SPLIT__',String(list.display.height===480?264:Math.round(width*260/466))).replace('this.ac=!!session.ac;','')
      .replace('flat:false,ac:false','flat:false,ac:'+ac)
      .replace(/\b(?:this|view)\.ac\b/g,String(ac))
      .replace('return ac ? acOptions(r[2]) : options(r);',ac?'return acOptions(r[2]);':'return options(r);');
    if(rail&&!ac)js=js.replace('this.screen = 3; this.ask(q);','this.screen = 3; this.rail=0; this.ask(q);');
    if(!ac&&!paired)js=plots+'\n'+js;
    if(ac){
      html=html.replace(history,'').replace(/<text [^>]+if="{{breezer}}".*?<\/text>/g,'')
        .replace(/<div class="tempSlide" if="{{tempPage === 0}}">[\s\S]*?<\/div>\s*<\/div>/,'')
        .replace(/<div class="settings" if="{{screen === 4}}">[\s\S]*?<\/div>/,'')
        .replace(/ if="{{(?:ac|ac \|\| screen < 3|screen !== 4 && \(ac \|\| screen !== 1\)|tempPage === 1|\$item.normal)}}"/g,'')
        .replace('<text class="countdown">{{countdown}}</text>','');
      js=js.replace('countdown(this);','').replace('clearTimeout(turboTimer);','').replace("countdown:'',",'')
        .replace(/melody: function\(\)[\s\S]*?act: function\(action\)/,'act: function(action)')
        .replace("if (action.key==='l') { this.melody(); return; }",'')
        .replace(/    (?:history|legend):function[\s\S]*?    chart:function/,'    chart:function').replace(/,resetName:'',[^}]+(?=\},\n    onInit)/,'').replace(/chartIndex:0,[\s\S]*?actions:\[\]/,'actions:[]')
        .replace(/    chart:function\(index\)[\s\S]*?    turn:function/,'    chart:function(){},\n    turn:function')
        .replace(/\s*this.caption(?:[3-9]|10)=.*?;/g,'').replace(/resetAsk: function[\s\S]*?defer: function/,'defer: function');
    }else{
      html=html.replace(' if="{{!ac}}"','').replaceAll(' if="{{breezer}}"','')
        .replace(' if="{{ac || screen < 3}}"',' if="{{screen < 3}}"').replace('screen !== 4 && (ac || screen !== 1)','screen !== 4 && (screen !== 1 || actionCount > 0)')
        .replace(/<div class="powerKey"[\s\S]*?<\/div>/,'').replace(/<div class="powerSpace".*?<\/div>/,'');
      html=html.replace('class="flowGlyph"', 'class="flowGlyph" style="opacity: {{flowAlpha}};"');
      js=js.replace("powerText:'',powerFill:'',",'flowAlpha:1,').replace(/power: function\(\)[\s\S]*?cycle: function/,'cycle: function')
        .replace('this.showFlow = false ? c[2] >= 0 : c[2] > 0;',`this.showFlow = c[2] >= 0;
        this.flowAlpha = c[2]===0&&(!writable||c[14]!==1||writing) ? 0.35 : 1;`)
        .replace('this.flowIcon = art + glyph', "this.flowIcon = art + (c[2]===0?'power':glyph)")
        .replace('var damper = current[7] >= 0;',`if(current[2]===0){
            if(current[14]===1&&!pendingChoice)this.ask({op:'set',d:selected,k:'p',old:0,x:1});
            return;
        }
        var damper = current[7] >= 0;`);
    }
    if(!ac){
      html=html.replace('; font-size: {{speedFont}};',';')
        .replace(/<div class="tempSlide" if="{{tempPage === 1}}">[\s\S]*?<\/div>\s*<\/div>/,'')
        .replace(' if="{{tempPage === 0}}"','')
        .replace('{{tempColor}}',"{{tempPage ? 'var(--heat)' : tempColor}}")
        .replace('{{temperature}}','{{tempPage ? target : temperature}}')
        .replace('{{caption1}}','{{tempPage ? label(2) : label(1)}}');
      js=js.replace(/if \(r\.length < 9\) \{[^}]*acModes[^}]*\}/,'')
        .replace(/acModes=\(ru\?[^;]+;/,'')
        .replace("speedFont:'72px',",'')
        .replace(/this\.speedFont = false&&s===0 [^;]*;/,'');
    }
    if(ac){
      js=js.replace('speedFont:', 'fanOnly:false,speedFont:')
        .replace('this.left = s > 0 ? Math.round(s * 100 / 3) : 0;',`this.fanOnly=(current[2]||current[5])===5;
            this.left=s>0?this.fanOnly?(s-1)*50:Math.round(s*100/3):0;`);
    }else js=js.replace('Math.round(Math.min(9,s) * 100 / 9)','Math.round((Math.min(9,s)-1)*100/8)');
    js=js.replace('actions:[]',ac?'menuRows:[],actionCount:0':'menuRows:[],filterRows:[],actionCount:0');
    html=html.replace('__rows__',require('../watch-ui/settings-rows.cjs')(ac));
    html=html.replace(/style="width: {{ac \? '(\d+px)' : '(\d+px)'}}; left: {{ac \? '(\d+px)' : '(\d+px)'}};"/, ac?'style="width: $1; left: $3;"':'style="width: $2; left: $4;"')
      .replace("(ac ? 'h2' : 'h3')",ac?"'h2'":"'h3'");
    html=html.replace(/(<image class="position" style=")/,'$1opacity: {{hints ? 1 : 0}}; ');
    if(paired){
      js=js.replaceAll('if(!active||this.panel||draft','if(writing||!active||this.panel||draft')
        .replace("refresh:function(){this.ask({op:'get'});}","refresh:function(){if(online)this.ask({op:'get',j:2});else connectPair(this);}")
        .replace('this.panel=e.index;this.panel=this.ac?1:2;', 'this.panel=e.index;this.panel=this.ac?1:2;this.refresh();');
    }
    const labels=[];
    js=js.replace(/this\.caption(\d+)=ru\?("[^"]+"):("[^"]+");/g,(_,n,russian,english)=>{
      labels.push('case '+n+':return ru?'+russian+':'+english+';');
      return '';
    }).replace(/,caption\d+:''/g,'').replace("onInit:function(){log('dial','init');}",`onInit:function(){ru=this.$t('strings.lang')!=='en';log('dial','init');},
    label:function(n){switch(n){${labels.join('')}}}`);
    html=html.replace(/{{caption(\d+)}}/g,'{{label($1)}}');
    js=js.replace('normal:true,filter:false,opacity:1,',ac?'opacity:1,':'')
      .replace(/,ink: active \? green : '[^']+'/, '')
      .replace('normal:false,filter:true','filter:true');
    if(!ac)js=js.replace(/^var (?:acIcons|acMarks|acOrder) = .*?;$/gm,'');
    files[key(name,'js')]=js.replace("flowIcon: '',flowBorder: ''","flowIcon: '/common/art/auto.png',flowBorder: 'var(--outline)'").replaceAll('Auto display off','Auto display\\noff').replaceAll('Intake volume','Intake\\nvolume').replaceAll('Объём притока','Объём\\nпритока').replaceAll('Ночная скорость','Ночная\\nскорость').replaceAll('Автооткл. дисплея','Автооткл.\\nдисплея').replaceAll('Защита от грибка','Защита от\\nгрибка').replaceAll('Подсветка дисплея','Подсветка\\nдисплея');
    files[key(name,'hml')]=html;
    files[key(name,'css')]=styles(html)
      .replace(/^\.touch .*$/m,scale('.touch { width:466px; height:206px; top:260px; flex-direction:row; }'))
      .replace(/^\.half .*$/m,scale('.edgeControl { width:116px; height:206px; }\n.half { width:117px; height:206px; }\n.tempHalf { width:233px; height:206px; }'))+
      scale('.inspect { width:466px; height:260px; flex-direction:row; }\n.readHalf { width:94px; height:260px; }\n.readMiddle { width:139px; height:260px; }\n.readForward { width:233px; height:260px; }\n')+ticks.css+(rail?rail.css:'')+(ac?'':charts.css);
  }
  for(const name of ['history','settings'])for(const ext of ['js','hml','css'])delete files[key(name,ext)];
  for(const file of Object.keys(files)){
    if(file.startsWith(prefix+'common/')&&/\/(bar-(top|bottom|dots|tip)|nav\/[fr]v2[01])\.png$/.test(file))delete files[file];
  }
  const config='entry/src/main/config.json';
  const cfg=JSON.parse(files[config]);
  cfg.module.js[0].pages=['index','rooms','dial','climate','companion'].map(n=>'pages/'+n+'/'+n);
  files[config]=JSON.stringify(cfg,null,2)+'\n';
};
