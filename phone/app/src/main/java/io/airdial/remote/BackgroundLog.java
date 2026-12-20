package io.airdial.remote;

import android.app.*;
import android.content.*;
import android.os.*;
import java.util.*;

/** Main-thread, bounded statistics separate from sensor history and the volatile packet trace. */
final class BackgroundLog {
    enum Event { START, RESTART, STOP, USER_STOP, WIFI_UP, WIFI_DOWN, FOREGROUND, BACKGROUND,
        NO_SERVICE, ALARM_ERROR, WAKE_ERROR, LATE, HISTORY_WRITE_ERROR, HISTORY_READ_ERROR, START_ERROR }
    private final Context app;
    private final SharedPreferences log;
    private final PowerManager power;

    BackgroundLog(Context ctx){
        app=ctx.getApplicationContext();
        log=app.getSharedPreferences("background",0);
        power=app.getSystemService(PowerManager.class);
    }
    void event(Event e){append("events",e.name());}
    void live(long minute,boolean cloud){
        String key=cloud?"mqtt":"lan";
        long hour=minute/60;
        String slot=key+(hour%24);
        long last=log.getLong(key,-1);
        if(last==minute)return;
        int count=last/60==hour?log.getInt(slot,0):0;
        log.edit().putLong(key,minute).putLong(slot+"hour",hour).putInt(slot,count+1).apply();
    }
    String cloudReading(){
        long age=Recorder.tick()-log.getLong("mqtt",-1);
        if(age<0||age>=1440)return Ui.t("За сутки новых показаний с сервера нет","No live server readings in the last day");
        return age==0?Ui.t("Сервер · показания только что","Server · just received"):
            Ui.t("Сервер · показания ","Server · ")+age+Ui.t(" мин назад"," min ago");
    }
    private int liveMinutes(long hour,String key){
        String slot=key+(hour%24);
        return log.getLong(slot+"hour",-1)==hour?log.getInt(slot,0):0;
    }
    void correction(int room,Co2Rule rule,Co2Rule.Result result){
        append("co2",room+" "+rule.name()+" "+result.name());
    }
    private void append(String key,String entry){
        long now=Recorder.tick();
        StringBuilder text=new StringBuilder();
        String[] old=log.getString(key,"").split("\n");
        for(int i=Math.max(0,old.length-31);i<old.length;i++)
            if(!old[i].isEmpty())text.append(old[i]).append('\n');
        text.append(now).append(' ').append(entry);
        log.edit().putString(key,text.toString()).apply();
    }
    private static String slot(long hour){return "h"+(hour%24);}
    private static final int RUNS=1, WAKE=2, IDLE=3, COMPLETED=4, BREEZERS=5, AC=6, EMPTY=7;
    // One small counter row per hour, including attempts interrupted before capture.
    private long[] row(long hour){
        long[] fields=new long[8];
        String[] raw=log.getString(slot(hour),"").split(" ");
        if(raw.length==fields.length && raw[0].equals(Long.toString(hour))){
            for(int i=1;i<fields.length;i++)fields[i]=Long.parseLong(raw[i]);
        }
        fields[0]=hour;
        return fields;
    }
    private static String encode(long[] fields){
        StringBuilder s=new StringBuilder();
        for(long n:fields){if(s.length()>0)s.append(' ');s.append(n);}
        return s.toString();
    }
    void begin(long hour,boolean alarm){
        long[] fields=row(hour);
        fields[RUNS]++;
        if(alarm)fields[WAKE]++;
        if(power.isDeviceIdleMode())fields[IDLE]++;
        log.edit().putString(slot(hour),encode(fields)).apply();
    }
    void result(long hour,int breezers,int ac){
        long[] fields=row(hour);
        fields[COMPLETED]++;
        fields[BREEZERS]+=breezers;
        fields[AC]+=ac;
        if(breezers+ac==0)fields[EMPTY]++;
        SharedPreferences.Editor edit=log.edit().putString(slot(hour),encode(fields));
        long now=System.currentTimeMillis();
        if(breezers>0)edit.putLong("lastB",now).putInt("countB",breezers);
        if(ac>0)edit.putLong("lastA",now).putInt("countA",ac);
        edit.apply();
    }
    String latest(boolean ac){
        String key=ac?"A":"B";
        long last=log.getLong("last"+key,0);
        long age=System.currentTimeMillis()-last;
        if(last<=0||age<0||age>=86400000L)return Ui.t("За сутки фоновых замеров нет","No background readings in the last 24 hours");
        return Ui.t("Последний замер в фоне · ","Last background reading · ")+new java.text.SimpleDateFormat("HH:mm",Ui.locale()).format(new Date(last))
            +" · "+(ac?Ui.t("сплитов","ACs"):Ui.t("бризеров","breezers"))+" "+log.getInt("count"+key,0);
    }
    String report(){
        long now=Recorder.tick(),hour=now/60;
        ActivityManager am=app.getSystemService(ActivityManager.class);
        StringBuilder s=new StringBuilder("\nBackground · last 24 hour buckets\n");
        s.append("BG_STATUS service=").append(Bridge.running!=null?1:0)
            .append(" restricted=").append(am.isBackgroundRestricted()?1:0)
            .append(" exempt=").append(power.isIgnoringBatteryOptimizations(app.getPackageName())?1:0)
            .append(" saver=").append(power.isPowerSaveMode()?1:0)
            .append(" idle=").append(power.isDeviceIdleMode()?1:0).append('\n');
        s.append("BG_HOUR = hours ago (UTC buckets), polls, alarm polls, in Doze, captures, breezer samples, AC samples, empty captures\n");
        for(int age=23;age>=0;age--){
            long[] fields=row(hour-age);
            if(fields[RUNS]==0 && fields[COMPLETED]==0)continue;
            fields[0]=age;
            s.append("BG_HOUR ").append(encode(fields)).append('\n');
        }
        s.append("BG_LIVE = hours ago (UTC), minutes with live breezer readings via MQTT, via LAN\n");
        for(int age=23;age>=0;age--){
            int mqtt=liveMinutes(hour-age,"mqtt"),lan=liveMinutes(hour-age,"lan");
            if(mqtt+lan>0)s.append("BG_LIVE ").append(age).append(' ').append(mqtt).append(' ').append(lan).append('\n');
        }
        s.append("BG_EVENT / BG_EXIT = minutes ago, event / Android exit reason code\n");
        entries(s,"events","BG_EVENT",now);
        s.append("BG_CO2 = minutes ago, room at check, rule, result · mask=")
            .append(Bridge.co2Mask(app))
            .append(" control=").append(Bridge.running!=null&&Bridge.running.hub.enabled()?1:0).append('\n');
        entries(s,"co2","BG_CO2",now);
        if(Build.VERSION.SDK_INT>=30)try{
            for(ApplicationExitInfo info:am.getHistoricalProcessExitReasons(app.getPackageName(),0,4)){
                long age=now-info.getTimestamp()/Timeline.INTERVAL;
                if(age>=0&&age<1440)s.append("BG_EXIT ").append(age).append(' ').append(info.getReason()).append('\n');
            }
        }catch(RuntimeException ignored){ /* optional on vendor builds */ }
        return s.toString();
    }
    private void entries(StringBuilder s,String key,String tag,long now){
        for(String event:log.getString(key,"").split("\n")){
            int at=event.indexOf(' ');
            if(at<1)continue;
            long age=now-Long.parseLong(event.substring(0,at));
            if(age>=0&&age<1440)s.append(tag).append(' ').append(age).append(event.substring(at)).append('\n');
        }
    }
    void clear(){log.edit().clear().apply();}
}
