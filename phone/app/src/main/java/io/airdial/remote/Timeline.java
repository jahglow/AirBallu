package io.airdial.remote;

import org.json.*;
import java.util.*;

/** One minute per UTC slot. Only the hourly means are sent to the watch. */
final class Timeline {
    static final int EMPTY=-1000;
    static final long INTERVAL=60000L;
    static final int SLOTS=1440;
    static final class Schedule {
        static final long BACKSTOP=15*INTERVAL, PERIOD=5*INTERVAL;
        private long nextPoll;
        boolean overdue(long elapsedMs){return elapsedMs>=nextPoll;}
        long backOff(long started,long now){
            nextPoll=started+2*PERIOD;
            return Math.max(0,nextPoll-now);
        }
        long start(long elapsedMs){
            nextPoll=elapsedMs+PERIOD;
            return PERIOD;
        }
    }
    private static final class Sample {
        final long tick;
        final int[] values;
        Sample(long tick,int... data) { this.tick=tick; values=data; }
    }
    private final Map<String,Sample[]> records=new HashMap<>();
    private Sample[] series(String id) { return records.computeIfAbsent(id,k->new Sample[SLOTS]); }

    synchronized void forget(String id){records.remove(id);}
    synchronized void put(String id,long tick,int... values) {
        int index=(int)(tick%SLOTS);
        Sample[] slots=series(id);
        Sample previous=slots[index];
        if(previous!=null&&previous.tick>tick)return;
        if(previous!=null&&previous.tick==tick&&values.length==3&&previous.values.length==3){
            values=values.clone();
            if(values[0]<=0)values[0]=previous.values[0];
            if(values[1]<0)values[1]=previous.values[1];
            if(values[2]==EMPTY)values[2]=previous.values[2];
        }
        slots[index]=new Sample(tick,values);
    }
    synchronized JSONObject chart(String id,int metric,long now) throws JSONException {
        int[] counts=new int[24], sums=new int[24];
        int latest=EMPTY, age=-1;
        Sample[] slots=records.get(id);
        // Give each observed five-minute window equal weight. A burst of
        // minute samples cannot outweigh the rest of the hour or fill gaps.
        if(slots!=null)for(int start=0;start<SLOTS && start<=now;start+=5){
            int sum=0,n=0;
            for(int diff=start;diff<start+5 && diff<=now;diff++){
                long tick=now-diff;
                Sample s=slots[(int)(tick%SLOTS)];
                if(s==null || s.tick!=tick || metric>=s.values.length)continue;
                int value=s.values[metric];
                if(value==EMPTY || (metric!=2 && value<0))continue;
                if(age<0){age=diff;latest=value;}
                sum+=value;n++;
            }
            if(n!=0){
                int bin=23-start/60;
                // 60 is divisible by all possible sample counts (1..5).
                sums[bin]+=sum*(60/n);counts[bin]+=60;
            }
        }
        JSONArray values=new JSONArray();
        for(int i=0;i<24;i++) values.put(counts[i]==0?EMPTY:Math.round((float)sums[i]/counts[i]));
        return new JSONObject().put("h",values).put("now",latest).put("age",age);
    }
    // Newest first. Exclude stale entries from the previous day in the circular buffer.
    synchronized List<int[]> recentAc(String id,long now) {
        List<int[]> result=new ArrayList<>();
        Sample[] slots=records.get(id);
        if(slots!=null)for(int age=0;age<SLOTS && age<=now;age++){
            Sample s=slots[(int)((now-age)%SLOTS)];
            if(s==null || s.tick!=now-age || s.values.length!=4)continue;
            int[] v=s.values;
            result.add(new int[]{age,v[0],v[1],v[2],v[3]});
        }
        return result;
    }
    synchronized String save(long now) {
        // Avoid allocating a JSON tree and boxed numbers for a full day of samples.
        StringBuilder json=new StringBuilder("m[");
        for(Map.Entry<String,Sample[]> entry:records.entrySet()){
            String id=JSONObject.quote(entry.getKey());
            for(Sample s:entry.getValue()){
                if(s==null || now-s.tick>=SLOTS || s.tick>now)continue;
                if(json.length()>2)json.append(',');
                json.append('[').append(id).append(',').append(s.tick);
                for(int value:s.values)json.append(',').append(value);
                json.append(']');
            }
        }
        return json.append(']').toString();
    }
    synchronized void load(String json,Set<String> ids) throws JSONException {
        boolean minutes=json.startsWith("m");
        JSONArray array=new JSONArray(minutes?json.substring(1):json);
        for(int i=0;i<array.length();i++) {
            JSONArray row=array.getJSONArray(i);
            String key=row.getString(0);
            if(!ids.contains(key)) continue;
            int[] values=new int[row.length()-2];
            for(int j=0;j<values.length;j++) values[j]=row.getInt(j+2);
            put(key,row.getLong(1)*(minutes?1L:5L),values);
        }
    }
}
