const palette=require('./colors.json');
const sharedTemplate={
  "#ffffff": "white",
  "#58edd1": "accent",
  "#103b3b": "selected",
  "#27655f": "outline",
  "#080e16": "dial",
  "#263344": "dial-track",
  "#253346": "separator",
  "#ffb66c": "heat",
  "#00b377": "good",
  "#eb933d": "warning",
  "#e64548": "danger",
  "#79baff": "outdoor",
  "#c398ff": "coarse",
  "#a8b7c8": "muted",
  "#b9c9dc": "caption",
  "#f4f7ff": "primary",
  "#151f2c": "legacy-card",
  "#202c3c": "legacy-power",
  "#354251": "legacy-outline",
  "#93a9bf": "legacy-detail",
  "#d5e0f0": "legacy-light"
};
function tokenize(files){
  for(const name of Object.keys(files)){
    if(!/\.(?:js|hml|css)$/.test(name))continue;
    files[name]=files[name].replace(/#[\da-f]{6}\b/gi,value=>sharedTemplate[value]?'var(--'+sharedTemplate[value]+')':value);
  }
}
function resolve(files,tokens=palette){
  for(const name of Object.keys(files)){
    if(!/\.(?:js|hml|css)$/.test(name))continue;
    files[name]=files[name].replace(/var\(--([a-z0-9-]+)\)/g,(_,key)=>{
      if(!Object.hasOwn(tokens,key))throw Error('Unknown color token '+key+' in '+name);
      return tokens[key];
    });
  }
}
function rgb(key){
  return Array.from(Buffer.from(palette[key].slice(1),'hex'));
}
module.exports={tokenize,resolve,rgb};
