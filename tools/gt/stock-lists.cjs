module.exports=function({html,css,js},name,scale){
  if(name==='rooms'){
    css=css.replace(/^\.(notice|message|advice|retry) .*$/gm,line=>scale(line))
      .replace(/^\.fanShadow .*\n?/m,'');
    html=html.replace(/^ +<text class="fanShadow">.*\n/m,'');
  }
  if(name==='dial')js=js.replace('var(--legacy-power)','var(--surface)').replace('var(--legacy-outline)','var(--inactive)');
  if(name==='settings'){
    html=html.replace('class="actionName" style="color: {{$item.ink}};"','class="actionName"')
      .replace('class="mark"','class="mark" style="color: {{$item.ink}};"');
    js=js.replace("color: active ? 'var(--selected)' : 'var(--legacy-card)',ink: active ? green : 'var(--primary)'",
      "color: active ? 'var(--selected)' : 'var(--surface)',ink: active ? green : 'var(--secondary)'");
  }
  return {html,css,js};
};
