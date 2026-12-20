const charts=require('./chart-fixtures.json');

module.exports=function prepareDemo(source){
  const selections=charts.map((g,i)=>`case ${i}:return JSON.parse('${JSON.stringify(g)}');`).join('');
  return {
    load:'demoChart:function(i){switch(i){'+selections+'}},',
    adapter:source.replace('id:q.id,v:1','id:q.id,v:2').replace(/function series\([\s\S]*?(?=function answer\()/,'')
      .replace(/    if \(q\.h&&!ac\) \{[\s\S]*?\n    \}/,"    if(q.h&&!ac)a.g=getApp().demoChart(+r[0].slice(-1));")
  };
};
