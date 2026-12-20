    axes:function(line){
        var x=line?24:12;
        var opts={xAxis:{min:0,max:x,axisTick:line?1:12,display:false},yAxis:{min:0,max:100,display:false}};
        if(line)opts.series={lineStyle:{width:'4px',smooth:false},headPoint:{display:true,size:4,shape:'circle',strokeColor:'var(--white)',strokeWidth:1,fillColor:'var(--white)'},topPoint:{display:false},bottomPoint:{display:false}};
        return opts;
    },
    plot:function(id,revision,readSeries,bounds){
        if(!revision)return [];
        var i,j,h,sets=[],max=5;
        if(id==='particles'){
            for(j=2;j<5;j++){
                h=readSeries(j);
                if(!h||h.indexOf(-1000)>=0)continue;
                for(i=0;i<24;i++)max=Math.max(max,h[i]);
                sets.push({strokeColor:['var(--accent)','var(--outdoor)','var(--coarse)'][j-2],data:h,gradient:false});
            }
            max=5*Math.ceil(max/5);
            for(j=0;j<sets.length;j++){
                h=sets[j].data;
                for(i=0;i<24;i++)h[i]=Math.round(100*h[i]/max);
            }
        }else{
            var temp=id==='intake',ink=temp?'var(--intake-bars)':'var(--air-bars)',low=0;
            h=readSeries(temp?1:0);
            if(!h)return [];
            var span=bounds(h);
            if(!span)return [];
            low=temp?span[0]-5:0;
            max=temp?span[1]+5:Math.max(100,Math.ceil(span[1]/100)*100);
            sets=[{fillColor:ink,data:[]},{fillColor:ink,data:[]}];
            for(i=0;i<24;i++)sets[i%2].data.push(h[i]===-1000?0:Math.round(100*(h[i]-low)/(max-low)));
        }
        return sets;
    },
