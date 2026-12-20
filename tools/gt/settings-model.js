function refreshSettings(view){
    var c=current;
    var preview=songPreview();
    var sig=[writable,preview,c[2],c.slice(8,15),extras].join('/');
    if(sig===menuKey)return;
    menuKey=sig;
    var previous=commands;
    commands=menu(c,view.ac,ru,extras,item,writable,music,preview,nextSong,green,gray,amber);
    var k=0;
    if(previous&&previous.length===commands.length){
        while(k<commands.length&&previous[k].filter===commands[k].filter)k++;
    }
    if(k===commands.length){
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
    view.stopped(0,0);
}
