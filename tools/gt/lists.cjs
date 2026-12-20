const createList=require('../watch-ui/list.cjs');

module.exports=function lists(width,fit){
  const px=n=>Math.round(width*n/466);
  const display={width,height:fit?480:width};
  const devices=createList({
    display,rowHeight:fit?128:px(126),visibleRows:3,
    count:'rooms.length',when:"info===''"
  });
  const settings=createList({
    display,rowHeight:fit?117:px(113),visibleRows:3,contentWidth:fit?372:px(388),
    count:'actionCount',when:'screen===3',back:'menuSwipe'
  });
  return {devices,settings};
};
