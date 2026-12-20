function readSeries(i){
    if(!cached||typeof cached[i]!=='string')return null;
    var line=cached[i],first=line.indexOf(','),start=line.indexOf(',',first+1),end;
    if(first<0||start<0)return null;
    var now=line.slice(0,first),age=+line.slice(first+1,start),h=[];
    for(var k=2;k<26;k++){
        end=line.indexOf(',',start+1);
        if((end<0)!==(k===25))return null;
        var v=line.slice(start+1,end<0?line.length:end);
        start=end;
        if(v!==''&&(!isFinite(+v)||+v%1))return null;
        h.push(v===''?-1000:i===1?10*v:+v);
    }
    if(now!==''&&age>=0&&age<60&&isFinite(+now))h[23]=+now*(i===1?10:1);
    return h;
}
