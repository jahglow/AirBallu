package io.airdial.remote;

import android.content.SharedPreferences;
import java.time.*;
import java.util.*;
import org.json.*;

/** Coordinates are rounded to 0.01 degree for network requests. No GPS. */
final class Outdoor {
    final double lat,lon;
    final String area;
    final boolean allowModel;
    Outdoor(SharedPreferences prefs) {
        this(prefs.getFloat("lat",Float.NaN),prefs.getFloat("lon",Float.NaN),prefs.getBoolean("model",true));
    }
    static boolean configured(SharedPreferences prefs){
        return valid(prefs.getFloat("lat",Float.NaN),prefs.getFloat("lon",Float.NaN));
    }
    static void reset(SharedPreferences prefs){
        prefs.edit().remove("lat").remove("lon").remove("attempt").remove("sensor")
            .remove("source").putBoolean("outdoor",false).apply();
    }
    Outdoor(double lat,double lon,boolean model){
        this.lat=lat;this.lon=lon;allowModel=model;
        area=valid(lat,lon)?String.format(Locale.ROOT,"%.4f,%.4f",lat,lon):"";
    }
    static final class Reading {
        final long sensor,tick;
        final double km;
        final int fine,coarse;
        final List<Reading> history;
        Reading(long id,long time,double distance,double pm25,double pm10){
            this(id,time,distance,pm25,pm10,Collections.emptyList());
        }
        private Reading(long id,long time,double distance,double pm25,double pm10,List<Reading> history){
            sensor=id;tick=time;km=distance;fine=(int)Math.round(pm25);coarse=(int)Math.round(pm10);
            this.history=history;
        }
        String label(){
            return sensor>0?String.format(Ui.locale(),Ui.t("Датчик №%d · %.1f км · Sensor.Community","Sensor #%d · %.1f km · Sensor.Community"),sensor,km):
                    Ui.t("Нет свежего датчика в 30 км · модель Open-Meteo / CAMS","No recent sensor within 30 km · Open-Meteo / CAMS model");
        }
    }
    static boolean valid(double lat,double lon){return Math.abs(lat)<=90&&Math.abs(lon)<=180;}
    static long minute(String utc){
        return LocalDateTime.parse(utc.replace(' ','T')).toEpochSecond(ZoneOffset.UTC)/60;
    }
    static boolean good(double fine,double coarse){return fine>=0&&fine<10000&&coarse>=0&&coarse<10000;}
    private double distance(double y,double x){
        double u=Math.sin(Math.toRadians(y-lat)*.5),v=Math.sin(Math.toRadians(x-lon)*.5);
        return 12742*Math.asin(Math.sqrt(u*u+Math.cos(Math.toRadians(lat))*Math.cos(Math.toRadians(y))*v*v));
    }
    Reading nearest(JSONArray records,long now){
        Reading best=null;
        for(int i=0;i<records.length();i++)try{
            JSONObject row=records.getJSONObject(i),location=row.getJSONObject("location");
            if(location.optInt("indoor",-1)!=0 && !Boolean.FALSE.equals(location.opt("indoor")))continue;
            double y=location.getDouble("latitude"),x=location.getDouble("longitude");
            if(!valid(y,x))continue;
            double km=distance(y,x);
            long id=row.getJSONObject("sensor").getLong("id"),tick=minute(row.getString("timestamp"));
            if(id<=0||tick>now||now-tick>15||!(km<=30))continue;
            if(best!=null && (km>best.km || (km==best.km && tick<=best.tick)))continue;
            JSONArray values=row.getJSONArray("sensordatavalues");
            double fine=-1,coarse=-1;
            for(int j=0;j<values.length();j++){
                JSONObject v=values.getJSONObject(j);
                if("P1".equals(v.optString("value_type")))coarse=v.getDouble("value");
                if("P2".equals(v.optString("value_type")))fine=v.getDouble("value");
            }
            if(good(fine,coarse))best=new Reading(id,tick,km,fine,coarse);
        }catch(JSONException|DateTimeException ignored){}
        return best;
    }
    Reading fetch(long now)throws Exception{
        if(!valid(lat,lon))return null;
        double dx=.29/Math.max(.001,Math.cos(Math.toRadians(lat)));
        String box=String.format(Locale.ROOT,"%.2f,%.2f,%.2f,%.2f",Math.max(-90,lat-.28),Math.max(-180,lon-dx),
                Math.min(90,lat+.28),Math.min(180,lon+dx));
        try{
            Reading sensor=nearest(new JSONArray(Web.read("https://data.sensor.community/airrohr/v1/filter/box="+box,
                    2*1024*1024)),now);
            if(sensor!=null)return sensor;
        }catch(Exception noStation){if(!allowModel)throw noStation;}
        if(!allowModel)return null;
        String url=String.format(Locale.ROOT,"https://air-quality-api.open-meteo.com/v1/air-quality?latitude=%.2f&longitude=%.2f"
                +"&current=pm2_5,pm10&hourly=pm2_5,pm10&past_hours=24&forecast_hours=1&timezone=UTC",lat,lon);
        return model(new JSONObject(Web.read(url,16384)),now);
    }
    static Reading model(JSONObject data,long now)throws JSONException{
        JSONObject current=data.getJSONObject("current");
        long tick=minute(current.getString("time"));
        double p=current.getDouble("pm2_5"),q=current.getDouble("pm10");
        if(tick>now||now-tick>75||!good(p,q))return null;
        JSONObject hourly=data.optJSONObject("hourly");
        if(hourly==null)return new Reading(0,tick,0,p,q);
        JSONArray times=hourly.optJSONArray("time"),fine=hourly.optJSONArray("pm2_5"),coarse=hourly.optJSONArray("pm10");
        if(times==null||fine==null||coarse==null)return new Reading(0,tick,0,p,q);
        TreeMap<Long,Reading> past=new TreeMap<>();
        for(int i=0;i<times.length();i++)try{
            long t=minute(times.getString(i));
            if(t<=now-Timeline.SLOTS||t>=tick||t%60!=0)continue;
            double a=fine.optDouble(i),b=coarse.optDouble(i);
            if(good(a,b))past.put(t,new Reading(0,t,0,a,b));
        }catch(JSONException|DateTimeException ignored){}
        return new Reading(0,tick,0,p,q,new ArrayList<>(past.values()));
    }
}
