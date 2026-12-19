module.exports=function navigation({html,css,js},name,scale){
  const rooms=name==='rooms',history=name==='history',dial=name==='dial';
  const id=rooms?"(ac ? 'h21' : 'h20')":dial?"(ac ? 'h20' : 'h30')":history?"'h31'":"(ac ? 'h21' : 'h32')";
  const src=expr=>`{{'/common/nav/' + (flat ? 'f' : 'r') + ${expr} + '.png'}}`;
  const bounds=dial||name==='settings'?scale(`style="width: {{ac ? '52px' : '68px'}}; left: {{ac ? '207px' : '199px'}};"`):'';
  const visible=rooms?'if="{{both}}"':name==='settings'?'if="{{screen === 3}}"':'';
  const bottom=`<image class="position" ${bounds} ${visible} src="${src(id)}"></image>`;
  const side=history?`<image class="side" src="${src("(detail ? 'v21' : 'v20')")}"></image>`:'';
  html=html.replace(/<div class="dots"[^>]*>\s*(?:<div class="(?:active|dot)"[^>]*><\/div>\s*)+<\/div>/,'')
    .replace('__SIDE__',side);
  css=css.replace(/^\.(dots|dot|active) .*\n?/gm,'');
  css+=scale(`
.viewport { width:466px; height:466px; }
.position { left:${rooms?207:199}px; top:449px; width:${rooms?52:68}px; height:14px; }
`+(history?'.side { left:449px; top:207px; width:14px; height:52px; }\n':''));
  if(!dial)css=css.replaceAll('#080e16','#000000');
  if(rooms){
    const preview=direction=>`<div class="devicePage"><text class="groupHint">{{${direction}}}</text></div>`;
    const start=html.indexOf('<div class="devicePage">');
    const end=html.lastIndexOf('</div>',html.lastIndexOf('</div>')-1);
    if(start<0||end<=start)throw Error('Missing rooms swiper');
    html=html.slice(0,start).replace('class="rooms" on:swipe="swipe"','class="rooms"')+
      `<swiper class="groups" loop="false" index="{{panel}}" duration="210" on:change="switchGroup">
      ${preview("ac ? bLabel : ''")}
      ${html.slice(start,end)}
      ${preview("both && !ac ? sLabel : ''")}
      </swiper>`+html.slice(end);
    css+=scale(`.groups { width:466px; height:330px; background-color:#000000; }
.groupHint { width:340px; height:330px; color:#ffffff; font-size:32px; text-align:center; text-overflow:ellipsis; }
`);
    js=js.replace('data:{screen:',"data:{panel:1,screen:")
      .replace('    groupChanged: function(e) {',`    switchGroup: function(e) {
        if (e.index===1) return;
        this.panel=e.index;
        if (e.index===0) this.back();
        else if (this.both&&!this.ac) this.otherList();
        this.panel=1;
    },
    groupChanged: function(e) {`);
  } else {
    const landing=(field)=>`<div class="landing"><text class="near">{{${field}}}</text><text class="place">{{room}}</text></div>`;
    css+=scale(`
.panels { width:466px; height:466px; background-color:#000000; }
.landing { width:466px; height:466px; background-color:#000000; flex-direction:column; justify-content:center; align-items:center; }
.near { width:390px; height:58px; color:#ffffff; font-size:36px; text-align:center; }
.place { width:360px; height:46px; color:#bbbbbf; font-size:26px; text-align:center; text-overflow:ellipsis; }
`);
    html=html.replace(/ on:swipe="swipe"/g,'');
    html=`<swiper class="panels" index="{{panel}}" loop="false" duration="220" on:change="turn">
      ${landing('previous')}
      ${html}
      ${name==='settings'?'':landing('following')}
    </swiper>`;
    js=js.replace('data:{screen:',"data:{panel:1,previous:'',following:'',screen:")
      .replace('view.category(!!session.ac);',`view.category(!!session.ac);
    view.previous=${dial?"ru?'Устройства':'Devices'":history?"ru?'Управление':'Controls'":"view.ac?(ru?'Управление':'Controls'):(ru?'История':'History')"};
    view.following=${dial?"!view.ac?(ru?'История':'History'):(ru?'Настройки':'Settings')":"ru?'Настройки':'Settings'"};`)
      .replace('    swipe: function(e) {',`    turn: function(e) {
        if (e.index===1) return;
        if (this.screen===4||writing||draft||pendingChoice||(!active&&e.index!==0)) {
            this.panel=e.index;
            this.panel=1;
            if (this.screen===4&&e.index===0) this.back();
            return;
        }
        this.swipe({direction:e.index===0?'right':'left'});
    },
    swipe: function(e) {`)
      .replace("if (d.axis==='h') this.swipe({direction:e.globalX < d.x ? 'left' : 'right'});","if (d.axis==='h') return;")
      .replace("{ this.swipe(e); return; }","return;");
  }
  html=`<stack class="viewport">\n${html}\n${bottom}\n</stack>\n`;
  return {html,css,js};
};
