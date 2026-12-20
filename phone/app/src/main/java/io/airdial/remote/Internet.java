package io.airdial.remote;

import android.os.Handler;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import java.util.function.IntSupplier;
import org.eclipse.paho.client.mqttv3.*;
import org.eclipse.paho.client.mqttv3.persist.MemoryPersistence;
import static io.airdial.remote.Trace.Event.*;

/** One clean MQTT session per bridge. Only subscriptions scoped to saved grants.
 * Wire format based on he110/ha-rusclimate (MIT), see licenses/ha-rusclimate.txt. */
final class Internet implements AutoCloseable {
    interface ClientFactory { MqttAsyncClient create() throws MqttException; }
    private final Hub hub;
    private final Handler timer;
    private final ClientFactory clients;
    private final ExecutorService io=Executors.newSingleThreadExecutor();
    private final Runnable reconnect=this::ensure;
    private final Runnable checkLocal=this::ensure;
    private final Runnable recheck=this::settled;
    private final boolean continuous;
    private Session invalidated;
    private volatile Session active;
    private boolean wanted,closed,wasWifi,background;
    private int backoff=4;
    private final IntSupplier network;
    private long nextManual;
    private String problem="";
    static final class Subscriptions {
        private String[] missing=new String[0];
        private int delay=15;
        String[] missing(){return missing;}
        int acknowledge(String[] requested,int[] granted){
            ArrayList<String> denied=new ArrayList<>();
            for(int i=0;i<requested.length;i++){
                if(granted==null||i>=granted.length||granted[i]<0||granted[i]>2)denied.add(requested[i]);
            }
            missing=denied.toArray(new String[0]);
            if(missing.length==0){delay=15;return 0;}
            int seconds=delay;
            delay=Math.min(300,delay*2);
            return seconds;
        }
    }
    private final class Session implements MqttCallback {
        final int route=network.getAsInt();
        volatile MqttAsyncClient client;
        final Map<String,Channel> devices=new LinkedHashMap<>();
        final Subscriptions subscriptions=new Subscriptions();
        final Runnable resubscribe=()->retryMissing(false);
        boolean subscribing=true;
        boolean publish(String prefix,String key,String value){
            if(active!=this||client==null||!client.isConnected())return false;
            try{
                client.publish(prefix+"/control/"+key,value.getBytes(StandardCharsets.UTF_8),0,false);
                return true;
            }catch(Exception ignored){return false;}
        }
        void open(){
            if(active!=this)return;
            int stage=1;
            try{
                client=clients.create();
                MqttConnectOptions opt=new MqttConnectOptions();
                opt.setMqttVersion(MqttConnectOptions.MQTT_VERSION_3_1_1);
                opt.setCleanSession(true);opt.setAutomaticReconnect(false);
                opt.setConnectionTimeout(7);opt.setKeepAliveInterval(120);
                opt.setHttpsHostnameVerificationEnabled(true);
                opt.setUserName(BuildConfig.BROKER_USER);opt.setPassword(BuildConfig.BROKER_PASS.toCharArray());
                client.setCallback(this);
                stage=2;
                client.connect(opt).waitForCompletion(8500);
                if(active!=this)return;
                String[] filters=new String[devices.size()];int i=0;
                for(String path:devices.keySet())filters[i++]=path+"/state/#";
                subscribe(filters);
            }catch(Exception failure){
                failed(stage,failure);
            }
        }
        void subscribe(String[] filters){
            if(active!=this)return;
            try{
                IMqttToken ack=client.subscribe(filters,new int[filters.length]);
                ack.waitForCompletion(4500);
                int[] granted=ack.getGrantedQos();
                timer.post(()->subscribed(filters,granted,null));
            }catch(Exception failure){
                if(!client.isConnected())failed(3,failure);
                else timer.post(()->subscribed(filters,null,failure));
            }
        }
        void subscribed(String[] filters,int[] granted,Exception failure){
            if(active!=this)return;
            subscribing=false;
            int seconds=subscriptions.acknowledge(filters,granted);
            int denied=subscriptions.missing().length;
            if(denied<devices.size()){
                Trace.add(CLOUD_READY,devices.size()-denied);
                backoff=4;
            }
            if(seconds==0){
                problem="";hub.cloudStatus=Ui.t("Ждём приборы","Waiting for devices");
                return;
            }
            if(failure==null){
                Trace.add(CLOUD_DENIED,0,denied);
                problem=Ui.t("Облако отклонило подписки","Cloud subscriptions denied")+" · "+denied;
            }else problem=CloudFailure.report(3,failure,route);
            hub.cloudStatus=problem;
            timer.postDelayed(resubscribe,seconds*1000L);
        }
        void retryMissing(boolean manual){
            if(active!=this||subscribing)return;
            Set<String> filters=new LinkedHashSet<>(Arrays.asList(subscriptions.missing()));
            if(manual)for(Map.Entry<String,Channel> device:devices.entrySet()){
                if(!device.getValue().connected())filters.add(device.getKey()+"/state/#");
            }
            if(filters.isEmpty())return;
            timer.removeCallbacks(resubscribe);
            subscribing=true;
            io.execute(()->subscribe(filters.toArray(new String[0])));
        }
        void release(){
            if(client==null)return;
            try{client.disconnectForcibly(0,500,false);}catch(Exception ignored){}
            try{client.close(true);}catch(Exception ignored){}
        }
        private void failed(int stage,Throwable failure){
            timer.post(()->{
                if(active!=this)return;
                drop();
                problem=CloudFailure.report(stage,failure,route);
                hub.cloudStatus=problem;
                timer.removeCallbacks(checkLocal);
                timer.removeCallbacks(reconnect);
                if(wanted)timer.postDelayed(reconnect,backoff*1000L);
                backoff=Math.min(backoff*2,90);
            });
        }
        @Override public void connectionLost(Throwable reason){failed(4,reason);}
        @Override public void deliveryComplete(IMqttDeliveryToken ignored){}
        @Override public void messageArrived(String topic,MqttMessage msg){
            if(active!=this||msg.getPayload().length>(topic.contains("/state/sched/")?1024:256))return;
            int at=topic.indexOf("/state/");
            if(at<0)return;
            Channel c=devices.get(topic.substring(0,at));
            if(c==null)return;
            c.receive(topic.substring(at+7),new String(msg.getPayload(),StandardCharsets.UTF_8).trim(),msg.isRetained());
        }
    }
    Internet(Hub h,Handler handler,IntSupplier network){
        this(h,handler,network,BuildConfig.BROKER_USER.isEmpty()||BuildConfig.BROKER_PASS.isEmpty()?null:
            ()->new MqttAsyncClient("ssl://mqtt.cloud.rusklimat.ru:8883",
                "Android "+UUID.randomUUID().toString().replace("-",""),new MemoryPersistence()));
    }
    Internet(Hub h,Handler handler,IntSupplier network,ClientFactory clients){
        hub=h;timer=handler;this.network=network;this.clients=clients;
        continuous=h.units.stream().anyMatch(c->!c.unit.ac());
    }
    String problem(){return problem;}
    void routeChanged(boolean changed){
        if(closed||!wanted||!changed&&problem.isEmpty())return;
        if(changed)invalidated=active;
        timer.removeCallbacks(recheck);
        timer.postDelayed(recheck,800);
    }
    private void settled(){
        if(closed||!wanted)return;
        if(active!=null){
            if(invalidated!=active)return;
            for(Channel c:hub.units)if(c.inUse()){routeChanged(true);return;}
            drop();
        }
        backoff=4;nextManual=0;
        ensure();
    }
    void refresh(boolean wifi){refresh(wifi,false);}
    void retry(boolean wifi){refresh(wifi,true);}
    private void refresh(boolean wifi,boolean manual){
        if(closed||active!=null&&!manual)return;
        long now=android.os.SystemClock.elapsedRealtime();
        if(now<nextManual)return;
        nextManual=now+2000;
        wanted=true;wasWifi=wifi;
        if(active!=null)active.retryMissing(true);
        else ensure();
    }
    void demand(boolean wifi){
        if(closed)return;
        boolean changed=wasWifi!=wifi,resumed=background;
        wasWifi=wifi;background=false;
        if(!wanted||changed){
            backoff=4;nextManual=0;wanted=true;timer.removeCallbacks(reconnect);
            if(changed&&active!=null&&active.route!=network.getAsInt())routeChanged(true);
            else if(wifi&&!continuous)timer.postDelayed(reconnect,4000);
            else ensure();
        }else if(resumed&&wifi&&!continuous&&(active!=null||problem.isEmpty()))ensure();
    }
    void background(){
        if(closed)return;
        background=true;
        timer.removeCallbacks(checkLocal);
        if(!wanted&&continuous){
            wasWifi=(network.getAsInt()&1)!=0;
            wanted=true;
            ensure();
        }
    }
    private void ensure(){
        if(closed||!wanted)return;
        timer.removeCallbacks(checkLocal);
        timer.removeCallbacks(reconnect);
        boolean missing=continuous||hub.units.stream().anyMatch(c->!c.connected()||c.inUse());
        if(!missing){
            drop();problem="";hub.cloudStatus="";
        }else if(active==null){
            if(clients==null){
                hub.cloudStatus=Ui.t("Облако не настроено","Cloud not configured");Trace.add(CLOUD_CONFIG);return;
            }
            Session s=new Session();
            for(Channel c:hub.units){
                String prefix=CloudWire.prefix(c.unit);
                s.devices.put(prefix,c.attach((key,value)->s.publish(prefix,key,value)));
            }
            active=s;hub.cloudStatus=Ui.t("Связь с облаком","Cloud connection");
            Trace.add(CLOUD_CONNECT,s.devices.size());
            io.execute(s::open);
        }
        if(wasWifi&&!continuous&&!background)timer.postDelayed(checkLocal,12000);
    }
    boolean correcting(){
        Session s=active;
        if(s!=null)for(Channel channel:s.devices.values())if(channel.correcting())return true;
        return false;
    }
    void tick(){Session s=active;if(s!=null)for(Channel c:s.devices.values())c.advanceCloud();}
    private void drop(){
        Session s=active;active=null;
        invalidated=null;
        if(s==null)return;
        timer.removeCallbacks(s.resubscribe);
        for(Channel c:hub.units)c.detach();
        io.execute(s::release);
    }
    void pause(){
        timer.removeCallbacks(recheck);
        timer.removeCallbacks(checkLocal);
        wanted=false;backoff=4;nextManual=0;timer.removeCallbacks(reconnect);drop();problem="";hub.cloudStatus="";
    }
    public void close(){closed=true;pause();io.shutdown();}
}
