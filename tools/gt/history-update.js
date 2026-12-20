    history:function(g){
        if(!Array.isArray(g)||g.length!==8)return false;
        for(var i=0;i<8;i++){
            var h=g[i];
            if(!Array.isArray(h)||(i===7?h.length!==7:h.length&&h.length!==(i<4?12:24)))return false;
            for(var j=0;j<h.length;j++){
                if(h[j]!==(h[j]|0)||i<7&&(h[j]<0||h[j]>100))return false;
            }
        }
        if(g[0].length!==g[1].length||g[2].length!==g[3].length)return false;
        cached=g;
        this.legend();
        this.revision++;
        return true;
    },
    legend:function(){
        var s=cached[7];
        function summary(i){
            if(s[i]===-1000)return ru?'Нет данных':'No data';
            return '▲ '+(i?formatTemp(s[i+1]):s[i+1])+'   ▼ '+(i?formatTemp(s[i]):s[i]);
        }
        function value(v){return v===-1000?'–':v;}
        this.co2Range=summary(0);
        this.intakeRange=summary(2);
        this.p1=(ru?'Дома':'Indoor')+'\n'+value(s[4]);
        this.p2=(ru?'Улица':'Outdoor')+'\n'+value(s[5]);
        this.p3='PM10\n'+value(s[6]);
        this.chartSource=cached[4].length&&cached[5].length&&cached[6].length?(ru?'Частицы · мкг/м³':'Particles · µg/m³'):(ru?'Неполные данные':'Partial data');
    },
    plot:function(id){
        if(!this.revision)return [];
        var sets=[],i;
        if(id==='particles'){
            for(i=4;i<7;i++)if(cached[i].length)sets.push({strokeColor:['var(--accent)','var(--outdoor)','var(--coarse)'][i-4],data:cached[i],gradient:false});
        }else{
            var at=id==='intake'?2:0,ink=at?'var(--intake-bars)':'var(--air-bars)';
            if(cached[at].length)sets=[{fillColor:ink,data:cached[at]},{fillColor:ink,data:cached[at+1]}];
        }
        return sets;
    },
    axes:function(line){return getApp().axes(line);},
