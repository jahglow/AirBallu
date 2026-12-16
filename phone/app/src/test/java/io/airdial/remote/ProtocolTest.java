package io.airdial.remote;

import org.junit.Test;
import org.json.JSONObject;
import java.security.GeneralSecurityException;
import java.nio.charset.StandardCharsets;
import java.util.*;
import static io.airdial.remote.Unit.hex;
import static org.junit.Assert.*;

public class ProtocolTest {
    private static final String LINK="rusklimat://device-share/rusclimate/59/11:22:33:44:55:66?token=000102030405060708090a0b0c0d0e0f&name=test";
    private static final String REMOTE="546216cdd2d065e9753b8ea221ed5138382191df9a32eaaed1805836d6728035";
    @Test public void vectorsFromPySyncleo042() throws Exception {
        Codec codec=new Codec(hex(REMOTE),hex("000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f"));
        assertArrayEquals(hex("00013100005f2838213e6fbad11a5e7b3d9d824dc96e7a76ea14b2e54a62258fb6adc5408f2f5867443771f1351148bc11c54ecee4"),
            codec.hello(Unit.parse("Детская",LINK).token));
        assertArrayEquals(hex("ab01100051af711e7a96defc4c8f0a1a543a6fc1"),codec.encode(171,1,hex("0f04")));
        assertArrayEquals(hex("ac01100037a1f2fd2acba59ffac33abdbdf4ad9f"),codec.encode(172,1,hex("021000")));
        assertArrayEquals(hex("ad011000a2d4b6103b20b5d0e3bef0de164738a4"),codec.encode(173,1,hex("0103")));
        assertArrayEquals(hex("ae011000bb4f95d652428ad7c035b065b5efc012"),codec.encode(174,1,hex("420101020003")));
        assertArrayEquals(hex("af011000ddd1e7a426be249543d5bd3b0209b6ee"),codec.encode(175,1,hex("0b0500")));
        assertArrayEquals(hex("05001000430120dcf625a1cde6c57b6584879114"),codec.encode(5,0));
        assertArrayEquals(hex("021000"),codec.decode(hex("09011000dc3796d7943327e36850e083188971ce")));
        for(String bad:new String[]{"","ffffff","09010f00dc3796d7943327e36850e083188971ce","09011000dc3796d7943327e36850e083188971cd"})
            assertThrows(GeneralSecurityException.class,()->codec.decode(hex(bad.isEmpty()?"00":bad)));
    }
    @Test public void reusedPacketDoesNotReadPreviousTail()throws Exception{
        Codec codec=new Codec(hex(REMOTE),hex("000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f"));
        byte[] frame=hex("09011000dc3796d7943327e36850e083188971ce");
        byte[] reuse=Arrays.copyOf(frame,4096);Arrays.fill(reuse,frame.length,reuse.length,(byte)91);
        assertArrayEquals(hex("021000"),codec.decode(reuse,frame.length));
        for(int n:new int[]{0,3,19,21,4097})assertThrows(GeneralSecurityException.class,()->codec.decode(reuse,n));
    }
    @Test public void eightDevicesAndCityRoundTripAtDailyCapacity()throws Exception{
        Timeline t=new Timeline();
        Set<String> ids=new HashSet<>();
        for(int i=0;i<9;i++){
            String id="x"+i;ids.add(id);
            for(int j=0;j<Timeline.SLOTS;j++){
                long tick=1440+j;
                if(i<4)t.put(id,tick,500+j,3,-50+i);
                else if(i<8&&j%5==0)t.put(id,tick,1,3,245,21);
                else if(i==8&&j%60==0)t.put(id,tick,16,24);
            }
        }
        String encoded=t.save(2879);
        assertEquals(6936,new org.json.JSONArray(encoded.substring(1)).length());
        Timeline loaded=new Timeline();loaded.load(encoded,ids);
        assertEquals(-50,loaded.chart("x0",2,2879).getInt("now"));
        assertEquals(1939,loaded.chart("x3",0,2879).getInt("now"));
        assertEquals(288,loaded.recentAc("x7",2879).size());
        assertEquals(24,loaded.chart("x8",1,2879).getInt("now"));
        assertEquals("m[]",loaded.save(4319));
    }
    @Test public void linkAndMatching() {
        Unit u=Unit.parse("Офис","Ссылка "+LINK);
        assertEquals("112233445566",u.mac);
        Map<String,String> txt=new HashMap<>();
        txt.put("macaddr",u.mac); txt.put("devtype","59"); txt.put("protocol","3");
        txt.put("curve","29"); txt.put("public",REMOTE);
        assertArrayEquals(hex(REMOTE),u.key(txt));
        txt.put("protocol","2"); assertArrayEquals(hex(REMOTE),u.key(txt));
        txt.put("macaddr","112233445567"); assertThrows(IllegalArgumentException.class,()->u.key(txt));
        txt.put("macaddr",u.mac); txt.put("protocol","1");
        assertThrows(IllegalArgumentException.class,()->u.key(txt));
        for(String invalid:new String[]{LINK.replace("/59/","/3/"), LINK.replace("token=","token=z"),LINK.replace("rusclimate","polaris")})
            assertThrows(IllegalArgumentException.class,()->Unit.parse("Офис",invalid));
    }
    @Test public void type59Controls() {
        State s=new State();
        assertNull(s.write("s",3)); s.report(hex("0101")); s.report(hex("0f02")); s.report(hex("021000"));
        assertArrayEquals(hex("0f08"),s.write("s",8)); assertNull(s.write("s",0)); assertNull(s.write("s",9));
        assertArrayEquals(hex("021900"),s.write("t",25)); assertNull(s.write("t",4)); assertNull(s.write("t",26));
        assertArrayEquals(hex("0103"),s.write("m",3)); assertNull(s.write("m",5));
        s.report(hex("0102")); assertNull(s.write("s",3));
        s.report(hex("42000000")); assertNull(s.write("t",18));
        s.report(hex("2101")); assertNull(s.write("u",0)); s.report(hex("42000101"));
        assertArrayEquals(hex("2100"),s.write("u",0));
        s.report(hex("2601")); assertArrayEquals(hex("2600"),s.write("r",0));
        s.report(hex("0b0100")); assertEquals(1,s.get("l"));assertNull(s.write("l",1));
        for(int v:new int[]{0,2,3,4,5})assertArrayEquals(new byte[]{11,(byte)v,0},s.write("l",v));
        s.report(hex("4201000201035a")); assertArrayEquals(hex("4201000301035a"),s.write("n",3));
        assertArrayEquals(hex("4201000201015a"),s.write("a",1));
        assertArrayEquals(hex("0100"),s.write("p",0)); s.report(hex("0100"));
        assertArrayEquals(hex("4201010201035a"),s.write("p",1)); assertNull(s.write("t",18));
        s.report(hex("42010002")); assertNull(s.write("p",1));
    }
    @Test public void separateFilterAndDisplayCommands() {
        State s=new State();s.report(hex("0102"));
        assertNull(s.write("F",100));assertNull(s.write("d",1));
        s.report(hex("2249001500"));
        assertEquals(73,s.filter);assertEquals(21,s.prefilter);
        assertArrayEquals(hex("2200006400"),s.write("F",100));
        assertArrayEquals(hex("2264000000"),s.write("P",100));
        assertNull(s.write("P",0));assertNull(s.write("F",1));
        s.report(hex("2264000000"));assertNull(s.write("F",100));assertNotNull(s.write("P",100));
        s.report(hex("2200006500"));assertNull(s.write("F",100));assertNull(s.write("P",100));
        s.report(hex("221600"));assertEquals(-1,s.filter);assertEquals(-1,s.prefilter);
        s.report(hex("1c00"));assertEquals(0,s.get("d"));assertArrayEquals(hex("1c01"),s.write("d",1));
        s.report(hex("1c01"));assertEquals(1,s.get("d"));assertArrayEquals(hex("1c00"),s.write("d",0));
        s.report(hex("1cff"));assertNull(s.write("d",0));
    }
    @Test public void minuteCadenceAndLegacyHistory() throws Exception {
        Timeline t=new Timeline();
        t.load("[[\"x\",1000,700,7,160]]",Collections.singleton("x"));
        assertEquals(5,t.chart("x",0,5005).getInt("age"));
        t.put("x",5001,900,5,-3);
        assertEquals(800,t.chart("x",0,5059).getJSONArray("h").getInt(23));
        assertEquals(900,t.chart("x",0,5060).getJSONArray("h").getInt(23));
        assertEquals(700,t.chart("x",0,5060).getJSONArray("h").getInt(22));
        assertEquals(900,t.chart("x",0,6440).getInt("now"));
        assertEquals(-1000,t.chart("x",0,6441).getInt("now"));
    }
    @Test public void chartAggregationAndIntake() throws Exception {
        State s=new State();
        s.report(hex("14fb14")); assertEquals(-52,s.intake);
        s.report(hex("1400b2")); assertEquals(-5,s.intake);
        Timeline db=new Timeline();
        db.put("room",1000,700,7,160); db.put("room",1001,800,9,170);
        db.put("room",1000-120,900,5,-12);
        db.put("room",1000-599,820,5,-1000);
        db.put("other",1001,1400,30,170);
        Timeline copy=new Timeline();
        copy.load(db.save(1001),Collections.singleton("room"));
        JSONObject chart=copy.chart("room",0,1001);
        assertEquals(24,chart.getJSONArray("h").length());
        assertEquals(750,chart.getJSONArray("h").getInt(23));
        assertEquals(-1000,chart.getJSONArray("h").getInt(22));
        assertEquals(900,chart.getJSONArray("h").getInt(21));
        assertEquals(-1000,chart.getJSONArray("h").getInt(0));
        assertEquals(-1000,copy.chart("other",0,1001).getInt("now"));
        assertEquals(-12,copy.chart("room",2,1001).getJSONArray("h").getInt(21));
        assertEquals(-1000,copy.chart("room",0,2441).getInt("now"));
        Unit u=Unit.parse("Офис",LINK);
        Hub h=new Hub(Collections.singletonList(u));
        h.history=(key,metric,tick)->copy.chart("room",metric,1001);
        String result=h.handle(new JSONObject().put("v",1).put("id","810").put("op","history").put("d",u.id).put("z",0).toString());
        assertTrue(result.getBytes(StandardCharsets.UTF_8).length<=1024);
        assertEquals(800,new JSONObject(result).getInt("now"));
        JSONObject request=new JSONObject().put("v",1).put("id","811").put("op","history").put("d",u.id).put("z",5);
        String panel=h.handle(request.toString());
        assertTrue(panel.getBytes(StandardCharsets.UTF_8).length<=1024);
        JSONObject packet=new JSONObject(panel);
        assertEquals(750,packet.getJSONObject("a").getJSONArray("h").getInt(23));
        assertEquals(8,packet.getJSONObject("b").getJSONArray("h").getInt(23));
        assertEquals(9,packet.getJSONObject("b").getInt("now"));
        packet=new JSONObject(h.handle(request.put("z",6).toString()));
        assertEquals(750,packet.getJSONObject("a").getJSONArray("h").getInt(23));
        assertEquals(165,packet.getJSONObject("b").getJSONArray("h").getInt(23));
        assertEquals(170,packet.getJSONObject("b").getInt("now"));
        assertNull(h.handle(request.put("z",8).toString()));
    }
    @Test public void particlesInOneBoundedReply() throws Exception {
        Unit room=Unit.parse("Офис",LINK);
        Hub hub=new Hub(Collections.singletonList(room));
        Timeline t=new Timeline();
        Set<Long> times=new HashSet<>();
        hub.history=(id,index,tick)->{
            times.add(tick);
            assertEquals(room.id,id);
            return index>=3?t.chart("city",index-3,2000):t.chart(id,index,2000);
        };
        String query=new JSONObject().put("v",1).put("id","123456789012345678").put("op","history")
            .put("d",room.id).put("z",7).toString();
        for(boolean filled:new boolean[]{false,true}){
            if(filled)for(int i=0;i<24;i++){
                t.put(room.id,2000-i*60,650,65534,156);
                t.put("city",2000-i*60,9998,9999);
            }
            times.clear();
            String result=hub.handle(query);
            assertNotNull(result);assertTrue(result.getBytes(StandardCharsets.UTF_8).length<=1024);
            assertEquals(1,times.size());
            JSONObject reply=new JSONObject(result);assertEquals(7,reply.getInt("z"));
            assertEquals(filled?65534:Timeline.EMPTY,reply.getJSONObject("a").getInt("now"));
            assertEquals(filled?9998:Timeline.EMPTY,reply.getJSONObject("b").getJSONArray("h").getInt(23));
            assertEquals(filled?9999:Timeline.EMPTY,reply.getJSONObject("c").getJSONArray("h").getInt(0));
        }
        hub.close();
    }
    @Test public void boundedAndPrivate() throws Exception {
        List<Unit> rooms=new ArrayList<>();
        for(int i=1;i<=4;i++) rooms.add(Unit.parse("Большая детск"+i,LINK.replace("11:22","1"+i+":22")));
        Hub hub=new Hub(rooms);
        String raw=hub.handle("{\"v\":1,\"id\":\"1\",\"op\":\"get\"}");
        assertTrue(raw.getBytes(StandardCharsets.UTF_8).length<1024);
        assertFalse(raw.contains("00010203")); assertFalse(raw.contains("112233445566"));
        assertEquals(4,new JSONObject(raw).getJSONArray("r").length());
        assertNull(hub.handle("invalid"));
        assertNull(hub.handle("{\"v\":1,\"id\":\"abc\",\"op\":\"get\"}"));
        assertEquals("locked",hub.change(rooms.get(0).id,"s",3,2));
        hub.enable(true); assertEquals("offline",hub.change(rooms.get(0).id,"s",3,2));
        hub.close();
    }
}
