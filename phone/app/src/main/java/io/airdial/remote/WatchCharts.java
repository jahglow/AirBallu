package io.airdial.remote;

import org.json.JSONArray;
import org.json.JSONException;
import static io.airdial.remote.Timeline.EMPTY;

final class WatchCharts {
    private static final int HOURS=24;

    static JSONArray project(JSONArray rows)throws JSONException {
        JSONArray result=new JSONArray(),legend=new JSONArray();
        bars(result,legend,series(rows.getString(0),1),false);
        bars(result,legend,series(rows.getString(1),10),true);
        int[][] particles=new int[3][];
        int peak=5;
        for(int i=0;i<particles.length;i++){
            int[] values=series(rows.getString(i+2),1);
            legend.put(values[HOURS-1]);
            int max=0;
            for(int value:values){
                if(value==EMPTY){max=EMPTY;break;}
                max=Math.max(value,max);
            }
            if(max!=EMPTY){
                particles[i]=values;
                peak=Math.max(peak,max);
            }
        }
        double scale=5*Math.ceil(peak/5.0);
        for(int[] values:particles){
            JSONArray line=new JSONArray();
            if(values!=null)for(int value:values)line.put(Math.round(100.0*value/scale));
            result.put(line);
        }
        return result.put(legend);
    }

    private static int[] series(String row,int factor){
        String[] parts=row.split(",",-1);
        int age=Integer.parseInt(parts[1]);
        int[] values=new int[HOURS];
        for(int i=0;i<HOURS;i++){
            String value=parts[i+2];
            values[i]=value.isEmpty()?EMPTY:factor*Integer.parseInt(value);
        }
        if(age>=0&&age<60&&!parts[0].isEmpty())values[HOURS-1]=factor*Integer.parseInt(parts[0]);
        return values;
    }

    private static void bars(JSONArray result,JSONArray legend,int[] values,boolean temperature){
        JSONArray even=new JSONArray(),odd=new JSONArray();
        result.put(even).put(odd);
        int low=Integer.MAX_VALUE,high=Integer.MIN_VALUE;
        for(int value:values)if(value!=EMPTY){
            low=Math.min(low,value);
            high=Math.max(high,value);
        }
        if(low>high){
            legend.put(EMPTY).put(EMPTY);
            return;
        }
        legend.put(low).put(high);
        double floor=temperature?low-5.0:0;
        double ceiling=temperature?high+5.0:Math.max(100,100*Math.ceil(high/100.0));
        for(int i=0;i<HOURS;i++){
            int value=values[i];
            (i%2==0?even:odd).put(value==EMPTY?0:Math.round(100*(value-floor)/(ceiling-floor)));
        }
    }
}
