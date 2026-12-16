package io.airdial.remote;

import android.content.*;

import java.util.*;
import java.util.concurrent.*;
import org.json.*;

/** No external identifiers, position sensors or accounts. Outdoor data is opt-in. */
final class Recorder implements Hub.History {
    private final SharedPreferences prefs;
    private final BackgroundLog log;
    private final android.os.Handler main=new android.os.Handler(android.os.Looper.getMainLooper());
    private final Timeline timeline=new Timeline();

    private final Hub hub;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final boolean outdoor;
    private volatile boolean closed;
    private long checkpoint;
    private final java.util.concurrent.atomic.AtomicLong changes=new java.util.concurrent.atomic.AtomicLong();
    public long version(){return changes.get();}
    private volatile boolean dirty;
    private final Outdoor site;
    private volatile long sensor;
    private String outdoorId(){return "pm:"+site.area+":"+sensor;}

    Recorder(Context ctx,Hub hub,boolean outdoor) {
        this.hub=hub;
        log=new BackgroundLog(ctx);
        prefs=ctx.getSharedPreferences("readings",0);
        Set<String> ids=new HashSet<>();
        site=new Outdoor(prefs);this.outdoor=outdoor&&Outdoor.configured(prefs);
        sensor=prefs.getLong("sensor",-1);
        if(this.outdoor && sensor>=0)ids.add(outdoorId());
        for(Channel c:hub.units)ids.add(c.unit.id);
        try { timeline.load(prefs.getString("day","[]"),ids); }
        catch(JSONException invalid) {
            Trace.add(Trace.Event.HISTORY_READ_ERROR);
            log.event(BackgroundLog.Event.HISTORY_READ_ERROR);
        }
    }
    static long tick() { return System.currentTimeMillis()/Timeline.INTERVAL; }
    public JSONObject read(String id,int index,long tick) throws JSONException {
        synchronized(timeline){
            int source=!outdoor?0:sensor>0?2:1;
            return timeline.chart(index>=3?outdoorId():id,index>=3?index-3:index,tick).put("out",source);
        }
    }
    @Override public JSONArray acChart(String room,long now)throws JSONException{
        synchronized(timeline){
            JSONArray measured=timeline.chart(room,2,now).getJSONArray("h");
            for(int i=0;i<measured.length();i++){
                int tenths=measured.getInt(i);
                if(tenths!=Timeline.EMPTY)measured.put(i,tenths/10.0);
            }
            return new JSONArray().put(measured).put(timeline.chart(room,3,now).getJSONArray("h"));
        }
    }
    List<int[]> recentAc(String id,long now) {return timeline.recentAc(id,now);}
    static final class Counts {int breezers,ac;}
    Counts capture(boolean flush,Runnable done) {
        Counts counts=new Counts();
        if(closed){done.run();return counts;}
        long now=tick();
        for(Channel c:hub.units) {
            int[] sample=c.route().sample();
            if(sample==null)continue;
            if(c.unit.ac())counts.ac++;
            else if(sample[0]>0||sample[1]>=0||sample[2]!=Timeline.EMPTY)counts.breezers++;
            else continue;
            timeline.put(c.unit.id,now,sample);dirty=true;changes.incrementAndGet();
        }
        worker.execute(()->{
            // A slow or blocked city API must not hold up the LAN checkpoint.
            try{
                if(!closed && (flush||now-checkpoint>=5||now<checkpoint))persist(now);
            }finally{main.post(done);}
            updateOutdoor(now);
        });
        return counts;
    }
    // A mobile data connection can update only the opted-in outdoor source.
    // Wait for Wi-Fi via the existing callback when outdoor data is disabled.
    long outdoorDelay(long now){
        if(!outdoor)return -1;
        long remaining=prefs.getLong("attempt",0)*5+60-now;
        return remaining>0 && remaining<=60 ? remaining*Timeline.INTERVAL : 0;
    }
    void outdoorOnly(long now){worker.execute(()->updateOutdoor(now));}
    private void updateOutdoor(long now){
        if(closed || !outdoor)return;
        // Keep the previous five-minute unit for the persisted city rate limit.
        if(outdoorDelay(now)==0) {
            prefs.edit().putLong("attempt",now/5).apply();
            try{
                Outdoor.Reading r=site.fetch(now);
                if(closed)return;
                if(r==null){prefs.edit().putString("source",Ui.t("Нет свежих данных в 30 км","No recent data within 30 km")).apply();return;}
                synchronized(timeline){
                    if(sensor!=r.sensor)timeline.forget(outdoorId());
                    sensor=r.sensor;
                    timeline.put(outdoorId(),r.tick,r.fine,r.coarse);
                    changes.incrementAndGet();dirty=true;
                }
                prefs.edit().putLong("sensor",sensor).putString("source",r.label()).apply();
                persist(tick());
            }catch(Exception unavailable){
                if(!closed)prefs.edit().putString("source",Ui.t("Источник недоступен · повтор через час","Source unavailable · retrying in an hour")).apply();
            }
        }
    }
    private void persist(long now) {
        if(!dirty)return;
        dirty=false;checkpoint=now;
        if(!prefs.edit().putString("day",timeline.save(now)).commit()){
            dirty=true;
            Trace.add(Trace.Event.HISTORY_WRITE_ERROR);
            main.post(()->log.event(BackgroundLog.Event.HISTORY_WRITE_ERROR));
        }
    }
    void close() { closed=true;worker.execute(()->persist(tick()));worker.shutdown(); }
}
