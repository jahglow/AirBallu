module.exports=function motion(name,html,css,js,gt,scale){
  function rules(file) {
    for(const rule of scale(gt(file)).trim().split('\n')){
      const selector=rule.split(' ')[0];
      const prev=css.split('\n').find(line=>line.startsWith(selector+' '));
      css=prev?css.replace(prev,rule):css+rule+'\n';
    }
  }
  if(name==='rooms'){
    rules('large-rooms.css');
    html=html.replace(/<div class="room" (.*?) for="{{rooms}}"([\s\S]*?)<div class="notice"/,`<list class="devices" if="{{info === ''}}">
                <list-item class="deviceRow" for="{{rooms}}">
                    <div class="room" $1$2</list-item>
            </list>
            <div class="notice"`);
    js=js.replace('size:roomFont(r[1],false)',"size:r[1].length<=9?'"+scale('29px')+"':roomFont(r[1],false)")
      .replace('this.category(!this.ac); this.updateView();',`this.category(!this.ac); this.updateView();
        this.motion=this.ac?'enterRight':'enterLeft';`);
  }
  if(name==='settings')rules('large-settings.css');
  const layer=name==='rooms'?'devicePage':'root';
  css=css.replace('.'+layer+' {','.'+layer+' { animation-duration:190ms; animation-timing-function:ease-out; animation-fill-mode:forwards;');
  css+=scale(gt('motion.css'));
  html=html.replace('class="'+layer+'"','class="'+layer+'" style="animation-name: {{motion}};"');
  js=js.replace('data:{screen:',"data:{motion:'',screen:")
    .replace("logStage('to ' + name);",`session.reverse=name==='rooms'||(name==='dial'&&pageName!=='rooms')||(name==='history'&&pageName==='settings');
    logStage('to ' + name);`)
    .replace('session = getApp().data;',`session = getApp().data;
    view.motion=session.reverse?'enterLeft':'enterRight';`);
  return {html,css,js};
};
