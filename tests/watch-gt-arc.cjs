const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {project}=require('../tools/watch-i18n.cjs');
const read=f=>fs.readFileSync(path.join(__dirname,'../watch',f),'utf8');
const prefix='entry/src/main/js/MainAbility/';
for(const width of [390,408,454,466,'fit']){
  const fit=width==='fit',w=fit?408:width,h=fit?480:w;
  const {files}=project(read,['--gt','--paired',fit?'--fit':'--round='+w]);
  for(const ac of [false,true])for(const mode of ac?[-1,0,2,5]:[-1,0,1,2,3,4]){
    const name=ac?'climate':'dial',key=prefix+'pages/'+name+'/'+name;
    const ctx=vm.createContext({clearTimeout(){},setTimeout(){return 1}});
    vm.runInContext(files[key+'.js'].replace(/^import .*$/gm,'').replace('export default','var page='),ctx);
    const page=ctx.page,commands=[];
    Object.assign(page,page.data,{screen:1,ask:q=>commands.push([q.k,q.x]),dropRead(){},note(){}});
    Object.assign(ctx,{session:{trial:false},active:true,online:true,writable:true,selected:'abcd1234',current:['abcd1234','room',mode,2,21,2,0,0]});
    page.numbers(2);
    if(ac)assert.equal(page.fanOnly,mode===5);
    for(const fan of [true,false]){
      const min=fan?(ac&&mode!==5?0:1):ac?16:5,max=fan?(ac?3:9):ac?32:25;
      const old=fan?(mode===4?9:2):21;
      function hit(value,r){
        const angle=((value-min)/(max-min)-.5)*128*Math.PI/180;
        return {globalX:Math.round(w/2+(fan?-1:1)*r*Math.cos(angle)*w/466),globalY:Math.round(h/2-r*Math.sin(angle)*w/466)};
      }
      for(let value=min;value<=max;value++){
        for(const [offset,r] of [[0,201],[-.35,217],[.35,217]]){
          if(value+offset<min||value+offset>max)continue;
          commands.length=0;
          page.dialTap(hit(value+offset,r));
          const noChange=mode<=0||old===value||!fan&&mode===4;
          const speedKey=!ac&&mode===2?'S0':!ac&&mode===3?'N0':'s';
          const command=fan&&value===9?['m',4]:[fan?speedKey:'t',value];
          assert.deepEqual(commands,noChange?[]:[command],JSON.stringify({width,mode,fan,value,offset,r}));
          assert.equal(page.panel,0);
        }
      }
      for(const field of ['writing','draft','pendingChoice','writable','active']){
        const previous=ctx[field];
        ctx[field]=!previous;
        commands.length=0;
        page.dialTap(hit(max,217));
        assert.deepEqual(commands,[]);
        ctx[field]=previous;
      }
    }
    commands.length=0;
    page.dialTap({globalX:w*.30,globalY:h*.31});
    assert.equal(page.panel,ac?0:1);
    assert.deepEqual(commands,[]);
    const marks=[...files[key+'.hml'].matchAll(/src="\/(common\/nav\/[ab]tick\d+\.png)"/g)];
    assert(marks.length>0&&marks.length<=11);
    for(const [,file] of marks)assert(Buffer.isBuffer(files[prefix+file]));
  }
}
console.log('Native dial taps passed on four round sizes and FIT, including disabled modes');
