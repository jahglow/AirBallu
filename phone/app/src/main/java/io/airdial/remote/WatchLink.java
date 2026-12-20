package io.airdial.remote;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import com.huawei.wearengine.HiWear;
import com.huawei.wearengine.device.Device;
import com.huawei.wearengine.p2p.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;
import java.util.function.Consumer;

final class WatchLink implements AutoCloseable {
    private final Handler main=new Handler(Looper.getMainLooper());
    private final ExecutorService worker=new ThreadPoolExecutor(1,1,0,TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(4),new ThreadPoolExecutor.DiscardPolicy());
    private final Context app;
    private final Consumer<String> status;
    private final Hub hub;
    private final Runnable demand;
    private final P2pClient client;
    private Receiver receiver;
    private volatile boolean closed;
    private volatile Device current;
    WatchLink(Context app,Hub hub,Consumer<String> status,Runnable demand) {
        this.demand=demand;
        this.app=app.getApplicationContext(); this.hub=hub; this.status=status;
        client=HiWear.getP2pClient(this.app);
        client.setPeerPkgName(BuildConfig.WATCH_PACKAGE);
        client.setPeerFingerPrint(BuildConfig.WATCH_PEER);
        refresh();
    }
    private void refresh() {
        if(closed) return;
        HiWear.getDeviceClient(app).getBondedDevices().addOnSuccessListener(devices -> {
            if(closed) return;
            Device selected=null;
            for(Device d:devices) if(d.isConnected() && d.getP2pCapability()!=Device.DEVICE_CAPABILITY_NOT_SUPPORT) {
                if(selected!=null) { detach(); status.accept(Ui.t("Оставьте одни часы подключёнными","Keep one watch connected")); return; }
                selected=d;
            }
            if(selected==null) { detach(); status.accept(Ui.t("Подключите часы в Huawei Health","Connect your watch in Huawei Health")); }
            else if(current==null || !selected.equals(current)) attach(selected);
        }).addOnFailureListener(e -> { if(!closed){detach();status.accept(Ui.t("Проверьте доступ Huawei Health","Check Huawei Health permissions"));} });
        main.postDelayed(this::refresh,current==null?30000:180000);
    }
    private void attach(Device device) {
        detach();
        current=device;
        receiver=message -> {
            if(closed || current!=device || message.getType()!=Message.MESSAGE_TYPE_DATA || message.getData()==null || message.getData().length>256) return;
            String request=new String(message.getData(),StandardCharsets.UTF_8);
            final org.json.JSONObject query;
            try { query=new org.json.JSONObject(request); }
            catch(org.json.JSONException invalid) { return; }
            String operation=query.optString("op");
            final boolean ac=query.optInt("a",0)==1;
            final String selected=query.optString("u","");
            final boolean waitForRooms="get".equals(operation);
            if(!Integer.valueOf(Hub.WATCH_VERSION).equals(query.opt("v"))||!("get".equals(operation)||"set".equals(operation)))return;
            main.post(()->{if(!closed&&current==device)demand.run();});
            worker.execute(() -> {
                if(closed || current!=device) return;
                // Let cached LAN endpoints send the first report before replying on a cold open.
                if(waitForRooms) for(int i=0;i<14 && !closed;i++) {
                    boolean waiting=false;
                    for(Channel c:hub.units)if(c.unit.ac()==ac && (selected.isEmpty()||selected.equals(c.unit.id))){
                        if(c.route().connected()){waiting=false;break;}
                        waiting=true;
                    }
                    if(!waiting)break;
                    try { Thread.sleep(50); } catch(InterruptedException ex) { return; }
                }
                if(closed || current!=device) return;
                String response=hub.handle(request);
                if(response!=null) main.post(() -> reply(device,response));
            });
        };
        Receiver registered=receiver;
        client.registerReceiver(device,registered)
            .addOnSuccessListener(v -> {
                if(closed||receiver!=registered)unregister(registered);
                else status.accept(Ui.watchReady());
            })
            .addOnFailureListener(e -> { if(!closed&&receiver==registered) { detach(); status.accept(Ui.t("Нет связи с приложением часов","Watch app unavailable")); } });
    }
    private void reply(Device device,String text) {
        if(closed || current!=device) return;
        com.huawei.wearengine.p2p.Message payload=new com.huawei.wearengine.p2p.Message.Builder()
            .setPayload(text.getBytes(StandardCharsets.UTF_8)).build();
        client.send(device,payload,new SendCallback() {
            public void onSendResult(int code) { if(!closed&&current==device)status.accept(code==207?Ui.watchReady():Ui.t("Ошибка отправки ","Send error ")+code); }
            public void onSendProgress(long progress) {}
        }).addOnFailureListener(e -> {if(!closed&&current==device)status.accept(Ui.t("Проверьте связь с часами","Check watch connection"));});
    }
    private void unregister(Receiver old){
        try{client.unregisterReceiver(old);}catch(RuntimeException ignored){} // Health may already be gone.
    }
    private void detach() {
        Receiver old=receiver;
        receiver=null; current=null;
        if(old!=null)unregister(old);
    }
    public void close() {
        closed=true; main.removeCallbacksAndMessages(null);
        detach(); worker.shutdownNow();
    }
}
