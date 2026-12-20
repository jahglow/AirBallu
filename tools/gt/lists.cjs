const createList=require('../watch-ui/list.cjs');

module.exports=function lists(width,fit,scrollHeader=true){
  const px=n=>Math.round(width*n/466);
  const display={width,height:fit?480:width};
  const devices=createList({
    display,rowHeight:fit?128:px(126),visibleRows:3
  });
  const settings=createList({
    display,rowHeight:fit?117:px(113),visibleRows:3,contentWidth:fit?372:px(scrollHeader?368:388),
    headerHeight:scrollHeader?px(54)+px(32):0,back:'menuSwipe'
  });
  settings.display=display;
  return {devices,settings};
};
