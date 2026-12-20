package io.airdial.remote;

import android.os.Handler;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import org.eclipse.paho.client.mqttv3.*;
import org.eclipse.paho.client.mqttv3.persist.MemoryPersistence;
import static io.airdial.remote.Trace.Event.*;

/** One clean MQTT session per bridge. Only subscriptions scoped to saved grants.
 * Wire format based on he110/ha-rusclimate (MIT), see licenses/ha-rusclimate.txt. */
final class Internet implements AutoCloseable {
    private final Hub hub;
    private final Handler timer;
    private final ExecutorService io=Executors.newSingleThreadExecutor();
    private final Runnable retry=this::ensure;
    private volatile Session active;
    private boolean wanted,closed,wasWifi;
    private int backoff=4;
    private final class Session implements MqttCallback {
        MqttAsyncClient client;
        final Map<String,Channel> devices=new HashMap<>();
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
                String id="Android "+UUID.randomUUID().toString().replace("-","");
                client=new MqttAsyncClient("ssl://mqtt.cloud.rusklimat.ru:8883",id,new MemoryPersistence());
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
                stage=3;
                IMqttToken ack=client.subscribe(filters,new int[i]);
                ack.waitForCompletion(4500);
                for(int qos:ack.getGrantedQos())if(qos==128)Trace.add(CLOUD_DENIED,0);
                timer.post(()->{
                    if(active!=this)return;
                    Trace.add(CLOUD_READY,devices.size());
                    hub.cloudStatus=Ui.t("Ждём приборы","Waiting for devices");backoff=4;
                });
            }catch(Exception failure){
                failed(stage,failure);
            }
        }
        void release(){
            if(client==null)return;
            try{client.disconnectForcibly(0,500,false);}catch(Exception ignored){}
            try{client.close(true);}catch(Exception ignored){}
        }
        private void failed(int stage,Throwable failure){
            int code=failure instanceof MqttException?((MqttException)failure).getReasonCode():0;
            timer.post(()->{
                if(active!=this)return;
                Trace.add(CLOUD_LOST,stage,code);drop();
                hub.cloudStatus=Ui.t("Нет связи с облаком","Cloud offline");
                timer.removeCallbacks(retry);
                if(wanted)timer.postDelayed(retry,backoff*1000L);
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
    Internet(Hub h,Handler handler){hub=h;timer=handler;}
    void demand(boolean wifi){
        if(closed)return;
        boolean changed=wasWifi!=wifi;
        wasWifi=wifi;
        if(!wanted||changed){
            wanted=true;timer.removeCallbacks(retry);
            if(wifi)timer.postDelayed(retry,4000);else ensure();
        }
    }
    private void ensure(){
        if(closed||!wanted)return;
        boolean missing=false;
        for(Channel c:hub.units)if(!c.connected()||c.inUse()){missing=true;break;}
        if(!missing){
            drop();hub.cloudStatus="";
        }else if(active==null){
            if(BuildConfig.BROKER_USER.isEmpty()||BuildConfig.BROKER_PASS.isEmpty()){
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
        timer.removeCallbacks(retry);
        if(wasWifi)timer.postDelayed(retry,12000);
    }
    boolean correcting(){
        Session s=active;
        if(s!=null)for(Channel channel:s.devices.values())if(channel.correcting())return true;
        return false;
    }
    void tick(){Session s=active;if(s!=null)for(Channel c:s.devices.values())c.advanceCloud();}
    private void drop(){
        Session s=active;active=null;
        if(s==null)return;
        for(Channel c:hub.units)c.detach();
        io.execute(s::release);
    }
    void pause(){
        wanted=false;timer.removeCallbacks(retry);drop();hub.cloudStatus="";
    }
    public void close(){closed=true;pause();io.shutdown();}
}
