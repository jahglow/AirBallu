function rules(css) {
  const result = {};
  for (const [, name, body] of css.matchAll(/\.(\w+)\s*\{([^}]+)\}/g))
    result[name] = Object.fromEntries([...body.matchAll(/([\w-]+):\s*([^;]+);/g)].map(([,prop,value])=>[prop,value.trim()]));
  return result;
}

module.exports = function layout(css,hml,js) {
  const parts = css.split('@media');
  if (parts.length !== 2) throw Error('Expected one FIT profile');
  const normal = rules(parts[0]), fit = rules(parts[1]);
  if (fit.root.width !== '408px' || fit.root.height !== '480px') throw Error('Expected FIT 408x480');
  const pairs = new Map(), fields = [], assignments = [], bound = new Set();
  hml = hml.replace(/<\w+[^<>]+>/g, tag => {
    const name = tag.match(/class="(\w+)"/)?.[1];
    if (!fit[name]) return tag;
    let styles = '';
    for (const [prop,value] of Object.entries(fit[name])) {
      const base = normal[name][prop];
      if (!base) throw Error('Missing base style '+name+'.'+prop);
      if (base === value || tag.includes(prop+':')) continue;
      bound.add(name+'.'+prop);
      const key = base+'>'+value;
      if (!pairs.has(key)) {
        const field = 'w'+pairs.size;
        pairs.set(key,field);
        fields.push(field+':'+JSON.stringify(base));
        assignments.push(value);
      }
      styles += prop+': {{'+pairs.get(key)+'}}; ';
    }
    if (!styles) return tag;
    return tag.includes('style="') ? tag.replace('style="','style="'+styles) : tag.slice(0,-1)+' style="'+styles+'">';
  });
  if (!js.includes('onShow: function() {') || !js.includes('data: {')) throw Error('Unknown page layout');
  js = "import device from '@system.device';\n"+js.replace('data: {','data: { '+fields.join(',')+',')
    .replace('onShow: function() {',`onShow: function() {
        var view = this;
        try {
            device.getInfo({success:function(info) {
                if (info.windowWidth === 408 && info.windowHeight === 480) {
                    var sizes = '${assignments.join(',')}'.split(',');
                    for (var i = 0; i < sizes.length; i++) view['w'+i] = sizes[i];
                }
            }});
        } catch (ignore) {}`);
  const styles = parts[0].replace(/\.(\w+)\s*\{([^}]+)\}/g, (rule,name,body) => {
    const fixed=body.replace(/([\w-]+):\s*[^;]+;\s*/g,(decl,prop)=>bound.has(name+'.'+prop)?'':decl);
    return fixed.trim()?'.'+name+' {'+fixed+'}':'';
  });
  return {css:styles,hml,js};
};
