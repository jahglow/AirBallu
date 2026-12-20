function latest(h){
    return h&&h[23]!==-1000?h[23]:'–';
}
function bounds(h){
    var low=Infinity,high=-Infinity;
    for(var i=0;h&&i<h.length;i++)if(h[i]!==-1000){
        low=Math.min(low,h[i]);high=Math.max(high,h[i]);
    }
    return low<=high?[low,high]:null;
}
    legend:function(){
        function summary(i){
            var span=bounds(readSeries(i));
            if(!span)return ru?'Нет данных':'No data';
            return '▲ '+(i?formatTemp(span[1]):span[1])+'   ▼ '+(i?formatTemp(span[0]):span[0]);
        }
        this.co2Range=summary(0);
        this.intakeRange=summary(1);
        var indoor=readSeries(2),outdoor=readSeries(3),coarse=readSeries(4);
        this.p1=(ru?'Дома':'Indoor')+'\n'+latest(indoor);
        this.p2=(ru?'Улица':'Outdoor')+'\n'+latest(outdoor);
        this.p3='PM10\n'+latest(coarse);
        return indoor&&outdoor&&coarse&&indoor.indexOf(-1000)<0&&outdoor.indexOf(-1000)<0&&coarse.indexOf(-1000)<0;
    },
