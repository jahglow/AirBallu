package io.airdial.remote;

import java.net.*;
import java.util.*;
import java.util.concurrent.*;
import java.security.*;
import javax.crypto.*;
import javax.crypto.spec.*;
import java.nio.*;
import org.bouncycastle.math.ec.rfc7748.X25519;
import org.json.*;
import org.junit.Test;
import static org.junit.Assert.*;

/** Local synthetic device. Implements the opposite directions of the protocol independently. */
public class LoopbackTest {
    static class Device implements AutoCloseable {
        final DatagramSocket udp=new DatagramSocket(0,InetAddress.getLoopbackAddress());
        final byte[] key=new byte[32], pub=new byte[32];
        byte[] in,out;
        int n, count;
        Device() throws Exception {
            X25519.generatePrivateKey(new SecureRandom(),key);
            X25519.generatePublicKey(key,0,pub,0);
            backwards(pub);
            udp.setSoTimeout(3500);
        }
        byte[] backwards(byte[] a) {
            for(int i=0;i<16;i++){byte t=a[i];a[i]=a[31-i];a[31-i]=t;}
            return a;
        }
        byte[] rot(byte[] a,int i) {
            byte[] both=ByteBuffer.allocate(32).put(a).put(a).array();
            return Arrays.copyOfRange(both,i,i+16);
        }
        byte[] receive() throws Exception {
            DatagramPacket p=new DatagramPacket(new byte[512],512);
            udp.receive(p);
            if(!udp.isConnected()) udp.connect(p.getSocketAddress());
            return Arrays.copyOf(p.getData(),p.getLength());
        }
        void report(int type,int id,byte[] command) throws Exception {
            Cipher c=Cipher.getInstance("AES/CBC/PKCS5Padding");
            c.init(1,new SecretKeySpec(rot(out,id%16),"AES"),new IvParameterSpec(rot(in,id/16)));
            byte[] body=c.doFinal(ByteBuffer.allocate(command.length+1).put((byte)id).put(command).array());
            byte[] frame=ByteBuffer.allocate(body.length+4).order(ByteOrder.LITTLE_ENDIAN)
                .put((byte)id).put((byte)type).putShort((short)body.length).put(body).array();
            udp.send(new DatagramPacket(frame,frame.length));
        }
        void emit(String hex) throws Exception { report(1,n++,Unit.hex(hex)); }
        void awaitAck(int sequence)throws Exception {
            // Periodic reads can arrive alongside replies. Wait for this report's ACK.
            while(true){
                byte[] frame=receive();
                if(frame[1]==0&&(frame[0]&255)==(sequence&255))return;
            }
        }
        void handshake(Channel channel,int fw,int speed) throws Exception {
            channel.connect((InetSocketAddress)udp.getLocalSocketAddress(),pub,
                socket->Channel.route(socket,true,false,explicit->{throw new SocketException("bind failed");}));
            answer(channel,fw,speed);
        }
        void answer(Channel channel,int fw,int speed)throws Exception{
            byte[] init=receive();
            assertEquals(53,init.length);
            byte[] shared=new byte[32];
            assertTrue(X25519.calculateAgreement(key,0,backwards(Arrays.copyOfRange(init,5,37)),0,shared,0));
            byte[] digest=MessageDigest.getInstance("SHA-256").digest(backwards(shared));
            out=Arrays.copyOf(digest,16);in=Arrays.copyOfRange(digest,16,32);
            Cipher aes=Cipher.getInstance("AES/CBC/NoPadding");
            aes.init(2,new SecretKeySpec(in,"AES"),new IvParameterSpec(out));
            assertArrayEquals(channel.unit.token,aes.doFinal(init,37,16));
            String version=String.format(Locale.ROOT,"%02x",fw);
            emit("00020001"+version+"00"+"00000000000000000000000000000000");
            emit("42000101");emit("420100020003");emit("0101");emit("021000");emit("2600");emit("141000");emit("0f0"+speed);
            for(int i=0;i<8;i++)assertEquals(0,receive()[1]);
            assertEquals(speed,channel.row().getInt(3));
        }
        void next(String want, boolean echo) throws Exception {
            while(true) {
                byte[] f=receive();
                if(f[1]!=1) continue;
                int id=f[0]&255;
                Cipher aes=Cipher.getInstance("AES/CBC/PKCS5Padding");
                aes.init(2,new SecretKeySpec(rot(in,id%16),"AES"),new IvParameterSpec(rot(out,id/16)));
                byte[] plain=aes.doFinal(f,4,f.length-4);
                report(0,id,new byte[0]);
                if(plain[1]==-1) continue;
                assertArrayEquals(Unit.hex(want),Arrays.copyOfRange(plain,1,plain.length));
                count++;
                if(echo) emit(want);
                return;
            }
        }
        public void close() { udp.close(); }
    }
    @Test public void turboIsModeAndNeverWritesNineOrAHeaterTarget()throws Exception{
        try(Device d=new Device();Channel c=new Channel(new Unit("one","Первая","000000000001",new byte[16]))){
            d.handshake(c,21,6);c.enable(true);
            CompletableFuture<String> call=CompletableFuture.supplyAsync(()->c.change("m",4,1));
            d.next("0104",true);
            assertEquals("",call.get(2,TimeUnit.SECONDS));
            assertEquals(9,c.row().getInt(3));
            assertTrue(c.turboSeconds()>=898);
            d.emit("0f09");d.emit("0383020000");d.awaitAck(d.n-1);
            assertTrue(c.turboSeconds()>=642&&c.turboSeconds()<=643);
            assertEquals("unsupported",c.change("t",10,16));
            CompletableFuture<String> down=CompletableFuture.supplyAsync(()->c.change("s",3,9));
            d.next("0101",true);d.receive();Thread.sleep(340);d.emit("0f06");
            d.next("0f03",true);
            assertEquals("",down.get(2,TimeUnit.SECONDS));
            assertEquals(1,c.row().getInt(2));assertEquals(3,c.row().getInt(3));
            assertEquals(16,c.row().getInt(4));assertEquals(-1,c.turboSeconds());
            assertEquals(3,d.count);
        }
    }
    @Test public void autoRecirculationTemperatureSendsOnlyTarget() throws Exception {
        try(Device d=new Device();Channel c=new Channel(new Unit("one","Первая","000000000001",new byte[16]))) {
            d.handshake(c,20,7);c.enable(true);
            d.emit("0102");d.emit("2601");d.emit("420100020103");
            for(int i=0;i<3;i++)d.receive();
            assertTrue(c.summary().contains("Открытое окно"));
            String alert=c.listState(true);
            CompletableFuture<String> temp=CompletableFuture.supplyAsync(()->c.change("t",21,16));
            d.next("021500",true);
            assertEquals("",temp.get(2,TimeUnit.SECONDS));
            assertEquals(1,d.count);
            assertEquals(2,c.row().getInt(2));assertEquals(1,c.row().getInt(7));
            assertEquals(7,c.row().getInt(3));assertEquals(21,c.row().getInt(4));
            d.emit("420100020003");
            for(int i=0;i<100 && c.summary().contains("Открытое окно");i++)Thread.sleep(5);
            assertFalse(c.summary().contains("Открытое окно"));
            assertNotEquals(alert,c.listState(true));
            assertEquals(1,c.row().getInt(7));
        }
    }
    @Test public void routeChoiceAndDiagnosticPrivacy() throws Exception {
        Trace.clear();
        Channel.Binder denied=socket->{throw new SocketException("private network address 192.168.10.3");};
        try(DatagramSocket socket=new DatagramSocket()){
            Channel.route(socket,true,false,denied);
            Channel.route(socket,true,true,denied);
            Channel.route(socket,false,true,denied);
        }
        try(Device d=new Device();Channel c=new Channel(new Unit("unit","Имя","112233445566",new byte[16]))) {
            c.connect((InetSocketAddress)d.udp.getLocalSocketAddress(),d.pub,
                socket->Channel.route(socket,false,false,denied));
            for(int i=0;i<100 && !c.summary().contains("выбрать сеть");i++)Thread.sleep(10);
            assertFalse(c.connected());
            assertEquals("Не удалось выбрать сеть Wi-Fi",c.summary());
            assertFalse(c.knownKey(d.pub));
            String log=Trace.report(36,6,1);
            assertTrue(log.contains("ROUTE_SYSTEM 1"));assertTrue(log.contains("ROUTE_SYSTEM 0"));
            assertTrue(log.contains("ROUTE_WIFI"));assertTrue(log.contains("NETWORK_BIND_ERROR 1 2 0"));
            assertFalse(log.contains("192.168."));assertFalse(log.contains("ACCESS_TRY"));
        }
    }
    @Test public void autoDragPreservesDirectionAndSeparateResets() throws Exception {
        Unit first=new Unit("one","Первая","000000000001",new byte[16]);
        Unit second=new Unit("two","Вторая","000000000002",new byte[16]);
        Hub hub=new Hub(Arrays.asList(first,second));
        ExecutorService worker=Executors.newSingleThreadExecutor();
        try(Device d=new Device()){
            Channel channel=hub.units.get(0);
            d.handshake(channel,15,2);
            hub.reorder(Arrays.asList(second,first));
            assertSame(channel,hub.units.get(1));assertEquals(2,channel.index);assertTrue(channel.connected());
            assertEquals("two",new JSONObject(hub.handle("{\"v\":2,\"id\":\"1\",\"op\":\"get\"}"))
                .getJSONArray("r").getJSONArray(0).getString(0));
            hub.enable(true);
            d.emit("0102");d.emit("2249001500");d.emit("1c01");
            for(int i=0;i<3;i++)assertEquals(0,d.receive()[1]);
            String request="{\"v\":2,\"id\":\"10\",\"op\":\"get\",\"u\":\"one\",\"f\":1}";
            JSONObject detail=new JSONObject(hub.handle(request));
            assertEquals(1,detail.getJSONArray("r").length());
            assertEquals("[73,21,1]",detail.getJSONArray("f").toString());
            assertFalse(new JSONObject(hub.handle(request.replace("\"f\":1","\"f\":0"))).has("f"));
            Future<String> temp=worker.submit(()->hub.change("one","t",19,16));
            d.next("021300",true);assertEquals("",temp.get());
            assertEquals(2,channel.row().getInt(2));
            assertEquals("stale",hub.change("one","S1",5,2));
            assertEquals("unsupported",hub.change("one","S0",9,2));
            assertEquals("",hub.change("one","S0",2,2));
            Future<String> intake=worker.submit(()->hub.change("one","S0",4,2));
            d.next("0101",true);d.next("0f04",true);assertEquals("",intake.get());
            assertEquals(0,channel.row().getInt(7));
            d.emit("2601");d.emit("0102");d.receive();d.receive();
            Future<String> recirc=worker.submit(()->hub.change("one","S1",6,4));
            d.next("0101",false);
            // Some devices restore the previous manual direction during the mode transition.
            d.emit("0101");d.receive();Thread.sleep(90);d.emit("2600");
            d.next("2601",true);d.next("0f06",true);
            assertEquals("",recirc.get());assertEquals(1,channel.row().getInt(7));
            assertEquals(1,channel.row().getInt(2));
            Future<String> sleep=worker.submit(()->hub.change("one","d",0,1));
            d.next("1c00",true);assertEquals("",sleep.get());
            assertEquals("stale",hub.change("one","F",100,80));
            Future<String> reset=worker.submit(()->hub.change("one","F",100,73));
            d.next("2200006400",false);assertFalse(reset.isDone());
            d.emit("2264001500");assertEquals("",reset.get());
            assertEquals("[100,21,0]",channel.settings().toString());
            Future<String> pre=worker.submit(()->hub.change("one","P",100,21));
            d.next("2264000000",false);d.emit("2264006400");
            assertEquals("",pre.get());assertEquals("[100,100,0]",channel.settings().toString());
            channel.lostWifi();channel.resume();assertFalse(channel.connected());
            assertTrue(channel.knownKey(d.pub));assertFalse(channel.knownKey(new byte[32]));
        } finally {hub.close();worker.shutdownNow();}
    }
    @Test public void fourRoomsAndUnconfirmedWrite() throws Exception {
        Trace.clear();
        List<Unit> rooms=new ArrayList<>();
        Device[] devices=new Device[4];
        for(int i=0;i<4;i++){
            byte[] token=new byte[16]; Arrays.fill(token,(byte)i);
            rooms.add(new Unit("u"+i,"Комната "+i,"123456789ab"+i,token));
            devices[i]=new Device();
        }
        Hub hub=new Hub(rooms);
        ExecutorService worker=Executors.newSingleThreadExecutor();
        try {
            for(int i=0;i<4;i++) devices[i].handshake(hub.units.get(i),i%2==0?15:20,i+1);
            String trace=Trace.report(36,6,4);
            assertTrue(trace.contains("ROUTE_SYSTEM 1"));
            for(int i=1;i<=4;i++) {
                assertTrue(trace.contains("HELLO_SENT "+i));assertTrue(trace.contains("STATE_RECEIVED "+i));
            }
            hub.enable(true);
            String cmd="{\"v\":2,\"id\":\"100\",\"op\":\"set\",\"d\":\"u1\",\"k\":\"s\",\"x\":7,\"old\":2}";
            Future<String> reply=worker.submit(()->hub.handle(cmd));
            devices[1].next("0f07",true);
            JSONObject snapshot=new JSONObject(reply.get(2,TimeUnit.SECONDS));
            assertEquals("",snapshot.getString("e"));
            for(int i=0;i<4;i++)assertEquals(i==1?7:i+1,snapshot.getJSONArray("r").getJSONArray(i).getInt(3));
            assertEquals("",new JSONObject(hub.handle(cmd)).getString("e"));
            assertEquals("stale",hub.change("u1","s",4,2));
            Future<String> lost=worker.submit(()->hub.change("u1","t",19,16));
            devices[1].next("021300",false);
            assertEquals("unconfirmed",lost.get(6,TimeUnit.SECONDS));
            assertEquals(16,hub.units.get(1).row().getInt(4));
            assertEquals(2,devices[1].count);
            assertEquals(160,hub.units.get(1).row().getInt(15));
            Future<String> auto=worker.submit(()->hub.change("u1","f",0,2));
            devices[1].next("0102",true);assertEquals("",auto.get());
            assertEquals("stale",hub.change("u1","f",1,2));
            assertEquals("unsupported",hub.change("u1","f",3,0));
            assertEquals("",hub.change("u1","f",0,0));
            Future<String> intake=worker.submit(()->hub.change("u1","f",2,0));
            devices[1].next("0101",true);assertEquals("",intake.get());
            Future<String> recirc=worker.submit(()->hub.change("u1","f",1,2));
            devices[1].next("2601",true);assertEquals("",recirc.get());
            Future<String> autoAgain=worker.submit(()->hub.change("u1","f",0,1));
            devices[1].next("0102",true);assertEquals("",autoAgain.get());
            Future<String> skipIntake=worker.submit(()->hub.change("u1","f",1,0));
            devices[1].next("0101",true);assertEquals("",skipIntake.get());
            Future<String> fresh=worker.submit(()->hub.change("u1","f",2,1));
            devices[1].next("2600",true); assertEquals("",fresh.get());
            hub.units.get(1).sleep(); assertEquals("offline",hub.change("u1","m",3,1));
            try(Device reboot=new Device()) { reboot.handshake(hub.units.get(1),20,6); }
        } finally {
            hub.close();worker.shutdownNow();for(Device d:devices)d.close();
        }
    }
}
