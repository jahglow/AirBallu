package io.airdial.remote;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;
import org.junit.Test;
import static org.junit.Assert.*;

public class AcTest {
    private static final String LINK="rusklimat://device-share/rusclimate/20/123456789abc?token=000102030405060708090a0b0c0d0e0f"
        +"&name=Ballu%20Olympio%20Legend&deviceRoom=%D0%97%D0%B0%D0%BB&attributes_model=ballu_olympio_legend";
    private static final Unit ac=Unit.parse("",LINK);
    private static final Unit supply=new Unit("23456789","Зал","123456789abd",new byte[16]);
    private static JSONObject list(Hub hub,int group)throws Exception{
        return new JSONObject(hub.handle(new JSONObject().put("v",2).put("op","get").put("id","77").put("a",group).toString()));
    }
    @Test public void typedStorageAndOldFormat()throws Exception{
        assertTrue(ac.ac());assertEquals("Зал",ac.name);assertEquals(ac.name,Unit.roomFromLink(LINK));
        assertTrue(Unit.edit(ac,"Зал 2","").ac());
        assertThrows(IllegalArgumentException.class,()->Unit.parse("",LINK.replace("ballu_olympio_legend","other")));
        assertThrows(IllegalArgumentException.class,()->Unit.edit(ac,"",LINK.replace("/20/","/59/")));
        Map<String,String> txt=new HashMap<>();
        txt.put("mac",ac.mac);txt.put("devtype","20");txt.put("protocol","2");txt.put("curve","29");
        txt.put("public","a".repeat(64));assertEquals(32,ac.key(txt).length);
        txt.put("devtype","59");assertThrows(IllegalArgumentException.class,()->ac.key(txt));
        ByteArrayOutputStream body=new ByteArrayOutputStream();
        DataOutputStream out=new DataOutputStream(body);
        out.writeUTF(supply.id);out.writeUTF(supply.name);out.writeUTF(supply.mac);out.write(supply.token);
        ac.write(out);
        DataInputStream in=new DataInputStream(new ByteArrayInputStream(body.toByteArray()));
        assertFalse(Unit.read(in).ac());assertTrue(Unit.read(in).ac());assertEquals(0,in.available());
        List<Unit> rooms=Backup.merge(List.of(supply),List.of(ac));
        char[] pass="testpass".toCharArray();
        for(int i=1;i<4;i++)for(int type:new int[]{59,20})
            rooms.add(new Unit("aaaaa"+type+i,"д".repeat(31)+i,"000000000"+type+i,new byte[16],type));
        List<Unit> saved=Backup.decode(Backup.encode(rooms,pass),pass);
        assertEquals(8,saved.size());assertEquals(ac.id,saved.get(1).id);assertTrue(saved.get(1).ac());
        Hub hub=new Hub(saved);
        for(int a=0;a<2;a++){
            JSONObject reply=list(hub,a);
            assertEquals(4,reply.getJSONArray("r").length());
            assertTrue(reply.toString().getBytes(StandardCharsets.UTF_8).length<=1024);
            assertEquals(a==1?7:16,reply.getJSONArray("r").getJSONArray(0).length());
        }
        assertThrows(IOException.class,()->Backup.merge(saved,List.of(new Unit("12345678","Пятая","234567890123",new byte[16],20))));
    }
    @Test public void flagsAndBoundaries(){
        AcState s=new AcState(0,m->{});
        assertEquals(2,s.last);
        for(String hex:new String[]{"0102","021800","0f00","420001000100fe","42010001aa","1801","3100","3200","1c01"})s.report(Unit.hex(hex));
        assertEquals("[1,0,1,0,0,1,1,0,0,1,-1,-1]",s.settings().toString());
        assertArrayEquals(Unit.hex("420000000100fe"),s.write("h",0));
        assertArrayEquals(Unit.hex("420001010100fe"),s.write("v",1));
        assertArrayEquals(Unit.hex("420001000000fe"),s.write("e",0));
        assertNull(s.write("g",1));
        s.report(Unit.hex("0100"));
        assertArrayEquals(Unit.hex("420001000101fe"),s.write("g",1));
        s.report(Unit.hex("0102"));
        assertArrayEquals(Unit.hex("42010000aa"),s.write("q",0));
        assertNull(s.write("c",1));assertNull(s.write("m",1));assertNull(s.write("F",100));
        assertNull(s.write("s",4));assertNull(s.write("t",15));assertNull(s.write("t",33));
        assertArrayEquals(Unit.hex("0f03"),s.write("s",3));assertArrayEquals(Unit.hex("022000"),s.write("t",32));
        assertArrayEquals(Unit.hex("1800"),s.write("i",0));assertArrayEquals(Unit.hex("3101"),s.write("u",1));
        assertArrayEquals(Unit.hex("3201"),s.write("n",1));assertArrayEquals(Unit.hex("1c00"),s.write("d",0));
        s.report(Unit.hex("420000"));assertNull(s.write("h",1));
        s.report(Unit.hex("4200ff010101"));assertNull(s.write("h",1));
        s.report(Unit.hex("0100"));assertArrayEquals(Unit.hex("42010101aa"),s.write("c",1));
        assertNull(s.write("s",3));assertNull(s.write("q",1));
    }
    @Test public void fanOnlyTurboAndSafetyInterlocks(){
        State b=new State();
        b.report(Unit.hex("0f09"));assertEquals(-1,b.get("s"));
        b.report(Unit.hex("0104"));assertEquals(9,b.get("s"));assertNull(b.write("s",9));
        b.report(Unit.hex("0102"));assertEquals(-1,b.get("s"));
        b.report(Unit.hex("0f08"));assertEquals(8,b.get("s"));
        AcState s=new AcState(0,m->{});
        for(String hex:new String[]{"0105","0f01","420000000000","3100","3200"})s.report(Unit.hex(hex));
        assertNull(s.write("s",0));assertNotNull(s.write("s",1));
        for(String k:new String[]{"u","n","e","g"})assertNull(s.write(k,1));
        s.report(Unit.hex("0104"));assertNull(s.write("e",1));assertNotNull(s.write("u",1));
        s.report(Unit.hex("3101"));assertNull(s.write("n",1));
        s.report(Unit.hex("3100"));assertNotNull(s.write("n",1));
        s.report(Unit.hex("3201"));assertNull(s.write("u",1));assertNotNull(s.write("n",0));
    }
    @Test public void optionalBeepAndLightStayIndependent()throws Exception{
        AcState s=new AcState(0,m->{});
        s.report(Unit.hex("0102"));s.report(Unit.hex("1c01"));s.report(Unit.hex("42010001"));
        assertNull(s.write("b",0));
        s.report(Unit.hex("0901"));
        assertArrayEquals(Unit.hex("0900"),s.write("b",0));
        assertArrayEquals(Unit.hex("1c00"),s.write("d",0));
        s.report(Unit.hex("0900"));assertEquals(1,s.get("d"));assertEquals(1,s.get("q"));
        assertArrayEquals(Unit.hex("0901"),s.write("b",1));
        s.report(Unit.hex("0902"));assertNull(s.write("b",0));
        s.report(Unit.hex("090001"));assertNull(s.write("b",1));
        s.report(Unit.hex("0703"));assertEquals(3,s.settings().getInt(11));assertNull(s.write("error",0));
    }
    @Test public void minuteScheduleAndAcStorage()throws Exception{
        Timeline.Schedule schedule=new Timeline.Schedule();
        assertEquals(300000L,schedule.start(0));
        assertFalse(schedule.overdue(299999L));
        assertTrue(schedule.overdue(300000L));
        Timeline t=new Timeline();
        t.put(ac.id,2500,2,3,242,22);t.put(ac.id,2505,0,0,Timeline.EMPTY,23);
        t.put(supply.id,2505,900,8,183);
        Timeline read=new Timeline();
        read.load(t.save(2505),Set.of(ac.id,supply.id));
        List<int[]> log=read.recentAc(ac.id,2510);
        assertEquals(2,log.size());assertArrayEquals(new int[]{5,0,0,Timeline.EMPTY,23},log.get(0));
        assertArrayEquals(new int[]{10,2,3,242,22},log.get(1));
        assertEquals(900,read.chart(supply.id,0,2510).getInt("now"));
        assertTrue(read.recentAc(ac.id,2505+1440).isEmpty());
    }
    @Test public void co2Boundaries(){
        assertEquals(0xff00b377,MainActivity.readingColor(799,true));
        assertEquals(0xffeb933d,MainActivity.readingColor(800,true));
        assertEquals(0xffeb933d,MainActivity.readingColor(1199,true));
        assertEquals(0xffe64548,MainActivity.readingColor(1200,true));
        assertEquals(0xff00b377,MainActivity.readingColor(9,false));
        assertEquals(0xffeb933d,MainActivity.readingColor(10,false));
        assertEquals(0xffe64548,MainActivity.readingColor(36,false));
    }
    @Test public void liveExternalChangesAndSmallReplies()throws Exception{
        Hub hub=new Hub(List.of(supply,ac));
        try(LoopbackTest.Device device=new LoopbackTest.Device();LoopbackTest.Device breezer=new LoopbackTest.Device()){
            Channel c=hub.units.get(1);
            breezer.handshake(hub.units.get(0),15,4);device.handshake(c,20,2);
            JSONObject query=new JSONObject().put("v",2).put("op","get").put("id","1001")
                .put("a",1).put("u",ac.id).put("f",1);
            JSONObject first=new JSONObject(hub.handle(query.toString()));
            query.put("c",first.getInt("c")).put("id","1002");
            JSONObject repeat=new JSONObject(hub.handle(query.toString()));
            assertFalse(repeat.has("r"));assertEquals(first.getInt("c"),repeat.getInt("n"));
            assertTrue(repeat.toString().getBytes(StandardCharsets.UTF_8).length<50);
            device.emit("021700");device.receive();device.emit("0901");device.receive();
            device.emit("141732");device.receive();
            assertArrayEquals(new int[]{1,2,235,23},c.sample());
            JSONObject changed=new JSONObject(hub.handle(query.toString()));
            assertEquals(23,changed.getJSONArray("r").getJSONArray(0).getInt(4));
            assertEquals(1,changed.getJSONArray("f").getInt(10));
            query.put("c",changed.getInt("c"));
            breezer.emit("141200");breezer.receive();
            JSONObject air=new JSONObject(hub.handle(query.toString()));
            assertEquals(180,air.getJSONArray("r").getJSONArray(0).getInt(6));
            query.put("c",air.getInt("c"));hub.enable(true);
            assertEquals(1,new JSONObject(hub.handle(query.toString())).getInt("w"));
            assertEquals("stale",c.change("t",20,16));
            send(device,c,"b",0,1,"0900");
            c.sleep();assertNull(c.sample());assertFalse(c.hasSample());
            assertEquals(-1,new JSONObject(hub.handle(query.toString())).getJSONArray("r").getJSONArray(0).getInt(2));
        } finally {hub.close();}
    }
    private void send(LoopbackTest.Device device,Channel c,String key,int x,int old,String frame)throws Exception{
        CompletableFuture<String> r=CompletableFuture.supplyAsync(()->c.change(key,x,old));
        device.next(frame,true);assertEquals("",r.get(2,TimeUnit.SECONDS));
    }
    @Test public void manualReloadReadsNewStateWithoutSendingAWrite()throws Exception{
        Hub hub=new Hub(List.of(ac));
        Channel c=hub.units.get(0);
        try(LoopbackTest.Device device=new LoopbackTest.Device()){
            device.handshake(c,20,1);
            JSONObject query=new JSONObject().put("v",2).put("op","get").put("id","45")
                .put("a",1).put("u",ac.id).put("j",1);
            JSONObject first=new JSONObject(hub.handle(query.toString()));
            assertEquals(1,first.getJSONArray("r").getJSONArray(0).getInt(3));
            query.put("j",2).put("id","46");
            assertEquals(1,new JSONObject(hub.phone(new JSONObject(query.toString()).put("v",1).toString())).getJSONArray("r").getJSONArray(0).getInt(3));
            assertTrue(c.connected());
            device.emit("0f03");device.receive();
            JSONObject updated=new JSONObject(hub.handle(query.toString()));
            assertEquals(3,Hub.opening(hub,List.of(ac)).getJSONArray("o").getJSONArray(0).getInt(3));
            assertEquals(-1,Hub.opening(null,List.of(ac)).getJSONArray("o").getJSONArray(0).getInt(2));
            assertEquals(3,updated.getJSONArray("r").getJSONArray(0).getInt(3));
            assertEquals(0,device.count);assertFalse(hub.enabled());
        } finally {hub.close();}
    }
    @Test public void bothListsOneMessageAndConditionalReads()throws Exception{
        List<Unit> rooms=new ArrayList<>();
        for(int i=0;i<8;i++){
            String id="1000000"+i;
            rooms.add(new Unit(id,"屋".repeat(31)+i,"00000000000"+i,new byte[16],i<4?59:20));
        }
        Hub hub=new Hub(rooms);
        try{
            JSONObject q=new JSONObject().put("v",2).put("op","get").put("id","112233445566778899").put("l",1);
            String raw=hub.handle(q.toString());
            assertTrue(raw.getBytes(StandardCharsets.UTF_8).length<=1024);
            JSONObject pages=new JSONObject(raw);
            for(String key:List.of("r","o")){
                JSONArray list=pages.getJSONArray(key);
                assertEquals(4,list.length());assertEquals(key.equals("r")?16:7,list.getJSONArray(0).length());
                assertEquals(key.equals("r")?"10000000":"10000004",list.getJSONArray(0).getString(0));
            }
            q.put("c",pages.getInt("c")).put("a",1);
            assertEquals(pages.getInt("c"),new JSONObject(hub.handle(q.toString())).getInt("n"));
            q.put("b",1);
            String withIcons=hub.handle(q.toString());
            assertTrue(withIcons.getBytes(StandardCharsets.UTF_8).length<=1024);
            assertEquals(8,new JSONObject(withIcons).getJSONArray("o").getJSONArray(0).length());
            q.remove("l");q.put("u","10000004");
            JSONObject room=new JSONObject(hub.handle(q.toString()));
            assertFalse(room.has("o"));assertEquals(rooms.get(4).name,room.getJSONArray("r").getJSONArray(0).getString(1));
        } finally {hub.close();}
    }
    @Test public void splitOverviewUsesOnlyReportedEnabledFlags()throws Exception{
        Hub hub=new Hub(List.of(ac));
        Channel c=hub.units.get(0);
        try(LoopbackTest.Device device=new LoopbackTest.Device()){
            device.handshake(c,20,2);
            JSONObject q=new JSONObject().put("v",2).put("op","get").put("id","900").put("l",1).put("b",1);
            JSONObject base=new JSONObject(hub.handle(q.toString()));
            assertEquals(0,base.getJSONArray("o").getJSONArray(0).getInt(7));
            q.put("c",base.getInt("c"));
            for(String frame:new String[]{"1c01","0901","42010100"}){device.emit(frame);device.receive();}
            assertEquals(base.getInt("c"),new JSONObject(hub.handle(q.toString())).getInt("n"));
            for(String frame:new String[]{"420001010101","42010001","1801","3101","3201"}){device.emit(frame);device.receive();}
            JSONObject all=new JSONObject(hub.handle(q.toString()));
            assertEquals(255,all.getJSONArray("o").getJSONArray(0).getInt(7));
            device.emit("1800");device.receive();
            q.put("c",all.getInt("c"));
            JSONObject changed=new JSONObject(hub.handle(q.toString()));
            assertEquals(223,changed.getJSONArray("o").getJSONArray(0).getInt(7));
            device.emit("0100");device.receive();
            JSONObject off=new JSONObject(hub.handle(q.toString()));
            assertEquals(0,off.getJSONArray("o").getJSONArray(0).getInt(7));
            assertEquals(0,device.count);
        } finally {hub.close();}
    }
    @Test public void onlyInstalledGroupsAreListed()throws Exception{
        for(Unit u:List.of(supply,ac)){
            Hub single=new Hub(List.of(u));
            JSONObject q=new JSONObject().put("v",2).put("op","get").put("id","812").put("l",1);
            JSONObject groups=new JSONObject(single.handle(q.toString()));
            assertEquals(u.ac()?0:1,groups.getJSONArray("r").length());
            assertEquals(u.ac()?1:0,groups.getJSONArray("o").length());single.close();
        }
    }
    @Test public void startingFromOffRestoresModeDefaultsAndCombinesTheDrag()throws Exception{
        Hub hub=new Hub(List.of(ac));
        Channel c=hub.units.get(0);
        try(LoopbackTest.Device d=new LoopbackTest.Device()){
            d.handshake(c,20,2);hub.enable(true);
            send(d,c,"O",0,1,"0100");
            // Mode selection alone. Firmware loads its own target and fan on startup.
            CompletableFuture<String> first=CompletableFuture.supplyAsync(()->c.change("A",4,0));
            d.next("0104",true);
            d.emit("021900");d.emit("0f00");
            d.next("021000",true);d.next("0f02",true);
            assertEquals("",first.get(2,TimeUnit.SECONDS));
            assertArrayEquals(new int[]{4,2,160,16},c.sample());
            send(d,c,"O",0,4,"0100");
            // One P2P request covers both the mode and the new target.
            JSONObject q=new JSONObject().put("v",2).put("op","set").put("a",1).put("d",ac.id)
                .put("u",ac.id).put("id","456").put("k","t3").put("old",16).put("x",23);
            CompletableFuture<String> reply=CompletableFuture.supplyAsync(()->hub.handle(q.toString()));
            d.next("0103",true);d.next("021700",true);
            assertEquals("",new JSONObject(reply.get(2,TimeUnit.SECONDS)).getString("e"));
            assertArrayEquals(new int[]{3,2,160,23},c.sample());
            assertEquals("",new JSONObject(hub.handle(q.toString())).getString("e"));
            send(d,c,"O",0,3,"0100");
            CompletableFuture<String> fan=CompletableFuture.supplyAsync(()->c.change("s3",0,2));
            d.next("0103",true);d.next("0f00",true);
            assertEquals("",fan.get(2,TimeUnit.SECONDS));
            assertArrayEquals(new int[]{3,0,160,23},c.sample());
            assertEquals(10,d.count);
            send(d,c,"O",0,3,"0100");
            assertEquals("unsupported",c.change("s5",0,0));
            CompletableFuture<String> vent=CompletableFuture.supplyAsync(()->c.change("A",5,0));
            d.next("0105",true);d.next("0f01",true);
            assertEquals("",vent.get(2,TimeUnit.SECONDS));
            assertArrayEquals(new int[]{5,1,160,23},c.sample());
        } finally {hub.close();}
    }
    @Test public void offDragRequiresARealChangeAndConfirmedPower()throws Exception{
        Hub hub=new Hub(List.of(ac));
        Channel c=hub.units.get(0);
        try(LoopbackTest.Device d=new LoopbackTest.Device()){
            d.handshake(c,20,1);
            assertEquals("locked",c.change("s2",2,1));
            hub.enable(true);assertEquals("stale",c.change("s2",2,1));
            send(d,c,"O",0,1,"0100");
            assertEquals("stale",c.change("t2",21,19));
            assertEquals("unsupported",c.change("s2",4,1));
            assertEquals("unsupported",c.change("s0",2,1));
            assertEquals("unsupported",c.change("t5",33,16));
            assertEquals("unsupported",c.change("t",21,16));
            assertEquals("",c.change("s2",1,1));
            CompletableFuture<String> result=CompletableFuture.supplyAsync(()->c.change("s4",3,1));
            d.next("0104",false); // transport ACK, no device report
            assertEquals("busy",c.change("O",1,0));
            assertEquals("unconfirmed",result.get(4,TimeUnit.SECONDS));
            assertEquals(0,c.row().getInt(2));
            send(d,c,"A",2,0,"0102");
            assertEquals(3,d.count);
        } finally {hub.close();}
    }
    @Test public void actualWireAndPairing()throws Exception {
        Map<String,Integer> memory=new HashMap<>();
        Hub hub=new Hub(List.of(supply,ac,new Unit("12344321","Другой зал","123456789abe",new byte[16],20)),
            id->memory.getOrDefault(id,2),memory::put);
        Channel c=hub.units.get(1);
        try(LoopbackTest.Device d=new LoopbackTest.Device();LoopbackTest.Device b=new LoopbackTest.Device()){
            b.handshake(hub.units.get(0),15,4);d.handshake(c,20,2);
            assertEquals("locked",c.change("M",2,1));hub.enable(true);
            JSONArray rooms=list(hub,1).getJSONArray("r");
            assertEquals(160,rooms.getJSONArray(0).getInt(6));assertEquals(-1000,rooms.getJSONArray(1).getInt(6));
            b.emit("2601");b.receive();assertEquals(-1000,list(hub,1).getJSONArray("r").getJSONArray(0).getInt(6));
            d.emit("420001000100cc");d.receive();
            send(d,c,"v",1,0,"420001010100cc");
            send(d,c,"t",23,16,"021700");send(d,c,"s",0,2,"0f00");
            send(d,c,"M",4,1,"0104");send(d,c,"O",0,4,"0100");
            assertEquals(4,(int)memory.get(ac.id));assertEquals("stale",c.change("O",0,4));
            send(d,c,"O",1,0,"0104");send(d,c,"O",0,4,"0100");
            assertEquals("",c.change("L",5,4));send(d,c,"O",1,0,"0105");
            assertNull(hub.handle(new JSONObject().put("id","12").put("v",2).put("op","set")
                .put("d",ac.id).put("k","s").put("old",0).put("x",1).toString()));
            assertEquals("stale",c.change("A",3,0));
            send(d,c,"O",0,5,"0100");send(d,c,"A",3,0,"0103");
            c.sleep();assertEquals(3,c.row().getInt(5));
            Hub restarted=new Hub(List.of(ac),memory::get,memory::put);
            assertEquals(3,restarted.units.get(0).row().getInt(5));restarted.close();
        } finally {hub.close();}
    }
}
