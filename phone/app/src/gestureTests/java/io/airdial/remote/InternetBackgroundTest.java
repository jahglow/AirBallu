package io.airdial.remote;

import android.os.Handler;
import android.os.Looper;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.*;
import org.eclipse.paho.client.mqttv3.*;
import org.eclipse.paho.client.mqttv3.persist.MemoryPersistence;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowLooper;
import org.robolectric.util.ReflectionHelpers;
import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=36,qualifiers="ru-rRU")
public class InternetBackgroundTest {
    private final ShadowLooper main=shadowOf(Looper.getMainLooper());
    private final List<String[]> requests=new ArrayList<>();
    private final Queue<int[]> replies=new ArrayDeque<>();
    private int network=5,opens;
    private Hub hub;
    private Internet internet;
    private MqttCallback session;
    private static MqttToken ack(int[] qos){
        return new MqttToken(){
            @Override public void waitForCompletion(long timeout){}
            @Override public int[] getGrantedQos(){return qos;}
        };
    }
    private final class Broker extends MqttAsyncClient {
        Broker()throws MqttException{super("ssl://localhost:8883","offline",new MemoryPersistence());}
        @Override public void setCallback(MqttCallback callback){session=callback;}
        @Override public IMqttToken connect(MqttConnectOptions options){opens++;return ack(null);}
        @Override public IMqttToken subscribe(String[] filters,int[] qos){
            requests.add(filters);
            return ack(replies.isEmpty()?new int[filters.length]:replies.remove());
        }
        @Override public void disconnectForcibly(long timeout,long wait,boolean publish){}
    }
    @Before public void setup(){
        Unit first=new Unit("00000001","A","abcde0000001",new byte[16]);
        Unit second=new Unit("00000002","B","abcde0000002",new byte[16],Unit.AC);
        hub=new Hub(Arrays.asList(first,second));
        internet=new Internet(hub,new Handler(Looper.getMainLooper()),()->network,Broker::new);
    }
    @After public void close(){internet.close();hub.close();}
    private void advance(long ms)throws Exception{
        main.idleFor(Duration.ofMillis(ms));
        ExecutorService io=ReflectionHelpers.getField(internet,"io");
        io.submit(()->{}).get(5,TimeUnit.SECONDS);
        main.idle();
    }
    @Test public void partialDenialPreservesLiveChannelAndIdleSubscription()throws Exception{
        replies.add(new int[]{0,128});
        internet.demand(true);advance(0);
        assertEquals(1,opens);
        assertFalse(internet.problem().isEmpty());
        String[] filters=requests.get(0);
        session.messageArrived(filters[0].replace("#","mode"),new MqttMessage(new byte[]{'1'}));
        Channel root=hub.units.get(0),live=root.route();
        assertNotSame(root,live);
        internet.background();advance(14999);
        assertEquals(1,requests.size());
        advance(1);
        assertArrayEquals(new String[]{filters[1]},requests.get(1));
        assertSame(live,root.route());
        assertTrue(internet.problem().isEmpty());
        internet.demand(true);internet.background();advance(300000);
        assertEquals(1,opens);
        assertEquals(2,requests.size());
    }
    @Test public void manualRetryIsThrottledAndPauseCancelsPendingWork()throws Exception{
        replies.add(new int[]{128,128});replies.add(new int[]{128,128});
        internet.background();advance(0);
        assertFalse(internet.problem().isEmpty());
        internet.refresh(false);advance(0);
        assertEquals(1,requests.size());
        internet.retry(false);advance(0);
        internet.retry(false);advance(0);
        assertEquals(2,requests.size());
        assertArrayEquals(requests.get(0),requests.get(1));
        internet.routeChanged(true);
        internet.pause();advance(300000);
        assertEquals(1,opens);
        assertEquals(2,requests.size());
    }
    @Test public void vpnRoundTripInvalidatesOnlyTheOldSession()throws Exception{
        internet.demand(true);advance(0);
        MqttCallback old=session;
        network=6;internet.routeChanged(true);advance(400);
        network=5;internet.routeChanged(true);advance(799);
        assertEquals(1,opens);
        advance(1);
        assertEquals(2,opens);
        old.connectionLost(new MqttException(32103));advance(5000);
        assertEquals(2,opens);
        assertTrue(internet.problem().isEmpty());
    }
    @Test public void handoverWaitsForCommandsAndIdleLinkRecoversAfterLoss()throws Exception{
        internet.demand(true);advance(0);
        Channel root=hub.units.get(0);
        ReflectionHelpers.setField(root,"switching",true);
        network=6;internet.routeChanged(true);
        advance(800);
        assertEquals(1,opens);
        ReflectionHelpers.setField(root,"switching",false);
        advance(800);
        assertEquals(2,opens);
        internet.background();
        session.connectionLost(new MqttException(32103));
        advance(0);
        assertFalse(internet.problem().isEmpty());
        advance(3999);
        assertEquals(2,opens);
        advance(1);
        assertEquals(3,opens);
        assertTrue(internet.problem().isEmpty());
    }
}
