const fs=require('node:fs'),path=require('node:path');
const gt=name=>fs.readFileSync(path.join(__dirname,name),'utf8');

module.exports=function paging(files,prefix,width) {
  function scale(s) { return s.replace(/(\d+)px/g,(_,n)=>Math.round(n*width/466)+'px'); }
  for(const ext of ['js','hml','css']){
    const text=gt('companion.'+ext);
    files[prefix+'pages/companion/companion.'+ext]=ext==='css'?scale(text).replace(/(\.code \{ width:)\d+px; height:\d+px;/,(_,start)=>{
      const size=8*Math.floor(28*width/466);
      return start+size+'px; height:'+size+'px;';
    }):text;
  }
  for(const [name,y] of Object.entries({rooms:414,dial:383,history:391,settings:420})){
    const page=prefix+'pages/'+name+'/'+name+'.';
    let html=files[page+'hml'],js=files[page+'js'];
    let css=files[page+'css'].replace(/^\.(dots|dot|active) .*$/gm,'');
    css+=scale(gt('paging.css').replace('.dots {','.dots { margin-top:'+(441-y)+'px;'));
    if(name==='rooms'){
      html=html.replace(/<text class="heading".*<\/text>/,'<div class="titleRow">$&<input type="button" class="qrKey" value="QR" on:click="companion"></input></div>')
        .replace('<text class="retry" if="{{retry !== \'\'}}">{{retry}}</text>','<input class="retry" type="button" if="{{retry !== \'\'}}" value="{{retry}}" on:click="refresh"></input>');
      css+=scale('.titleRow { width:250px; height:49px; padding-top:6px; align-items:center; justify-content:center; }\n.qrKey { width:54px; height:38px; border-radius:19px; background-color:#1b3245; color:#8fc5ff; font-size:21px; }\n');
      css=css.replace(/\.heading \{ width:\d+px;/,scale('.heading { width:190px;'));
      html=html.replace(/<text class="heading".*?<\/text>/,`<text class="heading" if="{{!both}}" on:click="refresh">{{heading}}</text>
            <swiper class="titles" if="{{both}}" index="{{groupIndex}}" loop="false" duration="250" on:change="groupChanged">
                <text class="heading" on:click="refresh">{{bLabel}}</text>
                <text class="heading" on:click="refresh">{{sLabel}}</text>
            </swiper>`);
      css+=scale('.titles { width:190px; height:49px; background-color:#080e16; }\n');
      css=css.replace('.heading {','.heading { background-color:#080e16;');
      js=js.replace('data:{screen:0,',"data:{screen:0,groupIndex:0,bLabel:'',sLabel:'',")
        .replace('this.unitIcon = art',`this.groupIndex=ac?1:0;
        this.bLabel=ru?'Бризеры':'Breezers';
        this.sLabel=ru?'Сплиты':'ACs';
        this.unitIcon = art`)
        .replace('    updateView: function(){',`    groupChanged: function(e) {
        if (this.both && e.index!==this.groupIndex && (e.index===0||e.index===1)) this.otherList();
    },
    updateView: function(){`);
      js=js.replace('    refresh: function()',`    companion: function(){
        session.ac=this.ac;
        shutdown();
        router.replace({uri:'pages/companion/companion'});
    },
    refresh: function()`);
    }
    if(name==='settings'){
      html=html.replace(/<text class="(cancelReset|confirmReset)" on:click="(\w+)">(.*?)<\/text>/g,'<input class="$1" type="button" on:click="$2" value="$3"></input>');
    }
    if(name==='history'){
      const detail=html.slice(html.indexOf('<div class="detail"'),html.indexOf('<div class="axis"')).replace(' if="{{detail}}"','').replace('if="{{ready}}"','if="{{ready && detail}}"');
      const footer=html.slice(html.indexOf('<div class="axis"'),html.lastIndexOf('\n    </div>'));
      html=gt('history.hml').replace('__DETAIL__',detail).replace('__FOOTER__',footer);
      css+=scale(gt('charts.css'));
      css=css.replace(/\.combined \{ width:\d+px;/,scale('.combined { width:390px;'));
      css=css.replace(/\.(combined|detail) \{/g,'$& background-color:#080e16;');
      const track=Array(2).fill({fillColor:'#253344',data:Array(12).fill(100)});
      js=js.replace('data:{screen:2,','data:{screen:2,chartIndex:0,track:'+JSON.stringify(track)+',')
        .replace('metric = index;', 'metric = index; this.chartIndex=index-6; session.metric=index;')
        .replace('nextChart: function()',`chartChanged: function(e) {
        if (active && current && (e.index===0||e.index===1) && e.index!==this.chartIndex) this.chart(e.index+6);
    },
    nextChart: function()`)
        .replace(/ else if \(2===2 && \(e.direction==='up'.*nextChart\(\);/,'');
    }
    ({html,css,js}=require('./motion.cjs')(name,html,css,js,gt,scale));
    files[page+'hml']=html;
    files[page+'css']=css;
    files[page+'js']=js;
  }
};
