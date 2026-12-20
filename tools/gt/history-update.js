    history:function(data){
        cached=data;
        this.revision++;
        var complete=this.legend();
        this.chartSource=!complete?(ru?'Неполные данные':'Partial data'):(ru?'Частицы · мкг/м³':'Particles · µg/m³');
    },
