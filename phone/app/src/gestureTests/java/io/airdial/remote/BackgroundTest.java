package io.airdial.remote;

import android.app.*;
import android.content.*;
import android.net.*;
import android.os.*;
import java.util.*;
import java.time.Duration;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.android.controller.ServiceController;
import org.robolectric.annotation.*;
import org.robolectric.shadows.*;
import org.robolectric.util.ReflectionHelpers;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=36,qualifiers="ru-rRU",shadows={RoomDragTest.MemoryVault.class,BackgroundTest.NoDiscovery.class,BackgroundTest.NoBroker.class,BackgroundTest.WallClock.class})
public class BackgroundTest {
    // simulateDeepSleep advances elapsedRealtime, but not the host JVM's wall clock.
    // Advance only our UTC minute source. Leave capture, serialization and load intact.
    @Implements(value=Recorder.class,isInAndroidSdk=false)
    public static class WallClock {
        static long origin;
        @Implementation protected static long tick(){return (origin+SystemClock.elapsedRealtime())/60000L;}
    }
    @Implements(value=Discovery.class,isInAndroidSdk=false)
    public static class NoDiscovery {
        @Implementation protected void __constructor__(Context ctx,Network network,Hub hub,boolean known,boolean cached){}
        @Implementation protected void close(){}
    }
    @Implements(value=Internet.class,isInAndroidSdk=false)
    public static class NoBroker{
        private Hub hub;
        static int retries,handovers,validations;
        static String error;
        @Implementation protected void __constructor__(Hub h,Handler handler,java.util.function.IntSupplier network){
            hub=h;retries=handovers=validations=0;error="";
        }
        @Implementation protected void routeChanged(boolean changed){
            if(changed)handovers++;else validations++;
        }
        @Implementation protected String problem(){return error;}
        @Implementation protected void refresh(boolean wifi){retries++;}
        @Implementation protected void retry(boolean wifi){retries++;}
        @Implementation protected void background(){}
        @Implementation protected void demand(boolean wifi){
            if(wifi)return;
            Channel remote=hub.units.get(0).attach((name,value)->false);
            remote.receive("mode","2",false);remote.receive("sensor/co2","654",false);
        }
        @Implementation protected void pause(){for(Channel c:hub.units)c.detach();}
        @Implementation protected void close(){pause();}
        @Implementation protected void tick(){}
    }
    @Test public void sameVpnCanSwitchFromWifiToMobileWithoutNetworkLoss(){
        start(false);bridge.visible(true);bridge.account(true);
        ConnectivityManager.NetworkCallback primary=ReflectionHelpers.getField(bridge,"primary");
        Network vpn=ShadowNetwork.newInstance(205);
        primary.onAvailable(vpn);
        NetworkCapabilities home=ShadowNetworkCapabilities.newInstance();
        shadowOf(home).addTransportType(NetworkCapabilities.TRANSPORT_VPN);
        shadowOf(home).addTransportType(NetworkCapabilities.TRANSPORT_WIFI);
        primary.onCapabilitiesChanged(vpn,home);
        NetworkCapabilities away=ShadowNetworkCapabilities.newInstance();
        shadowOf(away).addTransportType(NetworkCapabilities.TRANSPORT_VPN);
        shadowOf(away).addTransportType(NetworkCapabilities.TRANSPORT_CELLULAR);
        primary.onCapabilitiesChanged(vpn,away);
        primary.onCapabilitiesChanged(vpn,away);
        primary.onCapabilitiesChanged(wifi,home);
        assertEquals(1,NoBroker.handovers);
        assertTrue(Trace.report(36,30,1).contains("CLOUD_ROUTE 5 6"));
        int before=NoBroker.validations;
        shadowOf(away).addCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
        primary.onCapabilitiesChanged(vpn,away);
        primary.onCapabilitiesChanged(vpn,away);
        assertEquals(before+1,NoBroker.validations);
        primary.onCapabilitiesChanged(vpn,home);
        assertEquals(2,NoBroker.handovers);
        bridge.account(false);
        primary.onCapabilitiesChanged(vpn,away);
        assertEquals(2,NoBroker.handovers);
    }
    @Test public void mobileStartupAndLogoutDoNotDependOnWifi(){
        cm.clearAllNetworks();
        NetworkInfo cell=ShadowNetworkInfo.newInstance(NetworkInfo.DetailedState.CONNECTED,ConnectivityManager.TYPE_MOBILE,0,true,true);
        cm.setActiveNetworkInfo(cell);
        start(false);assertFalse(bridge.hasWifi());bridge.visible(true);
        assertFalse(bridge.hub.enabled());
        bridge.account(true);
        assertEquals("Облако",bridge.hub.link());assertTrue(bridge.hub.enabled());
        bridge.refreshMissing();bridge.retry();
        assertEquals(2,NoBroker.retries);
        bridge.visible(false);
        bridge.refreshMissing();assertEquals(2,NoBroker.retries);
        main.idleFor(Duration.ofSeconds(18));
        assertEquals("Облако",bridge.hub.link());
        NoBroker.error="TCP";
        bridge.visible(true);bridge.visible(true);
        assertEquals(3,NoBroker.retries);
        bridge.account(false);
        bridge.retry();assertEquals(3,NoBroker.retries);
        assertFalse(bridge.hub.enabled());assertEquals("Нет сети",bridge.hub.link());
    }
    private ServiceController<Bridge> controller;
    private Bridge bridge;
    private Network wifi;
    private ShadowAlarmManager alarms;
    private ShadowConnectivityManager cm;
    private BackgroundLog log;
    private final ShadowLooper main=shadowOf(Looper.getMainLooper());
    private static final String ROOM="bedroom-private",ID="0000aabb",MAC="123456789abc";
    @Before public void setup(){
        WallClock.origin=System.currentTimeMillis()-SystemClock.elapsedRealtime();
        Trace.clear();
        RoomDragTest.MemoryVault.saved=Arrays.asList(new Unit(ID,ROOM,MAC,new byte[16],59));
        ShadowAlarmManager.setAutoSchedule(false);
        ShadowAlarmManager.setCanScheduleExactAlarms(false);
        controller=Robolectric.buildService(Bridge.class).create();
        bridge=controller.get();
        log=new BackgroundLog(bridge);
        cm=shadowOf(bridge.getSystemService(ConnectivityManager.class));
        cm.clearAllNetworks();
        cm.setActiveNetworkInfo(null);
        wifi=ShadowNetwork.newInstance(104);
        addWifi();
        alarms=shadowOf(bridge.getSystemService(AlarmManager.class));
    }
    private void addWifi(){
        NetworkInfo info=ShadowNetworkInfo.newInstance(NetworkInfo.DetailedState.CONNECTED,ConnectivityManager.TYPE_WIFI,0,true,true);
        cm.addNetwork(wifi,info);
        NetworkCapabilities cap=ShadowNetworkCapabilities.newInstance();
        shadowOf(cap).addTransportType(NetworkCapabilities.TRANSPORT_WIFI);
        cm.setNetworkCapabilities(wifi,cap);
    }
    @After public void close(){
        if(controller!=null)controller.destroy();
        Bridge.running=null;
    }
    private void start(boolean restored){
        int result=bridge.onStartCommand(restored?null:new Intent(bridge,Bridge.class),0,1);
        assertEquals(Trace.report(36,15,1),Service.START_STICKY,result);
        assertSame(bridge,Bridge.running);
    }
    private void sleep(){
        start(false);
        bridge.visible(true);
        assertNull(alarms.peekNextScheduledAlarm());
        bridge.visible(false);
        main.idleFor(Duration.ofSeconds(18));
        assertEquals(1,alarms.getScheduledAlarms().size());
        ShadowPowerManager pm=shadowOf(bridge.getSystemService(PowerManager.class));
        pm.setIsInteractive(false);
        pm.setIsDeviceIdleMode(true);
    }
    private void reply(int ppm){reply(0,ppm);}
    private void reply(int index,int ppm){
        Channel c=bridge.hub.units.get(index);
        ReflectionHelpers.setField(c,"ready",true);
        ReflectionHelpers.setField(c,"lastSeen",ReflectionHelpers.<Long>callStaticMethod(Channel.class,"now"));
        State s=ReflectionHelpers.getField(c,"state");
        s.mode=2;s.co2=ppm;s.pm=3;s.intake=70;
    }
    private void finish()throws Exception{
        main.idleFor(Duration.ofMillis(1700));
        ExecutorService worker=ReflectionHelpers.getField(bridge.hub.history,"worker");
        worker.submit(()->{}).get(5,TimeUnit.SECONDS);
        main.idle();
    }
    private void wakeAfter(int minutes){
        ShadowAlarmManager.ScheduledAlarm alarm=alarms.peekNextScheduledAlarm();
        assertNotNull(alarm);
        assertTrue(alarm.isAllowWhileIdle());
        assertNotEquals(ShadowAlarmManager.WINDOW_EXACT,alarm.getWindowLengthMs());
        assertEquals(AlarmManager.ELAPSED_REALTIME_WAKEUP,alarm.getType());
        assertEquals(0,alarm.getIntervalMs());
        long uptime=SystemClock.uptimeMillis();
        long minute=Recorder.tick();
        ShadowSystemClock.simulateDeepSleep(Duration.ofMinutes(minutes));
        assertEquals(uptime,SystemClock.uptimeMillis());
        assertEquals(minute+minutes,Recorder.tick());
        assertTrue(SystemClock.elapsedRealtime()>=alarm.getTriggerAtMs());
        alarms.fireAlarm(alarm);
        main.idle();
        assertEquals(1,alarms.getScheduledAlarms().size());
    }
    @Test public void inexactAlarmWakesSleepingCollectorAndSavesBeforeRelease()throws Exception{
        sleep();
        wakeAfter(15);
        PowerManager.WakeLock cpu=ReflectionHelpers.getField(bridge,"cpu");
        assertNotNull(log.report(),cpu);assertTrue(cpu.isHeld());
        reply(563);
        // A second delivery at the same instant must not reset or duplicate the poll.
        bridge.onAlarm();
        assertSame(cpu,ReflectionHelpers.getField(bridge,"cpu"));
        finish();
        assertFalse(cpu.isHeld());
        assertTrue(log.latest(false).contains("бризеров 1"));
        assertTrue(log.report(),log.report().contains(" 1 1 1 1 1 0 0"));
        Timeline t=new Timeline();
        t.load(bridge.getSharedPreferences("readings",0).getString("day","[]"),Collections.singleton(ID));
        assertEquals(563,t.chart(ID,0,Recorder.tick()).getInt("now"));
        assertFalse(bridge.hub.units.get(0).connected());
        bridge.visible(true);
        assertNull(alarms.peekNextScheduledAlarm());
    }
    @Test public void sixHoursOfDeliveredAlarmsSurviveHistoryReload()throws Exception{
        sleep();
        for(int i=0;i<24;i++){
            wakeAfter(15);
            reply(500+i);finish();
        }
        Timeline t=new Timeline();
        t.load(bridge.getSharedPreferences("readings",0).getString("day","[]"),Collections.singleton(ID));
        org.json.JSONArray bars=t.chart(ID,0,Recorder.tick()).getJSONArray("h");
        for(int bin=18;bin<24;bin++)assertTrue(bars.toString(),bars.getInt(bin)>=500);
        assertEquals(Timeline.EMPTY,bars.getInt(17));
        String text=new BackgroundLog(bridge).report();
        for(String secret:new String[]{ROOM,MAC,ID,"rusklimat://","token="})assertFalse(text.contains(secret));
    }
    @Test public void delayedWakeDoesNotFillMissedHours()throws Exception{
        sleep();
        wakeAfter(15);reply(600);finish();
        wakeAfter(360);reply(700);finish();
        org.json.JSONArray bars=bridge.hub.history.read(ID,0,Recorder.tick()).getJSONArray("h");
        assertEquals(600,bars.getInt(17));
        for(int i=18;i<23;i++)assertEquals(Timeline.EMPTY,bars.getInt(i));
        assertEquals(700,bars.getInt(23));
    }
    @Test public void mobileStreamRecordsWithoutWaitingForPollOrMode()throws Exception{
        cm.clearAllNetworks();
        cm.setActiveNetworkInfo(ShadowNetworkInfo.newInstance(NetworkInfo.DetailedState.CONNECTED,
            ConnectivityManager.TYPE_MOBILE,0,true,true));
        start(false);
        bridge.account(true);
        bridge.visible(false);
        main.idleFor(Duration.ofSeconds(18));
        Channel root=bridge.hub.units.get(0);
        Channel remote=root.attach((name,value)->{fail("History must be read only");return false;});
        Hub.History readings=bridge.hub.history;
        long first=Recorder.tick();
        for(int i=0;i<6;i++){
            ShadowSystemClock.simulateDeepSleep(Duration.ofHours(1));
            remote.receive("sensor/co2",String.valueOf(700+i),false);
            remote.receive("sensor/pm2",String.valueOf(i),false);
            remote.receive("sensor/temperature","-3.5",false);
            remote.receive("sensor/co2","1200",true);
        }
        long now=Recorder.tick();
        assertEquals(first+360,now);
        for(int i=0;i<6;i++){
            assertEquals(700+i,readings.read(ID,0,now).getJSONArray("h").getInt(18+i));
            assertEquals(i,readings.read(ID,1,now).getJSONArray("h").getInt(18+i));
            assertEquals(-35,readings.read(ID,2,now).getJSONArray("h").getInt(18+i));
        }
        main.idle();
        assertTrue(log.report(),log.report().contains("BG_LIVE 0 1 0"));
        remote.receive("mode","2",false);
        ShadowSystemClock.simulateDeepSleep(Duration.ofMinutes(2));
        Recorder recorder=(Recorder)readings;
        recorder.capture(true,()->{});
        ExecutorService worker=ReflectionHelpers.getField(recorder,"worker");
        worker.submit(()->{}).get(5,TimeUnit.SECONDS);
        Timeline saved=new Timeline();
        saved.load(bridge.getSharedPreferences("readings",0).getString("day","[]"),Collections.singleton(ID));
        assertEquals(2,saved.chart(ID,0,Recorder.tick()).getInt("age"));
        assertEquals(705,saved.chart(ID,0,Recorder.tick()).getInt("now"));
        assertEquals(5,saved.chart(ID,1,Recorder.tick()).getInt("now"));
        assertEquals(-35,saved.chart(ID,2,Recorder.tick()).getInt("now"));
    }
    @Test public void fourMissingSplitsDoNotDiscardFourBreezerReadings()throws Exception{
        ArrayList<Unit> rooms=new ArrayList<>(RoomDragTest.MemoryVault.saved);
        for(int i=1;i<8;i++)rooms.add(new Unit("0000bbc"+i,"Test"+i,"23456789abc"+i,new byte[16],i<4?59:20));
        RoomDragTest.MemoryVault.saved=rooms;
        sleep();wakeAfter(15);
        for(int i=0;i<4;i++)reply(i,621+i);
        main.idleFor(Duration.ofSeconds(8));
        finish();
        for(int i=0;i<4;i++)assertEquals(621+i,bridge.hub.history.read(rooms.get(i).id,0,Recorder.tick()).getInt("now"));
        assertTrue(log.latest(false).contains("бризеров 4"));
        assertTrue(log.latest(true).contains("нет"));
        for(int i=4;i<8;i++)assertTrue(bridge.recentAc(rooms.get(i).id,Recorder.tick()).isEmpty());
    }
    @Test public void failedScansBackOffAndOpeningAppResumesNormalCadence(){
        sleep();wakeAfter(15);
        main.idleFor(Duration.ofSeconds(10));
        main.idleFor(Duration.ofMinutes(1));
        long now=SystemClock.elapsedRealtime();
        Timeline.Schedule schedule=ReflectionHelpers.getField(bridge,"schedule");
        assertFalse(schedule.overdue(now+120000));
        assertTrue(schedule.overdue(now+300000));
        bridge.visible(true);
        assertTrue(schedule.overdue(now+300000));
        assertNull(alarms.peekNextScheduledAlarm());
    }
    @Test public void fourRoomRulesWithNoAcWaitForFifthMinuteAndKeepConnectionsUntilDone()throws Exception{
        ArrayList<Unit> units=new ArrayList<>(RoomDragTest.MemoryVault.saved);
        for(int i=1;i<4;i++)units.add(new Unit("0000bbc"+i,"Test"+i,"23456789abc"+i,new byte[16],59));
        RoomDragTest.MemoryVault.saved=units;
        assertEquals(0,Bridge.co2Mask(bridge));
        bridge.getSharedPreferences("automation",0).edit().putInt("co2Mask",Co2Rule.ALL).apply();
        sleep();bridge.hub.enable(true);
        main.idleFor(Duration.ofSeconds(281));
        for(Channel c:bridge.hub.units)assertFalse(c.connected());
        main.idleFor(Duration.ofSeconds(1));
        for(int i=0;i<4;i++){
            reply(i,i==0?700:900);
            State state=ReflectionHelpers.getField(bridge.hub.units.get(i),"state");
            state.mode=i==0?2:1;
            state.recirc=i==2?1:0;
            state.speed=i==1?5:7;
        }
        finish();
        for(int i=0;i<4;i++){
            Channel c=bridge.hub.units.get(i);
            assertEquals(i!=3,ReflectionHelpers.getField(c,"correction")!=null);
            assertTrue(c.connected());
        }
        PowerManager.WakeLock held=ReflectionHelpers.getField(bridge,"cpu");
        assertTrue(held.isHeld());
        bridge.hub.enable(false);main.idle();
        assertFalse(held.isHeld());
        assertTrue(log.report().contains(" 1 RESET FAILED"));
        assertTrue(log.report().contains(" 2 INTAKE FAILED"));
        assertTrue(log.report().contains(" 3 RECIRC FAILED"));
        for(Channel c:bridge.hub.units)assertFalse(c.connected());
    }
    @Test public void automationRespectsUserChoiceAndReadOnlyMode()throws Exception{
        sleep();
        for(int pass=0;pass<2;pass++){
            if(pass==1){
                bridge.getSharedPreferences("automation",0).edit().putInt("co2Mask",Co2Rule.RESET.bit).apply();
                bridge.hub.enable(true);
            }
            wakeAfter(15);reply(900);
            Channel c=bridge.hub.units.get(0);
            State s=ReflectionHelpers.getField(c,"state");s.mode=1;s.recirc=1;s.speed=8;
            finish();
            assertNull(ReflectionHelpers.getField(c,"correction"));
            assertFalse(c.connected());
        }
    }
    @Test public void suspendedCaptureDropsOldSnapshotAndRetries()throws Exception{
        sleep();wakeAfter(15);reply(980);
        ShadowSystemClock.simulateDeepSleep(Duration.ofHours(5));
        main.idleFor(Duration.ofMillis(1700));
        assertTrue(log.report().contains(" LATE"));
        assertEquals(Timeline.EMPTY,bridge.hub.history.read(ID,0,Recorder.tick()).getInt("now"));
        reply(690);finish();
        assertEquals(690,bridge.hub.history.read(ID,0,Recorder.tick()).getInt("now"));
    }
    @Test public void wifiLossAndStopCancelCollectionAndReleaseCpu()throws Exception{
        sleep();wakeAfter(16);
        PowerManager.WakeLock cpu=ReflectionHelpers.getField(bridge,"cpu");
        assertTrue(cpu.isHeld());
        ConnectivityManager.NetworkCallback cb=ReflectionHelpers.getField(bridge,"callback");
        cm.clearAllNetworks();cb.onLost(wifi);
        assertFalse(cpu.isHeld());assertNull(alarms.peekNextScheduledAlarm());
        assertFalse(bridge.hasWifi());assertFalse(bridge.hub.enabled());
        android.os.Handler timer=ReflectionHelpers.getField(bridge,"timer");
        Runnable task=ReflectionHelpers.getField(bridge,"sampleTask");
        assertFalse(timer.hasCallbacks(task));
        addWifi();cb.onAvailable(wifi);
        assertTrue(timer.hasCallbacks(task));
        assertEquals(1,alarms.getScheduledAlarms().size());
        assertTrue(bridge.hub.enabled());
        bridge.stopByUser();controller.destroy();controller=null;
        assertNull(alarms.peekNextScheduledAlarm());
        new SampleAlarm().onReceive(RuntimeEnvironment.getApplication(),new Intent());
        assertNull(Bridge.running);
        assertTrue(log.report().contains("USER_STOP"));
    }
    @Test public void stickyRestartWithoutWifiUsesOnlyPreviouslySeenKey(){
        byte[] key=new byte[32];key[0]=42;
        bridge.getSharedPreferences("session",0).edit().putString("verified."+ID,Base64.getEncoder().encodeToString(key)).apply();
        cm.clearAllNetworks();
        start(true);
        assertFalse(bridge.hasWifi());assertNull(alarms.peekNextScheduledAlarm());
        assertFalse(bridge.hub.enabled());
        assertTrue(ReflectionHelpers.<Boolean>getField(bridge,"knownOnly"));
        assertTrue(bridge.hub.units.get(0).knownKey(key));
        assertFalse(bridge.hub.units.get(0).knownKey(new byte[32]));
        assertTrue(log.report().contains("RESTART"));
        addWifi();
        ReflectionHelpers.<ConnectivityManager.NetworkCallback>getField(bridge,"callback").onAvailable(wifi);
        assertTrue(bridge.hub.enabled());
        assertEquals(1,alarms.getScheduledAlarms().size());
    }
    @Test public void emptyCaptureDoesNotCountAsSuccess(){
        log.begin(Recorder.tick()/60,true);
        log.result(Recorder.tick()/60,0,0);
        Trace.clear();
        assertTrue(log.latest(false).contains("нет"));
        assertTrue(log.report().contains(" 1 1 0 1 0 0 1"));
        for(int i=0;i<80;i++)log.event(BackgroundLog.Event.WIFI_DOWN);
        assertEquals(32,log.report().split(" WIFI_DOWN",-1).length-1);
        log.clear();assertFalse(log.report().contains(" WIFI_DOWN"));
    }
}
