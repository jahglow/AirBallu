package io.airdial.remote;

import java.util.concurrent.*;
import org.json.*;
import org.junit.Test;
import static org.junit.Assert.*;

public class DeviceSchedulesTest {
    private static final String BREEZER="{\"name\":\"Дом\",\"enable\":true,\"hour\":6,\"minute\":30,"+
        "\"repeat\":[true,true,true,true,true,false,false],\"state\":{\"mode\":1,\"temperature\":19,"+
        "\"speed\":4,\"ionizer\":true,\"uv\":false,\"damper\":true,\"amount\":2}}";
    private static final String SPLIT="{\"name\":\"\",\"enable\":false,\"hour\":23,\"minute\":59,"+
        "\"repeat\":[false,false,false,false,false,false,false],\"state\":{\"mode\":2,\"temperature\":22,"+
        "\"speed\":0,\"night\":true}}";
    private static final String FRAME="403412d094d0bed0bc"+"00".repeat(58)+"9f061e011300040100010200";
    private static Unit room(int type){
        return new Unit("00000001","Room","000000000001",new byte[16],type);
    }
    private static JSONObject request(JSONObject before,JSONObject after)throws Exception{
        return new JSONObject().put("id",0x1234).put("before",before==null?JSONObject.NULL:before)
            .put("after",after==null?JSONObject.NULL:after);
    }
    @Test public void weekdayFrameAndOneShotMqttMatchBothProfiles()throws Exception{
        DeviceSchedules br=new DeviceSchedules(false),ac=new DeviceSchedules(true);
        assertArrayEquals(Unit.hex(FRAME),br.receive("sched/4660",BREEZER));
        String split="403412"+"00".repeat(64)+"00173b0216000001";
        assertArrayEquals(Unit.hex(split),ac.receive("sched/4660",SPLIT));
        assertEquals(1,ac.list().getJSONArray("items").length());
        assertTrue(new JSONObject(DeviceSchedules.cloud(Unit.hex(split))).getJSONObject("state").getBoolean("night"));
        assertArrayEquals(Unit.hex("413412"),ac.receive("sched/4660",""));
        assertEquals("",DeviceSchedules.cloud(Unit.hex("413412")));
        assertEquals(0,ac.list().getJSONArray("used").length());
        JSONObject changed=new JSONObject(BREEZER).put("enable",false);
        DeviceSchedules.Edit edit=br.edit(request(new JSONObject(BREEZER),changed));
        assertTrue(br.matches(edit));
        assertArrayEquals(Unit.hex(FRAME.replace("9f061e","1f061e")),edit.after);
        br.receive(edit.after);
        assertFalse(br.matches(edit));
        assertFalse(br.matches(br.edit(request(null,changed))));
        assertArrayEquals(Unit.hex("413412"),br.edit(request(changed,null)).after);
    }
    @Test public void invalidOrUnknownFieldsAreNeverOverwritten()throws Exception{
        DeviceSchedules br=new DeviceSchedules(false);
        JSONObject good=new JSONObject(BREEZER);
        assertNull(br.receive("sched/4660",new JSONObject(BREEZER).put("unknown",1).toString()));
        assertFalse(br.matches(br.edit(request(null,good))));
        assertEquals(0,br.list().getJSONArray("items").length());
        br.clear();
        assertTrue(br.matches(br.edit(request(null,good))));
        assertNull(br.receive(Unit.hex(FRAME+"00")));
        assertFalse(br.matches(br.edit(request(null,good))));
        for(String key:new String[]{"speed","temperature","mode","uv"}){
            JSONObject bad=new JSONObject(BREEZER);
            bad.getJSONObject("state").put(key,10.5);
            assertThrows(JSONException.class,()->br.edit(request(good,bad)));
        }
        for(JSONObject bad:new JSONObject[]{new JSONObject(BREEZER).put("hour",24),
                new JSONObject(BREEZER).put("minute",-1),new JSONObject(BREEZER).put("name","Ю".repeat(33)),
                new JSONObject(BREEZER).put("repeat",new JSONArray()),new JSONObject(SPLIT)})
            assertThrows(JSONException.class,()->br.edit(request(good,bad)));
        assertThrows(JSONException.class,()->br.edit(new JSONObject().put("id",4660).put("before",good)));
        assertThrows(JSONException.class,()->br.edit(request(null,null)));
    }
    @Test public void lanRequiresActualEchoSurvivesToggleAndDelete()throws Exception{
        try(LoopbackTest.Device d=new LoopbackTest.Device();Channel c=new Channel(room(59))){
            d.handshake(c,20,2);c.enable(true);
            waitReady(c);
            JSONObject item=new JSONObject(BREEZER);
            Future<String> create=edit(c,null,item);
            d.next(FRAME,false);
            d.emit("0101");d.awaitAck(d.n-1);
            assertFalse(create.isDone());assertEquals("busy",c.change("s",5,2));
            d.emit(FRAME);assertEquals("",create.get(2,TimeUnit.SECONDS));
            assertEquals("stale",c.editTimer(request(null,item)));
            JSONObject disabled=new JSONObject(BREEZER).put("enable",false);
            Future<String> toggle=edit(c,item,disabled);
            d.next(FRAME.replace("9f061e","1f061e"),true);
            assertEquals("",toggle.get(2,TimeUnit.SECONDS));
            assertEquals("stale",c.editTimer(request(item,null)));
            Future<String> delete=edit(c,disabled,null);
            d.next("413412",true);assertEquals("",delete.get(2,TimeUnit.SECONDS));
            assertEquals(0,new JSONObject(c.timerList()).getJSONArray("items").length());
        }
    }
    private static void waitReady(Channel c)throws Exception{
        for(int i=0;i<100&&"loading".equals(c.timerList());i++)Thread.sleep(20);
        assertTrue(c.timerList().startsWith("{"));
    }
    private static Future<String> edit(Channel c,JSONObject before,JSONObject after){
        return CompletableFuture.supplyAsync(()->{
            try{return c.editTimer(request(before,after));}
            catch(Exception e){throw new AssertionError(e);}
        });
    }
    @Test public void cloudRetainedDoesNotConfirmAndDisconnectCancels()throws Exception{
        BlockingQueue<String> sent=new LinkedBlockingQueue<>();
        try(Channel root=new Channel(room(20))){
            Channel c=root.attach((k,x)->sent.offer(k+"="+x));
            c.receive("mode","0",true);c.receive("error/connection","false",true);
            c.receive("sched/4660",SPLIT,true);
            waitReady(c);
            JSONObject on=new JSONObject(SPLIT).put("enable",true);
            Future<String> toggle=edit(c,new JSONObject(SPLIT),on);
            String publication=sent.poll(2,TimeUnit.SECONDS);
            assertTrue(publication.startsWith("sched/4660="));
            String body=publication.substring(publication.indexOf('=')+1);
            assertTrue(new JSONObject(body).getBoolean("enable"));
            c.receive("sched/4660",body,true);
            assertFalse(toggle.isDone());
            c.receive("sched/4660",body,false);
            assertEquals("",toggle.get(2,TimeUnit.SECONDS));
            Future<String> remove=edit(c,on,null);
            assertEquals("sched/4660=",sent.poll(2,TimeUnit.SECONDS));
            root.detach();
            assertEquals("offline",remove.get(2,TimeUnit.SECONDS));
        }
    }
    @Test public void autoOrNightDragLeavesAutomaticControlWithoutGuessingTheDamper()throws Exception{
        try(LoopbackTest.Device d=new LoopbackTest.Device();Channel c=new Channel(room(59))){
            d.handshake(c,21,2);c.enable(true);
            d.emit("0103");d.emit("2601");d.awaitAck(d.n-1);
            Future<String> night=CompletableFuture.supplyAsync(()->c.change("N1",5,2));
            d.next("0101",true);d.emit("2600");d.next("2601",true);d.next("0f05",true);
            assertEquals("",night.get(2,TimeUnit.SECONDS));
            assertEquals(1,c.row().getInt(7));
            d.emit("0102");d.emit("26ff");d.awaitAck(d.n-1);
            Future<String> auto=CompletableFuture.supplyAsync(()->c.change("S?",3,5));
            d.next("0101",true);d.next("0f03",true);
            assertEquals("",auto.get(2,TimeUnit.SECONDS));
        }
    }
}
