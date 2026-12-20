module.exports=function motion(name,html,css,js,gt,scale,lists){
  const list=name==='rooms'?lists.devices:lists.settings;
  function rules(file) {
    for(const rule of scale(gt(file)).replace(/__(contentWidth|rowHeight|headerHeight|viewportHeight)__/g,(_,key)=>list[key]+'px').trim().split('\n')){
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
    js=js.replace('size:roomFont(r[1],false)',"size:r[1].length<=9?'"+scale('29px')+"':roomFont(r[1],false)");
  }
  if(name==='settings')rules('large-settings.css');
  return {html,css,js};
};
