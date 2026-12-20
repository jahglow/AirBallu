function refreshSettings(view){
    var c=current;
    var preview=songPreview();
    var sig=[writable,preview,c[2],c.slice(8,15),extras].join('/');
    if(sig===menuKey)return;
    menuKey=sig;
    commands=menu(c,view.ac,ru,extras,item,writable,music,preview,nextSong,green,gray,amber);
    if(commands.length===view.actionCount){
        view.menuRevision++;
        return;
    }
    var rows=[],filters=[];
    for(var k=0;k<commands.length;k++){
        if(commands[k].filter)filters.push(k);
        else rows.push(k);
    }
    view.actionCount=commands.length;
    view.menuRows=rows;
    if(!view.ac)view.filterRows=filters;
    view.stopped(0,0);
}
