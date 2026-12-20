package io.airdial.remote;

import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;
import java.nio.charset.StandardCharsets;
import org.json.*;
import org.junit.Test;
import static org.junit.Assert.*;

public class FieldTest {
    private Unit room(int i){
        return new Unit("abcdef0"+i,"Комната "+(i%4),"123456789ab"+i,new byte[16],i>=4?20:59);
    }
    @Test public void familyLinkKeepsEightRoomsAndAuthenticatesEveryByte()throws Exception{
        List<Unit> rooms=new ArrayList<>();
        for(int i=0;i<8;i++)rooms.add(room(i));
        char[] pass="восемь комнат и лето".toCharArray();
        byte[] file=Backup.encode(rooms,pass);
        String link=Backup.link(file);
        assertFalse(link.contains("Комната"));assertFalse(link.contains("123456789ab0"));
        List<Unit> restored=Backup.decode(Backup.unpack(link),pass);
        assertEquals(8,restored.size());
        for(int i=0;i<8;i++){
            assertEquals(rooms.get(i).id,restored.get(i).id);
            assertEquals(rooms.get(i).type,restored.get(i).type);
        }
        assertEquals(8,Backup.merge(rooms,restored).size());
        assertThrows(IllegalArgumentException.class,()->Backup.unpack(link+"="));
        assertThrows(IllegalArgumentException.class,()->Backup.unpack("https://example.org/#"+link));
        assertThrows(IllegalArgumentException.class,()->Backup.unpack(link+"A".repeat(8192)));
        file[55]^=1;
        assertThrows(java.security.GeneralSecurityException.class,()->Backup.decode(Backup.unpack(Backup.link(file)),pass));
        System.out.println("eight room link characters "+link.length());
    }
    @Test public void mixedDensityKeepsIntervalsAndGaps()throws Exception{
        Timeline t=new Timeline();
        for(int k=0;k<5;k++)t.put("a",9000-k,1000,4,125);
        t.put("a",8995,600,0,55);
        t.put("a",8940,401,0,25);t.put("a",9001,777,0,25);
        JSONArray a=t.chart("a",0,9000).getJSONArray("h");
        assertEquals(800,a.getInt(23));assertEquals(401,a.getInt(22));
        assertEquals(Timeline.EMPTY,a.getInt(21));assertEquals(24,a.length());
        assertEquals(2,t.chart("a",1,9000).getJSONArray("h").getInt(23));
    }
    @Test public void selectedRoomOnlyCachedCompactAndBounded()throws Exception{
        Hub h=new Hub(Arrays.asList(room(0),room(1),room(4)));
        AtomicInteger reads=new AtomicInteger(),version=new AtomicInteger();
        Timeline t=new Timeline();
        int n=10000;
        for(int i=0;i<1440;i++){
            t.put("r",n-i,743,12,-146);t.put("z",n-i,24,32);
        }
        h.history=new Hub.History(){
            public long version(){return version.get();}
            public JSONObject read(String id,int index,long tick)throws JSONException{
                reads.incrementAndGet();assertEquals(room(0).id,id);
                return t.chart(index>=3?"z":"r",index>=3?index-3:index,n).put("out",2);
            }
        };
        JSONObject q=new JSONObject().put("v",2).put("op","get").put("id","123456789012345678").put("j",1).put("h",1).put("l",1);
        assertFalse(new JSONObject(h.handle(q.toString())).has("g"));
        q.remove("l");
        assertFalse(new JSONObject(h.handle(q.put("a",1).put("u",room(4).id).toString())).has("g"));
        assertEquals(0,reads.get());
        String req=q.put("a",0).put("u",room(0).id).toString();
        String first=h.handle(req);
        JSONObject watch=new JSONObject(first);
        assertEquals(2,watch.getInt("v"));
        assertFalse(watch.has("h"));
        JSONArray plots=watch.getJSONArray("g");
        assertEquals(8,plots.length());
        for(int i=0;i<7;i++)assertEquals(i<4?12:24,plots.getJSONArray(i).length());
        assertEquals("[743,743,-150,-150,12,24,32]",plots.getJSONArray(7).toString());
        String phoneRequest=new JSONObject(req).put("v",1).toString();
        JSONArray packet=new JSONObject(h.phone(phoneRequest)).getJSONArray("h");
        assertEquals(5,reads.get());
        for(int i=0;i<5;i++)assertEquals(26,packet.getString(i).split(",",-1).length);
        assertEquals("-15",packet.getString(1).split(",")[0]);
        assertEquals("-15",packet.getString(1).split(",")[2]);
        assertEquals(2,packet.getInt(5));
        int bytes=first.getBytes(StandardCharsets.UTF_8).length;
        assertTrue(bytes<=1024);
        long start=System.nanoTime();
        for(int i=0;i<100;i++)assertNotNull(h.handle(req));
        assertEquals(5,reads.get());
        long cached=(System.nanoTime()-start)/100000;
        start=System.nanoTime();
        for(int i=0;i<100;i++){version.incrementAndGet();assertNotNull(h.handle(req));}
        System.out.println("dial+history bytes "+bytes+", warm mean us "+cached+", invalidated mean us "+(System.nanoTime()-start)/100000);
        assertEquals(505,reads.get());
        t.forget("r");t.forget("z");version.incrementAndGet();
        String empty=h.handle(req);
        assertTrue(empty.length()<first.length());
        assertEquals(26,new JSONObject(h.phone(phoneRequest)).getJSONArray("h").getString(0).split(",",-1).length);
        System.out.println("empty bytes "+empty.getBytes(StandardCharsets.UTF_8).length);
        assertFalse(new JSONObject(h.handle(q.put("j",0).toString())).has("g"));
    }
    @Test public void metadataAndSplitChartStayOnPhone()throws Exception{
        Hub h=new Hub(Arrays.asList(room(0),room(4)));
        AtomicInteger historyReads=new AtomicInteger();
        h.history=new Hub.History(){
            public JSONObject read(String id,int index,long tick){
                throw new AssertionError("Unexpected breezer history request");
            }
            public JSONArray acChart(String id,long tick){
                assertEquals(room(4).id,id);historyReads.incrementAndGet();
                JSONArray line=new JSONArray();
                for(int i=0;i<24;i++)line.put(i+11);
                return new JSONArray().put(line).put(line);
            }
        };
        JSONObject q=new JSONObject().put("v",1).put("op","get").put("id","58").put("a",1).put("l",1).put("h",1);
        assertFalse(new JSONObject(h.phone(q.toString())).has("acChart"));
        q.remove("l");q.put("u",room(4).id);
        assertFalse(new JSONObject(h.handle(new JSONObject(q.toString()).put("v",2).toString())).has("info"));
        assertEquals(0,historyReads.get());
        JSONObject got=new JSONObject(h.phone(q.toString()));
        assertTrue(got.has("info"));
        assertEquals(24,got.getJSONArray("acChart").getJSONArray(0).length());
        assertEquals(1,historyReads.get());
        q.remove("h");
        assertFalse(new JSONObject(h.phone(q.toString())).has("acChart"));
        assertEquals(1,historyReads.get());h.close();
    }
    private JSONObject site(int id,double y,int indoor,String timestamp)throws Exception{
        return new JSONObject().put("sensor",new JSONObject().put("id",id))
            .put("location",new JSONObject().put("latitude",y).put("longitude",39.89).put("indoor",indoor))
            .put("timestamp",timestamp).put("sensordatavalues",new JSONArray()
                .put(new JSONObject().put("value_type","P1").put("value","19.0"))
                .put(new JSONObject().put("value_type","P2").put("value","4.7")));
    }
    @Test public void nearestFreshOutdoorStationOnly()throws Exception{
        String now="2026-03-08 10:00:00";
        Outdoor detector=new Outdoor(57.63,39.89,true);
        JSONArray data=new JSONArray().put(site(1,57.63,1,now)).put(site(2,57.63,0,"2026-03-07 10:02:00"))
            .put(site(3,58.1,0,now)).put(site(4,57.63,0,now).put("sensordatavalues",new JSONArray()));
        assertNull(detector.nearest(data,Outdoor.minute(now)));
        data.put(site(5,57.69,0,now)).put(site(6,57.64,0,now)).put(site(7,57.66,0,now));
        Outdoor.Reading r=detector.nearest(data,Outdoor.minute(now));
        assertEquals(6,r.sensor);assertEquals(5,r.fine);assertEquals(19,r.coarse);
        assertEquals(1.11,r.km,.02);
    }
}
