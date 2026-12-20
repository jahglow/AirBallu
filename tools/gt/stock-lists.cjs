module.exports=function({html,css,js},name,scale){
  if(name==='rooms'){
    css=css.replace(/^\.(notice|message|advice|retry) .*$/gm,line=>scale(line))
      .replace(/^\.fanShadow .*\n?/m,'');
    html=html.replace(/^ +<text class="fanShadow">.*\n/m,'');
  }
  if(name==='dial')js=js.replace('#202c3c','#1c1c1e').replace('#354251','#626267');
  if(name==='settings'){
    html=html.replace('class="actionName" style="color: {{$item.ink}};"','class="actionName"')
      .replace('class="mark"','class="mark" style="color: {{$item.ink}};"');
    js=js.replace("color: active ? '#103b3b' : '#151f2c',ink: active ? green : '#f4f7ff'",
      "color: active ? '#103b3b' : '#1c1c1e',ink: active ? green : '#bcbcc2'");
  }
  return {html,css,js};
};
