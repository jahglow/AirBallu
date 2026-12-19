module.exports=function fit(files,prefix) {
  const width=408,height=480,offset=(height-width)/2;
  const page=name=>prefix+'pages/'+name+'/'+name+'.';
  const app=prefix+'app.js';
  if(!files[app].includes('flat:null'))throw Error('Missing GT screen shape cache');
  files[app]=files[app].replace('flat:null','flat:true');
  for(const name of ['index','companion']){
    const key=page(name)+'css';
    const root=/^\.(?:start|companion) \{ width:408px; height:408px;[^}]*\}/;
    if(!root.test(files[key]))throw Error('Check FIT root size on '+name);
    files[key]=files[key].replace(root,rule=>rule.replace('height:408px;','height:480px;')
      .replace(/ (?:padding-top|justify-content):[^;]+;/g,'').replace(' }',' justify-content:center; }'));
  }
  for(const name of ['rooms','dial','history','settings']){
    const key=page(name);
    const html=files[key+'hml'],css=files[key+'css'];
    if(!html.startsWith('<stack class="viewport"') || !css.includes('.viewport { width:408px; height:408px;'))
      throw Error('Expected 408px square for FIT '+name);
    files[key+'hml']='<div class="fit">\n'+html.trimEnd()+'\n</div>\n';
    const surface=name==='dial'?'#080e16':'#000000';
    files[key+'css']=`.fit { width:${width}px; height:${height}px; padding-top:${offset}px; background-color:${surface}; }\n`+css;
    files[key+'js']=files[key+'js'].replace('flat:false','flat:true');
  }
  const dial=page('dial')+'js';
  files[dial]=files[dial].replace(/d\.y < (\d+)/,(_,y)=>'d.y < '+(Number(y)+offset));
  return files;
};
