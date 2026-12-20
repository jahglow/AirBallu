package io.airdial.remote;

import java.util.*;
import java.util.concurrent.*;
import org.json.*;
import org.junit.Test;
import org.eclipse.paho.client.mqttv3.MqttException;
import static org.junit.Assert.*;

public class InternetTest {
    @Test public void subscriptionsRetryOnlyUnacknowledgedTopicsWithBoundedBackoff(){
        Internet.Subscriptions topics=new Internet.Subscriptions();
        String[] all={"one","two","three"};
        assertEquals(15,topics.acknowledge(all,new int[]{0,128,0}));
        assertArrayEquals(new String[]{"two"},topics.missing());
        assertEquals(30,topics.acknowledge(topics.missing(),new int[]{128}));
        assertEquals(60,topics.acknowledge(topics.missing(),null));
        assertEquals(120,topics.acknowledge(topics.missing(),new int[0]));
        assertEquals(240,topics.acknowledge(topics.missing(),new int[]{128}));
        assertEquals(300,topics.acknowledge(topics.missing(),new int[]{128}));
        assertEquals(300,topics.acknowledge(topics.missing(),new int[]{128}));
        assertEquals(0,topics.acknowledge(topics.missing(),new int[]{0}));
        assertEquals(0,topics.missing().length);
        assertEquals(15,topics.acknowledge(all,new int[]{128,128,128}));
        assertArrayEquals(all,topics.missing());
        assertEquals(30,topics.acknowledge(all,new int[]{0,0}));
        assertArrayEquals(new String[]{"three"},topics.missing());
    }
    @Test public void brokerDiagnosticsRetainOnlyNumericNetworkAndFailureDetails(){
        Trace.clear();
        MqttException refused=new MqttException(32103,new java.net.ConnectException("private-host"));
        String label=CloudFailure.report(2,refused,6);
        assertTrue(label.contains("8883"));assertTrue(label.contains("VPN"));
        assertFalse(CloudFailure.report(2,refused,1).contains("VPN"));
        String report=Trace.report(36,30,8);
        assertTrue(report.contains("CLOUD_LOST 2 32103 1 0 6"));
        assertTrue(report.contains("CLOUD_LOST 2 32103 1 0 1"));
        assertFalse(report.contains("private-host"));assertFalse(label.contains("private-host"));
    }
    @Test public void distinguishesTransportFromTlsAndAccountFailures(){
        assertEquals(CloudFailure.TCP,CloudFailure.classify(null,32103));
        assertEquals(CloudFailure.DNS,CloudFailure.classify(new MqttException(new java.net.UnknownHostException()),0));
        assertEquals(CloudFailure.ROUTE,CloudFailure.classify(new java.net.NoRouteToHostException(),32103));
        assertEquals(CloudFailure.TLS,CloudFailure.classify(new javax.net.ssl.SSLHandshakeException("private"),0));
        assertEquals(CloudFailure.TIMEOUT,CloudFailure.classify(new java.net.SocketTimeoutException(),0));
        assertEquals(CloudFailure.ACCESS,CloudFailure.classify(null,4));
        assertEquals(CloudFailure.ACCESS,CloudFailure.classify(null,5));
        assertEquals(CloudFailure.OTHER,CloudFailure.classify(null,0));
    }
    private static Unit room(int type,int id,String name){
        return new Unit("0000000"+id,name,"abcde000000"+id,new byte[16],type);
    }
    private static Channel online(Channel root,Channel.CloudOut out){
        Channel c=root.attach(out);
        c.receive("mode","1",true);c.receive("speed","2",true);c.receive("temperature","21.0",true);
        c.receive("sensor/temperature","17.3",true);c.receive("sensor/co2","798",true);
        c.receive("sensor/pm2","0",true);c.receive("damper","0",true);
        assertFalse(c.connected());
        c.receive("error/connection","false",true);
        assertTrue(c.connected());return c;
    }
    @Test public void afterWifiLossAndOnReturnSingleChannelPerDevice()throws Exception{
        Hub h=new Hub(List.of(room(59,1,"Кухня"),room(20,2,"кухня")));
        Channel root=h.units.get(0);
        h.enable(true);
        Channel c=online(root,(k,x)->{throw new AssertionError("Unexpected write");});
        online(h.units.get(1),(k,x)->false);
        String get="{\"id\":\"4\",\"v\":1,\"op\":\"get\",\"l\":1}";
        try(LoopbackTest.Device device=new LoopbackTest.Device()){
            device.handshake(root,15,4);
            assertSame(root,root.route());assertEquals("Wi-Fi + облако",h.link());
            assertEquals(160,new JSONObject(h.phone(get)).getJSONArray("o").getJSONArray(0).getInt(6));
            h.enable(false);root.lostWifi();
            assertSame(c,root.route());assertEquals("Облако",h.link());
            JSONObject list=new JSONObject(h.phone(get));
            assertEquals(1,list.getInt("w"));
            assertEquals(173,list.getJSONArray("o").getJSONArray(0).getInt(6));
            assertFalse(h.handle(new JSONObject(get).put("v",2).toString()).contains("link"));
            assertFalse(Trace.report(36,22,2).contains(CloudWire.prefix(root.unit)));
            c.receive("error/connection","true",false);
            assertFalse(c.connected());assertSame(root,root.route());
            c.receive("mode","2",false);assertTrue(c.connected());
            c.receive("error/token_inv","true",false);
            c.receive("mode","1",false);assertFalse(c.connected());
        }finally{h.close();}
    }
    @Test public void waitForLiveEchoNoRetryAndNoDuplicateCommands()throws Exception{
        Hub hub=new Hub(List.of(room(59,1,"Зал")));
        Channel root=hub.units.get(0);
        BlockingQueue<String> sent=new LinkedBlockingQueue<>();
        Channel c=online(root,(k,x)->sent.add(k+"="+x));
        String set="{\"id\":\"42\",\"v\":1,\"op\":\"set\",\"d\":\"00000001\",\"k\":\"t\",\"old\":21,\"x\":23}";
        CompletableFuture<String> call=CompletableFuture.supplyAsync(()->hub.phone(set));
        assertEquals("temperature=23",sent.poll(2,TimeUnit.SECONDS));
        c.receive("temperature","23",true);
        c.receive("speed","2",false);
        assertFalse(call.isDone());
        c.receive("temperature","23",false);
        assertEquals("",new JSONObject(call.get(1,TimeUnit.SECONDS)).getString("e"));
        assertNotNull(hub.handle(new JSONObject(set).put("v",2).toString()));assertTrue(sent.isEmpty());
        assertEquals("stale",hub.change(root.unit.id,"t",24,21));
        CompletableFuture<String> second=CompletableFuture.supplyAsync(()->hub.change(root.unit.id,"t",24,23));
        assertEquals("temperature=24",sent.poll(2,TimeUnit.SECONDS));
        root.detach();
        assertEquals("offline",second.get(1,TimeUnit.SECONDS));assertTrue(sent.isEmpty());
        c.receive("mode","1",false);assertFalse(c.connected());hub.close();
    }
    @Test public void retainedSnapshotCannotFillHistoryOrStartAutomation(){
        Channel root=new Channel(room(59,1,"Зал"));
        Channel c=online(root,(k,x)->false);
        c.receive("sensor/co2","1234",true);
        assertNull(c.sample());assertFalse(c.startCorrection(7,(r,v)->fail()));
        c.receive("sensor/co2","1234",false);
        assertArrayEquals(new int[]{1234,-1,-1000},c.sample());
        List<String> sent=new ArrayList<>();
        c=online(root,(k,x)->sent.add(k+"="+x));
        c.receive("sensor/co2","820",false);assertTrue(c.startCorrection(7,(r,v)->assertEquals(Co2Rule.Result.AUTO_OK,v)));
        c.advanceCloud();assertEquals(List.of("mode=2"),sent);
        c.receive("mode","2",false);assertFalse(c.busy());
        root.close();
    }
    @Test public void turboTimeReachesBothClientsOnlyForTheSelectedBreezer()throws Exception{
        Hub hub=new Hub(List.of(room(59,1,"Кухня")));
        try{
            Channel c=online(hub.units.get(0),(k,v)->false);
            c.receive("mode","4",true);c.receive("time","900",true);
            String req="{\"v\":1,\"id\":\"7\",\"op\":\"get\",\"u\":\"00000001\"";
            JSONObject unknown=new JSONObject(hub.phone(req+"}"));
            assertEquals(-1,unknown.getInt("turbo"));
            assertEquals(9,unknown.getJSONArray("r").getJSONArray(0).getInt(3));
            c.receive("time","503",false);c.receive("time","901",false);
            JSONObject updated=new JSONObject(hub.phone(req+",\"c\":"+unknown.getInt("c")+"}"));
            assertTrue(updated.getInt("turbo")>=502&&updated.getInt("turbo")<=503);
            c.receive("time","502",false);
            JSONObject unchanged=new JSONObject(hub.phone(req+",\"c\":"+updated.getInt("c")+"}"));
            assertTrue(unchanged.has("n"));
            JSONObject request=new JSONObject(req+"}").put("v",2);
            JSONObject watch=new JSONObject(hub.handle(request.toString()));
            assertTrue(watch.getInt("turbo")>=501&&watch.getInt("turbo")<=503);
            assertFalse(watch.has("link"));
            assertTrue(new JSONObject(hub.handle(request.put("c",watch.getInt("c")).toString())).has("n"));
            assertFalse(new JSONObject(hub.handle("{\"v\":2,\"id\":\"8\",\"op\":\"get\",\"l\":1}")).has("turbo"));
            c.receive("mode","1",false);
            assertFalse(new JSONObject(hub.phone(req+"}")).has("turbo"));
            assertFalse(new JSONObject(hub.handle(request.toString())).has("turbo"));
        }finally{hub.close();}
    }
    @Test public void fieldsAndBounds(){
        State state=new State();
        for(String[] kv:new String[][]{{"expendables","[72,98]"},{"program_data/0","0101"},{"program_data/1","00020103"},{"sensor/temperature","-0.65"},{"sensor/co2","812"},{"sensor/pm2","14"},{"amount","1"},{"mode","2"},{"ultraviolet","1"}})
            state.report(CloudWire.read(kv[0],kv[1]));
        assertEquals(-7,state.intake);assertEquals(72,state.filter);assertEquals(98,state.prefilter);
        assertEquals(2,state.night);assertEquals(3,state.auto);assertEquals(812,state.co2);
        assertEquals(1,state.get("u"));assertEquals(14,state.pm);assertEquals(1,state.music);
        assertEquals("00010103",CloudWire.encode(state.write("n",1)));
        assertNull(CloudWire.encode(state.write("F",100)));
        assertNull(CloudWire.read("speed","256"));assertNull(CloudWire.read("sensor/co2","99999"));
        assertNull(CloudWire.read("program_data/1","01xx"));assertNull(CloudWire.read("sensor/temperature","NaN"));
        assertNull(CloudWire.read("unknown","0"));
    }
    @Test public void tlsProviderPackaged()throws Exception{
        org.eclipse.paho.client.mqttv3.MqttAsyncClient client=new org.eclipse.paho.client.mqttv3.MqttAsyncClient(
            "ssl://localhost:8883","Android 11111111111111111111111111111111",
            new org.eclipse.paho.client.mqttv3.persist.MemoryPersistence());
        client.close();
        if(System.getenv("AIRDIAL_HA_CLOUD")!=null){
            assertFalse(BuildConfig.BROKER_USER.isEmpty());assertFalse(BuildConfig.BROKER_PASS.isEmpty());
        }
    }
    @Test public void portableRoomOrder(){
        Unit a=room(59,1,"А"),b=room(59,2,"Б"),c=room(20,3,"б"),d=room(20,4,"А");
        List<Unit> rooms=RoomOrder.arrange(List.of(a,b,c,d));
        assertEquals(List.of(a,d,b,c),rooms);
        assertEquals(List.of(b,c,a,d),RoomOrder.move(rooms,c.id,a.id));
        assertSame(rooms,RoomOrder.move(rooms,a.id,d.id));
        assertSame(rooms,RoomOrder.move(rooms,"bad",c.id));
    }
    @Test public void cleanImportNeverPullsLocalKeys()throws Exception{
        JSONObject row=new JSONObject().put("token","11111111111111111111111111111111")
            .put("name","Ballu Olympio Legend").put("place",new JSONObject().put("room","Студия")).put("type",20);
        JSONObject data=new JSONObject().put("abcdef123456",row);
        HommynClient api=new HommynClient((step,body,key)->new HommynClient.Reply(200,data.toString()),new JSONObject());
        List<Unit> units=new ArrayList<>();
        assertFalse(api.list("test",List.of(),units).get(0).matched);
        assertEquals("Студия",units.get(0).name);assertEquals(17,units.get(0).token[0]);
        assertNull(HommynClient.candidate(row,75,"abcdef123456","Студия"));
        assertNull(HommynClient.candidate(row.put("level","view"),20,"abcdef123456","Студия"));
        row.remove("level");
        assertNull(HommynClient.candidate(row.put("token","bad"),20,"abcdef123456","Студия"));
    }
}
