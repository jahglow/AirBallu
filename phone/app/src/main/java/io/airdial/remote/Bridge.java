package io.airdial.remote;

import android.app.*;
import android.content.Intent;
import android.net.*;
import android.os.*;
import java.util.*;

public final class Bridge extends Service {
    static volatile Bridge running;
    Hub hub;
    static volatile String problem="";
    boolean hasWifi(){return wifi!=null;}
    String searchStatus(){
        if(wifi==null)return hub.link();
        String local=discovery==null?Ui.t("Пауза между замерами","Between readings"):discovery.status();
        return internet!=null&&!internet.problem().isEmpty()?local+" · "+internet.problem():local;
    }
    void refreshMissing(){
        if(running!=this||!visible)return;
        if(discovery!=null)discovery.refreshMissing();
        retryCloud();
    }
    private void retryCloud(){
        if(internet!=null&&cm.getActiveNetwork()!=null)internet.refresh(hasWifi());
    }
    boolean canSample(){return hasWifi()||internet!=null&&cm.getActiveNetwork()!=null;}
    void retry(){
        if(running!=this||!canSample())return;
        Trace.add(Trace.Event.RETRY);
        retryCloud();
        if(!hasWifi())return;
        knownOnly=false;
        if(discovery!=null)discovery.close();
        discovery=null;
        for(Channel c:hub.units)if(!c.connected())c.sleep();
        demand();
    }
    private ConnectivityManager cm;
    private ConnectivityManager.NetworkCallback callback;
    private Internet internet;
    private int cloudNetwork(){
        return transport(cm.getNetworkCapabilities(cm.getActiveNetwork()));
    }
    private static int transport(NetworkCapabilities cap){
        if(cap==null)return 0;
        return (cap.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)?1:0)
            |(cap.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)?2:0)
            |(cap.hasTransport(NetworkCapabilities.TRANSPORT_VPN)?4:0);
    }
    void account(boolean signedIn){
        if(running!=this||signedIn==(internet!=null))return;
        if(signedIn)internet=new Internet(hub,timer,this::cloudNetwork);
        else{internet.close();internet=null;}
        sample(false);
    }
    private final Runnable advanceRemote=new Runnable(){
        public void run(){
            if(internet==null||running!=Bridge.this)return;
            internet.tick();
            if(internet.correcting())timer.postDelayed(this,150);
        }
    };
    private ConnectivityManager.NetworkCallback primary;
    private Discovery discovery;
    private WatchLink watch;
    private Network wifi;
    private Recorder recorder;
    private final Handler timer=new Handler(Looper.getMainLooper());
    private volatile boolean visible,samplingOnly;
    private boolean knownOnly,hasBreezers;
    private final Timeline.Schedule schedule=new Timeline.Schedule();
    List<int[]> recentAc(String id,long now){return recorder.recentAc(id,now);}
    private BackgroundLog log;
    private PowerManager power;
    private final SampleAlarm alarm=new SampleAlarm();
    private PowerManager.WakeLock cpu;
    private long started,backgroundHour=-1,lastDemand,nextAutomation;
    private boolean fromAlarm,manualStart;
    private int emptyPolls;
    private static final class Corrections {
        final Set<Channel> attempted=new HashSet<>();
        final int mask;
        Corrections(int mask){this.mask=mask;}
        int active;
        boolean captured,stored;
    }
    private Corrections corrections;
    static int co2Mask(android.content.Context ctx){
        return ctx.getSharedPreferences("automation",0).getInt("co2Mask",0)&Co2Rule.ALL;
    }
    private final Runnable sampleTask=()->sample(false);
    private final Runnable capture=this::finishSample;
    private final Runnable idle=()->{
        if(visible || running!=this)return;
        // Away from home keep one passive subscription. Re-subscribing every five
        // minutes would only replay old values and miss live sensor changes.
        if(internet!=null&&hasWifi()){
            // A Wi-Fi network outside the home can still be an internet-only connection.
            for(Channel c:hub.units)if(c.connected()){internet.pause();break;}
        }
        Trace.add(Trace.Event.PAUSE);
        if(discovery!=null)discovery.close();
        discovery=null;
        for(Channel c:hub.units){
            c.sleep();
        }
    };
    private final Runnable earlyCapture=()->{
        if(!samplingOnly||visible||running!=this||!canSample())return;
        // A missing split must not hold up the work on a responding breezer.
        checkCo2();
        for(Channel c:hub.units){
            if(!c.hasSample())return;
        }
        finishSample();
    };
    private void checkCo2(){
        Corrections batch=corrections;
        if(batch==null||!samplingOnly||visible||!hub.enabled()||
                SystemClock.elapsedRealtime()-started>10000L)return;
        for(Channel c:hub.units){
            if(c.unit.ac()||batch.attempted.contains(c)||!c.route().connected()||c.inUse())continue;
            final int room=c.index;
            if(c.route().startCorrection(batch.mask,(rule,result)->timer.post(()->{
                if(running!=this)return;
                log.correction(room,rule,result);
                if(--batch.active==0 && corrections==batch && batch.captured){
                    if(batch.stored)releaseCpu();
                    if(samplingOnly&&!visible){timer.removeCallbacks(idle);idle.run();}
                }
            }))){
                batch.attempted.add(c);
                batch.active++;
                if(internet!=null){timer.removeCallbacks(advanceRemote);timer.post(advanceRemote);}
            }
        }
    }
    void visible(boolean shown) {
        long now=SystemClock.elapsedRealtime();
        boolean overdue=shown&&canSample()&&(emptyPolls>=2||schedule.overdue(now));
        if(overdue&&!visible&&discovery!=null&&now-lastDemand>=16000)idle.run();
        if(log!=null && shown!=visible)
            log.event(shown?BackgroundLog.Event.FOREGROUND:BackgroundLog.Event.BACKGROUND);
        boolean resumed=shown&&!visible;
        visible=shown;
        if(shown){
            alarm.cancel();
            emptyPolls=0;
            if(overdue)sample(false);
            else demand();
            if(resumed&&internet!=null&&!internet.problem().isEmpty())retryCloud();
        }else{
            if(canSample())alarm.arm(this);
            timer.removeCallbacks(idle);timer.postDelayed(idle,16000);
        }
    }
    private void demand() { demand(false); }
    private void demand(boolean samples) {
        samplingOnly=samples;
        if(running!=this)return;
        if(!samples)lastDemand=SystemClock.elapsedRealtime();
        timer.removeCallbacks(idle);
        if(!visible)timer.postDelayed(idle,16000);
        if(internet!=null&&cm.getActiveNetwork()!=null)internet.demand(hasWifi());
        if(!hasWifi())return;
        if(discovery==null) {
            boolean cached=true;
            for(Channel c:hub.units)cached&=c.resume();
            discovery=new Discovery(this,wifi,hub,knownOnly,cached);
        }
    }
    void onAlarm(){
        alarm.cancel();
        if(running!=this||visible||!canSample())return;
        Trace.add(Trace.Event.WAKE);
        // Timer and alarm may be delivered together at the end of Doze.
        if(schedule.overdue(SystemClock.elapsedRealtime()))sample(true);
        else alarm.arm(this);
    }
    private void holdCpu(long timeout){
        try{
            cpu=power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"AirBallu:sample");
            cpu.setReferenceCounted(false);
            cpu.acquire(timeout);
        }catch(RuntimeException e){
            cpu=null;
            Trace.add(Trace.Event.WAKE_ERROR);log.event(BackgroundLog.Event.WAKE_ERROR);
        }
    }
    private void releaseCpu(){
        if(cpu!=null && cpu.isHeld())cpu.release();
        cpu=null;
    }
    private void cancelSample(){
        corrections=null;
        timer.removeCallbacks(sampleTask);timer.removeCallbacks(capture);timer.removeCallbacks(earlyCapture);
        releaseCpu();
    }
    private void finishSample(){
        if(running!=this)return;
        timer.removeCallbacks(capture);timer.removeCallbacks(earlyCapture);
        // Never move a pre-sleep reading into the waking hour.
        if(SystemClock.elapsedRealtime()-started>25000L){
            Trace.add(Trace.Event.LATE_SAMPLE);log.event(BackgroundLog.Event.LATE);
            cancelSample();
            if(!visible)idle.run();
            sample(false);
            return;
        }
        checkCo2();
        Corrections batch=corrections;
        if(batch!=null)batch.captured=true;
        boolean correcting=batch!=null && batch.active!=0;
        // For a late reply allow up to three short command confirmations.
        if(correcting && cpu!=null && SystemClock.elapsedRealtime()-started>4500L){
            releaseCpu();holdCpu(6500L);
        }
        PowerManager.WakeLock held=cpu;
        Recorder.Counts counts=recorder.capture(fromAlarm,()->{
            if(batch!=null)batch.stored=true;
            if(cpu==held && (batch==null||batch.active==0))releaseCpu();
        });
        Trace.add(Trace.Event.SAMPLE,backgroundHour<0?0:1,counts.breezers,counts.ac);
        if(backgroundHour>=0)log.result(backgroundHour,counts.breezers,counts.ac);
        if(samplingOnly&&!visible){
            // Avoid repeated long Wi-Fi scans on a network with no usable devices.
            if(counts.breezers+counts.ac==0&&!hub.viaCloud()){
                if(++emptyPolls>=2){
                    timer.removeCallbacks(sampleTask);
                    timer.postDelayed(sampleTask,schedule.backOff(started,SystemClock.elapsedRealtime()));
                }
            }else emptyPolls=0;
            if(!correcting){timer.removeCallbacks(idle);idle.run();}
        }
    }
    private void sample(boolean wake) {
        if(running!=this)return;
        cancelSample();
        started=SystemClock.elapsedRealtime();
        fromAlarm=wake;
        if(!canSample()){
            if(internet!=null)internet.pause();
            alarm.cancel();
            long now=Recorder.tick(),delay=recorder.outdoorDelay(now);
            if(delay<0)return;
            if(delay==0){
                NetworkCapabilities cap=cm.getNetworkCapabilities(cm.getActiveNetwork());
                if(cap!=null && cap.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)){
                    recorder.outdoorOnly(now);
                    delay=60*Timeline.INTERVAL;
                }else delay=Timeline.Schedule.PERIOD;
            }
            timer.postDelayed(sampleTask,delay);
            return;
        }
        timer.postDelayed(sampleTask,schedule.start(started));
        if(!visible)alarm.arm(this);
        // A suspended Handler may not yet have processed the previous idle timeout.
        if(!visible && discovery!=null && started-lastDemand>=16000)idle.run();
        boolean cold=!visible&&discovery==null&&(lastDemand==0||started-lastDemand>=16000);
        backgroundHour=visible||manualStart?-1:Recorder.tick()/60;
        if(backgroundHour>=0){
            if(cold&&hasBreezers&&started>=nextAutomation){
                int mask=co2Mask(this);
                if(mask!=0){
                    corrections=new Corrections(mask);
                    nextAutomation=started+Timeline.Schedule.PERIOD;
                }
            }
            if(wake||!power.isInteractive())holdCpu(11000L);
            log.begin(backgroundHour,wake);
        }
        demand(cold);
        if(cold)timer.postDelayed(earlyCapture,1600);
        timer.postDelayed(capture,cold?8500:9500);
    }
    volatile String status=Ui.t("Только телефон","Phone only");

    @SuppressWarnings("deprecation")
    static Network home(ConnectivityManager cm) {
        Network active=cm.getActiveNetwork();
        NetworkCapabilities cap=cm.getNetworkCapabilities(active);
        if(cap!=null && cap.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
            && !cap.hasTransport(NetworkCapabilities.TRANSPORT_VPN))return active;
        for(Network n:cm.getAllNetworks()){
            NetworkCapabilities other=cm.getNetworkCapabilities(n);
            if(other!=null&&other.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                &&!other.hasTransport(NetworkCapabilities.TRANSPORT_VPN))return n;
        }
        return null;
    }
    static boolean vpn(ConnectivityManager cm) {
        NetworkCapabilities cap=cm.getNetworkCapabilities(cm.getActiveNetwork());
        return cap!=null&&cap.hasTransport(NetworkCapabilities.TRANSPORT_VPN);
    }
    @Override public IBinder onBind(Intent intent) { return null; }
    void stopByUser(){
        log.event(BackgroundLog.Event.USER_STOP);
        hub.enable(false);
        alarm.cancel();
        stopSelf();
    }
    @Override public int onStartCommand(Intent intent,int flags,int id) {
        if(running==this)return START_STICKY;
        boolean restored=intent==null;
        NotificationManager nm=getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel("bridge",Ui.connection(),NotificationManager.IMPORTANCE_LOW));
        PendingIntent open=PendingIntent.getActivity(this,0,new Intent(this,MainActivity.class),PendingIntent.FLAG_IMMUTABLE);
        startForeground(9,new Notification.Builder(this,"bridge").setSmallIcon(R.drawable.air)
            .setContentTitle(Ui.t("AirBallu · сбор показаний","AirBallu · collecting readings")).setContentText(Ui.t("Открыть управление устройствами","Open device controls"))
            .setContentIntent(open).setOngoing(true).build());
        cm=getSystemService(ConnectivityManager.class);
        power=getSystemService(PowerManager.class);
        log=new BackgroundLog(this);
        log.event(restored?BackgroundLog.Event.RESTART:BackgroundLog.Event.START);
        problem="";
        Network net=home(cm);
        if(vpn(cm))Trace.add(Trace.Event.VPN_ACTIVE);
        Trace.add(net==null?Trace.Event.WIFI_MISSING:Trace.Event.WIFI_READY);
        log.event(net==null?BackgroundLog.Event.WIFI_DOWN:BackgroundLog.Event.WIFI_UP);
        try {
            android.content.SharedPreferences modes=getSharedPreferences("modes",0);
            android.content.SharedPreferences session=getSharedPreferences("session",0);
            if(!restored)session.edit().putBoolean("watch",intent.getBooleanExtra("watch",false)).apply();
            knownOnly=restored;
            hub=new Hub(new Vault(this).read(),room->modes.getInt(room,2),
                (room,mode)->modes.edit().putInt(room,mode).apply());
            if(hub.units.isEmpty()){stopSelf();return START_NOT_STICKY;}
            for(Channel c:hub.units){
                if(!c.unit.ac())hasBreezers=true;
                String key="verified."+c.unit.id;
                String saved=session.getString(key,"");
                c.restoreKey(saved.isEmpty()?null:Base64.getDecoder().decode(saved),bytes->{
                    String encoded=Base64.getEncoder().encodeToString(bytes);
                    if(!encoded.equals(session.getString(key,"")))session.edit().putString(key,encoded).apply();
                });
            }
            Trace.add(Trace.Event.START_ROOMS,hub.units.size());
            callback=new ConnectivityManager.NetworkCallback() {
                public void onLost(Network n) {
                    if(running!=Bridge.this || !n.equals(wifi))return;
                    Trace.add(Trace.Event.WIFI_LOST);
                    log.event(BackgroundLog.Event.WIFI_DOWN);
                    alarm.cancel();emptyPolls=0;
                    wifi=null;knownOnly=true;
                    timer.removeCallbacks(idle);
                    if(discovery!=null)discovery.close();
                    discovery=null;
                    hub.enable(false);
                    for(Channel c:hub.units)c.lostWifi();
                    Network other=home(cm);
                    if(other!=null&&!other.equals(n))wifi=other;
                    if(wifi!=null){hub.enable(true);log.event(BackgroundLog.Event.WIFI_UP);}
                    sample(false);
                }
                public void onAvailable(Network n) {
                    if(running!=Bridge.this||wifi!=null)return;
                    log.event(BackgroundLog.Event.WIFI_UP);
                    wifi=n;hub.enable(true);Trace.add(Trace.Event.WIFI_READY);sample(false);
                }
            };
            cm.registerNetworkCallback(new NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_WIFI).build(),callback,timer);
            wifi=net;
            hub.enable(net!=null);
            recorder=new Recorder(this,hub,getSharedPreferences("readings",0).getBoolean("outdoor",false));
            hub.history=recorder;
            try{if(!new Vault(this).session().isEmpty())internet=new Internet(hub,timer,this::cloudNetwork);}
            catch(Exception unavailable){Trace.add(Trace.Event.CLOUD_CONFIG);}
            primary=new ConnectivityManager.NetworkCallback(){
                private Network last=cm.getActiveNetwork();
                private int previous=cloudNetwork();
                private boolean validated;
                @Override public void onCapabilitiesChanged(Network n,NetworkCapabilities cap){
                    if(!n.equals(last)||running!=Bridge.this)return;
                    int current=transport(cap);
                    boolean online=cap.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
                    boolean changed=previous!=0&&current!=previous;
                    if(internet!=null&&(changed||online&&!validated)){
                        if(changed)Trace.add(Trace.Event.CLOUD_ROUTE,previous,current);
                        internet.routeChanged(changed);
                    }
                    previous=current;validated=online;
                }
                @Override public void onAvailable(Network n){
                    if(n.equals(last))return;
                    last=n;primaryChanged();
                }
                @Override public void onLost(Network n){
                    if(n.equals(last)){last=null;primaryChanged();}
                }
                private void primaryChanged(){
                    previous=0;validated=false;
                    if(running!=Bridge.this||internet==null)return;
                    internet.pause();
                    if(!hasWifi())sample(false);
                    else if(visible)internet.demand(true);
                }
            };
            cm.registerDefaultNetworkCallback(primary,timer);
            running=this;
            manualStart=!restored;
            sample(false);
            manualStart=false;
            if(session.getBoolean("watch",false) && !BuildConfig.WATCH_PEER.isEmpty()) {
                status=Ui.t("Поиск часов","Looking for watch");
                watch=new WatchLink(this,hub,s -> status=s,this::demand);
            }
        } catch(Exception e) {
            problem=Ui.t("Ошибка запуска · сохраните отчёт","Startup failed · save a report");Trace.add(Trace.Event.SERVICE_ERROR,e instanceof SecurityException?1:2);
            log.event(BackgroundLog.Event.START_ERROR);
            stopSelf();return START_NOT_STICKY;
        }
        return START_STICKY;
    }
    @Override public void onDestroy() {
        Trace.add(Trace.Event.STOP);running=null;
        if(log!=null)log.event(BackgroundLog.Event.STOP);
        alarm.cancel();releaseCpu();
        timer.removeCallbacksAndMessages(null);
        if(internet!=null)internet.close();
        if(primary!=null)try{cm.unregisterNetworkCallback(primary);}catch(RuntimeException ignored){}
        if(recorder!=null) recorder.close();
        if(hub!=null) hub.close();
        if(discovery!=null) discovery.close();
        if(watch!=null) watch.close();
        if(callback!=null) try { cm.unregisterNetworkCallback(callback); } catch(RuntimeException ignored) {}
        super.onDestroy();
    }
}
