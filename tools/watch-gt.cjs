const fs=require('node:fs'),path=require('node:path');
const gt=name=>fs.readFileSync(path.join(__dirname,'gt',name),'utf8');
const prefix='entry/src/main/js/MainAbility/';
const page=prefix+'pages/home/home.';
const names=['rooms','dial','history','settings'];
const config='entry/src/main/config.json';

function part(s,start,end) {
  const i=s.indexOf(start),j=end?s.indexOf(end,i+start.length):s.length;
  if(i<0||j<=i)throw Error('Missing GT source section '+start+' to '+end);
  return s.slice(i,j);
}
function layout(files,hml,css,name,k) {
  const blocks=hml.trim().split(/\n(?=    <(?:div|stack) class="(?:rooms|dial|history|settings)")/);
  if(blocks.length!==6)throw Error('Unexpected screen count');
  let html=(blocks[0]+'\n'+(k===3?blocks.slice(4).join('\n'):blocks[k+1]+'\n</div>'))
    .replaceAll(' on:touchcancel="cancel"','');
  if(k===0)html=html.replace(/^ +<text class="message".*$/m,gt('list-status.hml').trimEnd());
  const classes=new Set(Array.from(html.matchAll(/class="(\w+)"/g),m=>m[1]));
  const style=css.split('\n').filter(line=>classes.has(line.match(/^\.(\w+)/)?.[1])).join('\n');
  const dest=prefix+'pages/'+name+'/'+name;
  files[dest+'.hml']=html+'\n';
  files[dest+'.css']=style.split('\n').filter(line=>k!==0||!line.startsWith('.message ')).join('\n')+'\n'+(k===0?gt('list-status.css'):'');
}

function controller(source,menu,k) {
  const section=(start,end)=>part(source,start,end);
  const methods=(start,end)=>section('\n\t'+start+': function(',end?'\n\t'+end+': function(':'\n};');
  const list=k===0,dial=k===1,history=k===2,settings=k===3;
  const helpers=section('var ru;','function indicators(')
    +(list?section('function indicators(','function caption('):'')
    +section('function caption(','export default {');
  const range=[[0,0],[0,3],[3,7],[7,11]][k];
  const labels=section('var labels = (ru?"','").split').split('"')[1];
  const english=section('var labels = (ru?"','").split').split('":"')[1];
  const keys=[],captions=[];
  for(let i=range[0];i<range[1];i++){
    keys.push('caption'+i+":''");
    captions.push('this.caption'+i+'=ru?'+JSON.stringify(labels.split('|')[i])+':'+JSON.stringify(english.split('|')[i])+';');
  }
  const fields=[
    "rooms:[],info:'',retry:'',help:'',heading:'',unitIcon:'',both:false",
    section("speed: '–'","overview: false")+section('showFlow: false,','empty:')+"countdown:'',upperLabel:'',powerText:'',powerFill:'',speedFont:'72px'",
    section('overview: false','showFlow: false').trim().slice(0,-1),
    "actions:[],empty:'',resetName:''"
  ];
  const viewData="data:{screen:"+k+",flat:false,ac:false,breezer:true,room:'',roomSize:'28px',status:'',statusColor:gray,"+[fields[k],...keys].join(',')+"},";
  const language=section('var next = russian(this);','var labels = (ru?')+captions.join('\n');
  const row=section('current = find(selected);','if (!current) {');
  const listView=section('this.stopTemps(); this.tempPage = 0; this.screen = 0;', '\n\t\tvar c = current;')
    .replace("detail: mode < 0 ?", "detail: !online ? (ru?'Обновить':'Retry') : mode < 0 ?")
    .replace('this.rooms = list;', "this.rooms = list; if (!list.length) { this.retry=ru?'Обновить':'Refresh'; this.help=ru?'Добавьте прибор в AirBallu на телефоне':'Add a device in AirBallu on your phone'; }")
    .replace('(ru?"Добавьте устройство":"Add a device")', "(ru?'Нет устройств':'No devices')");
  const dialView=section('var c = current;', 'if (this.screen===3) {')+section('this.numbers(!this.ac','\n\t},');
  const settingView='var c = current; this.status = caption(c); this.statusColor = writable && c[2]>0 ? green : gray;'+section('if (this.screen===3) {\n\t\t\tif (this.ac&&extras','this.numbers(!this.ac');
  const render=list?'if (!current) {'+listView:dial?dialView:settings?settingView:'';
  const actions=[
    list?methods('otherList','connect').replace('!online||!this.both','!this.both'):'',
    list?gt('request-list.js')+methods('schedule','receive'):methods('ask','receive'),
    dial?methods('numbers','note'):'stopTemps: function(){},',
    methods('note','refresh'),
    methods('dropRead','clearCharts'),
    history?methods('clearCharts','leaveChart')+methods('chart','begin'):'',
    dial?methods('power','melody')+methods('airChart','chart'):'',
    settings?methods('melody','defer')+methods('act','airChart'):'',
    settings||dial?methods('defer','act'):'',
    dial?methods('begin').replace('if (this.screen!==1||writing||draft||',
      'if (drag) this.cancel();\n\t\tif (this.screen!==1||writing||draft||'): ''
  ].join('\n').trim().replace(/,$/,'');
  const receive=list?'':gt('receive.js');
  const script=`import router from '@system.router';
${list?"import device from '@system.device';":''}
import link from '../../common/link.js';
import app from '@system.app';
var pageName='${names[k]}';
${helpers}
${settings?menu:''}
${list?gt('lifecycle.js'):gt('lifecycle.js').replace(/    if \(typeof session.flat[\s\S]*?\n    }\n/,'')}
export default {
${viewData}
    onInit: function(){ logStage('init'); },
    onReady: function(){ logStage('ready'); },
    onShow: function(){
        ${language}
        beginPage(this);
    },
    onHide: function(){ shutdown(); },
    onDestroy: function(){ shutdown(); },
    fail: function(msg) {
        logStage('offline');
        shutdown();
        ${list?`this.retry=ru?'Повторить':'Retry';
        if (session.names) {
            var groups=JSON.parse(session.names);
            this.category(groups[1].length>0&&(this.ac||!groups[0].length));
            rows=groups[this.ac?1:0]; other=groups[this.ac?0:1];
            if (rows.length) {
                this.both=other.length>0;
                this.updateView();
                return;
            }
        }
        this.heading=ru?'Устройства':'Devices';
        this.rooms=[]; this.info=msg; this.both=false;
        this.help=ru?'Откройте AirBallu на телефоне':'Open AirBallu on your phone';`:`
        this.status=msg; this.statusColor=amber;
        this.chartSource=msg; this.showFlow=false;
        this.actions=[]; this.empty=msg;`}
    },
    refresh: function(){
        if (!active) beginPage(this);
        else if (online && !ticket && !draft && !pendingChoice) this.ask({op:'get',j:2});
    },
    open: function(id) {
        if (!online) { this.refresh(); return; }
        var item=find(id);
        if (!item) return;
        session.row=JSON.stringify(item); session.ac=this.ac; session.metric=6;
        go('dial');
    },
    back: function() {
        if (!active) {
            if (pageIndex===0) {
                if (this.ac && this.both) this.otherList(); else app.terminate();
            } else router.replace({uri:'pages/rooms/rooms'});
            return;
        }
        if (this.screen===4) { reset=null; this.screen=3; this.ask({op:'get'}); return; }
        if (pageIndex===0) {
            if (this.ac && this.both) this.otherList(); else app.terminate();
        } else if (pageIndex===1) go('rooms');
        else if (pageIndex===2 || this.ac) go('dial');
        else go('history');
    },
    swipe: function(e) {
        if (e.direction==='right') { this.back(); return; }
        if (!active && pageIndex!==0) return;
        if (e.direction==='left') {
            if (pageIndex===0 && !this.ac) this.otherList();
            else if (pageIndex===1 && !this.ac) this.chart(6);
            else if (pageIndex===1 || pageIndex===2) go('settings');
        } else if (pageIndex===2 && (e.direction==='up'||e.direction==='down')) this.nextChart();
    },
    ${history?'':"chart: function(index){ if (!active || this.ac) return; session.metric=index; go('history'); },"}
    ${methods('category','otherList')}
    ${receive}
    updateView: function(){
        ${row}
        ${render}
    },
    ${actions}
};
`;
  const code=list?script:script.replace(/    open: function\(id\)[\s\S]*?    back: function/,'    back: function');
  return code.replace(/\bpageIndex\b/g,String(k));
}
module.exports=function build(files,read,lists) {
  const js=files[prefix+'common/home.js'];
  const menu=part(files[page+'js'],'function menu(','home.install(');
  const hml=files[page+'hml'],css=files[page+'css'];
  for(const key of [prefix+'common/home.js',page+'hml',page+'css',page+'js'])delete files[key];
  const cfg=JSON.parse(read(config));
  cfg.module.js[0].pages=['index',...names,'companion'].map(s=>'pages/'+s+'/'+s);
  files[config]=JSON.stringify(cfg,null,2)+'\n';
  files[prefix+'app.js']=gt('app.js');
  files[prefix+'common/link.js']=gt('link.js');
  for(const ext of ['js','hml','css'])
    files[prefix+'pages/index/index.'+ext]=gt('start.'+ext).replace('__GT_VERSION__',cfg.app.version.name);
  names.forEach((name,k)=>{
    layout(files,hml,css,name,k);
    files[prefix+'pages/'+name+'/'+name+'.js']=controller(js,menu,k);
  });
  require('./gt/paging.cjs')(files,prefix,Number(css.match(/\.root { width:(\d+)px/)[1]),lists);
  require('./gt/launcher.cjs')(files);
  return files;
};
