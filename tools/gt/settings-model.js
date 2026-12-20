function refreshSettings(view){
    var c=current;
    var preview=view.ac?-1:songPreview();
    var sig=view.ac?c[2]+'/'+extras:[writable,preview,c[2],c.slice(8,15),extras].join('/');
    if(sig===menuKey)return;
    menuKey=sig;
    var previous=commands;
    commands=menu(c,view.ac,ru,extras,item,writable,music,preview,nextSong,green,gray,amber);
    var k=0;
    if(previous&&previous.length===commands.length){
        while(k<commands.length&&previous[k].name===commands[k].name&&previous[k].icon===commands[k].icon)k++;
    }
    if(previous&&k===commands.length&&previous.length===k){
        view.menuRevision++;
        return;
    }
    var rows=[],filters=[];
    for(k=0;k<commands.length;k++){
        if(commands[k].filter)filters.push(k);
        else rows.push(k);
    }
    view.actionCount=commands.length;
    view.menuRows=rows;
    if(!view.ac)view.filterRows=filters;
}
