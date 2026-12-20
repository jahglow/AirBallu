module.exports=function createList({display,rowHeight,visibleRows,contentWidth=display.width,back,idleMs=2000}){
  const {width,height}=display;
  if(![width,height,rowHeight,visibleRows,contentWidth,idleMs].every(n=>Number.isInteger(n)&&n>0)||
     contentWidth>width||visibleRows*rowHeight>height)throw Error('Invalid list geometry');
  if(back&&!/^[a-zA-Z_]\w*$/.test(back))throw Error('Invalid list binding');
  return {
    visibleRows,rowHeight,contentWidth,viewportHeight:visibleRows*rowHeight,
    events:back?'grab:swipe="'+back+'"':'',
    fields:'hints:true,',
    runtime:`var hintTimer;
function stopHints(){
    if(hintTimer)clearTimeout(hintTimer);
    hintTimer=null;
}
function showHints(view){
    stopHints();
    if(!view.hints)view.hints=true;
    hintTimer=setTimeout(function(){
        hintTimer=null;
        view.hints=false;
    },${idleMs});
}
`
  };
};
