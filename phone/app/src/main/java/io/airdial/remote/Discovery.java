package io.airdial.remote;

import android.content.Context;
import android.net.*;
import android.net.nsd.*;
import android.net.wifi.WifiManager;
import android.os.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import static io.airdial.remote.Trace.Event.*;

@SuppressWarnings("deprecation")
final class Discovery implements AutoCloseable {
    private final NsdManager nsd;
    private final WifiManager.MulticastLock lock;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final Network wifi;
    private final Channel.Binder route;
    private final boolean knownOnly;
    private final Hub hub;
    private final String iface;
    private final Queue<NsdServiceInfo> queue=new ArrayDeque<>();
    private boolean closed;
    private Resolver resolving;
    private NsdManager.DiscoveryListener active;
    private LocalSearch direct;
    private int round,request,found,resolved,raw,matches;
    private final Set<String> seen=new HashSet<>();
    private volatile String status=Ui.t("Подготовка поиска","Preparing to search");
    String status(){return status;}
    Discovery(Context ctx,Network network,Hub hub,boolean knownOnly,boolean cached) {
        this.knownOnly=knownOnly;
        this.wifi=network;this.hub=hub;
        ConnectivityManager cm=ctx.getSystemService(ConnectivityManager.class);
        LinkProperties lp=cm.getLinkProperties(network);
        // A saved endpoint can be reused after a pause or a VPN change.
        route=socket->{
            Network active=cm.getActiveNetwork();
            NetworkCapabilities caps=cm.getNetworkCapabilities(active);
            boolean vpn=caps!=null && caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN);
            Channel.route(socket,vpn,network.equals(active),network::bindSocket);
        };
        iface=lp==null?null:lp.getInterfaceName();
        nsd=ctx.getSystemService(NsdManager.class);
        lock=ctx.getApplicationContext().getSystemService(WifiManager.class).createMulticastLock("AirBallu:mdns");
        lock.setReferenceCounted(false);
        main.postDelayed(scanTask,cached?1800:500);
    }
    private final Runnable scanTask=this::scan;
    void refreshMissing(){
        if(closed||active!=null||direct!=null||!missing())return;
        main.removeCallbacks(scanTask);
        main.post(scanTask);
    }
    private boolean missing() {
        for(Channel c:hub.units)if(!c.connected())return true;
        return false;
    }
    private void scan() {
        if(closed)return;
        if(!missing()) {status=Ui.allOnline();main.postDelayed(scanTask,15000);return;}
        int epoch=++round;
        found=resolved=raw=matches=0;seen.clear();
        status=Ui.t("Ищем устройства в Wi-Fi · до 15 с","Searching Wi-Fi · up to 15 s");Trace.add(SCAN,epoch);
        for(Channel c:hub.units)c.search();
        try { lock.acquire(); }catch(RuntimeException e){ Trace.add(MULTICAST_DENIED); }
        active=new NsdManager.DiscoveryListener() {
            public void onDiscoveryStarted(String s){Trace.add(NSD_START);}
            public void onDiscoveryStopped(String s){}
            public void onStartDiscoveryFailed(String s,int code){Trace.add(NSD_START_FAIL,code);}
            public void onStopDiscoveryFailed(String s,int code){Trace.add(NSD_STOP_FAIL,code);}
            public void onServiceLost(NsdServiceInfo info){}
            public void onServiceFound(NsdServiceInfo info) {
                main.post(()->{
                    if(closed||epoch!=round||queue.size()>=24)return;
                    Trace.add(NSD_FOUND,++found);
                    queue.offer(info);next();
                });
            }
        };
        try {
            if(Build.VERSION.SDK_INT>=33)
                nsd.discoverServices("_syncleo._udp.",NsdManager.PROTOCOL_DNS_SD,wifi,main::post,active);
            else nsd.discoverServices("_syncleo._udp.",NsdManager.PROTOCOL_DNS_SD,active);
        } catch(RuntimeException e) {Trace.add(NSD_START_FAIL,-1);active=null;}
        main.postDelayed(()->{
            if(closed||epoch!=round)return;
            if(!missing()){complete();return;}
            direct=new LocalSearch(route,iface,(name,host,port,txt)->main.post(()->{
                if(!closed&&epoch==round)accept(name,host,port,txt,true);
            }));
        },2000);
        main.postDelayed(()->{
            if(closed||epoch!=round)return;
            complete();
        },14000);
        main.postDelayed(scanTask,hub.viaCloud()?120000:30000);
    }
    private void complete(){
        stopScan();
        Trace.add(SCAN_END,found,resolved,raw,matches);
        for(Channel c:hub.units)c.searchDone();
        status=!missing()?Ui.allOnline():
            matches>0?Ui.t("Есть совпадения · см. статус комнат","Matches found · see room status"):
            raw+resolved>0?Ui.t("Устройства видны, но не совпали со ссылками","Devices found, but none match your links"):
            found>0?Ui.t("Есть объявления, адреса не получены","Services found without network addresses"):Ui.t("Нет объявлений Syncleo в Wi-Fi","No Syncleo announcements on Wi-Fi");
    }
    private void stopResolution(){
        Resolver listener=resolving;
        resolving=null;request++;
        if(listener!=null && Build.VERSION.SDK_INT>=34)try{
            nsd.stopServiceResolution(listener);
        }catch(RuntimeException ignored){} // Resolution may have just finished.
    }
    private void stopScan(){
        ++round;stopResolution();queue.clear();
        if(direct!=null)direct.close();direct=null;
        if(active!=null)try{nsd.stopServiceDiscovery(active);}catch(RuntimeException ignored){}
        active=null;
        try{if(lock.isHeld())lock.release();}catch(RuntimeException ignored){}
    }
    // Older Android versions cannot cancel an outstanding resolve request.
    // A vendor NSD process holding this listener must not retain the service.
    private static final class Resolver implements NsdManager.ResolveListener {
        private final java.lang.ref.WeakReference<Discovery> owner;
        private final int serial;
        Resolver(Discovery d,int id){owner=new java.lang.ref.WeakReference<>(d);serial=id;}
        public void onResolveFailed(NsdServiceInfo s,int code){
            Discovery d=owner.get();if(d!=null)d.done(serial,null,code);
        }
        public void onServiceResolved(NsdServiceInfo s){
            Discovery d=owner.get();if(d!=null)d.done(serial,s,0);
        }
    }
    private void next(){
        if(closed||resolving!=null||queue.isEmpty())return;
        NsdServiceInfo info=queue.remove();int serial=++request;
        resolving=new Resolver(this,serial);
        main.postDelayed(()->{if(!closed&&serial==request&&resolving!=null){
            Trace.add(NSD_RESOLVE_TIMEOUT);stopResolution();next();
        }},3300);
        try {
            nsd.resolveService(info,resolving);
        }catch(RuntimeException e){done(serial,null,-1);}
    }
    private void done(int serial,NsdServiceInfo info,int error) {
        main.post(()->{
            if(closed||serial!=request||resolving==null)return;
            resolving=null;
            if(info==null)Trace.add(NSD_RESOLVE_FAIL,error);
            else {
                InetAddress ip=info.getHost();
                if(Build.VERSION.SDK_INT>=34)for(InetAddress addr:info.getHostAddresses())
                    if(addr instanceof Inet4Address && addr.isSiteLocalAddress()){ip=addr;break;}
                if(!(ip instanceof Inet4Address)||!ip.isSiteLocalAddress()||info.getPort()<=0) Trace.add(NSD_NO_IPV4);
                else {
                    Trace.add(NSD_RESOLVED,++resolved);
                    Map<String,String> txt=new HashMap<>();
                    info.getAttributes().forEach((k,v)->{
                        if(v!=null)txt.put(k.toLowerCase(Locale.ROOT),new String(v,StandardCharsets.UTF_8).trim());
                    });
                    accept(info.getServiceName(),ip,info.getPort(),txt,false);
                }
            }
            next();
        });
    }
    private static int number(String s){return s!=null&&s.matches("[0-9]{1,4}")?Integer.parseInt(s):-1;}
    private void accept(String name,InetAddress host,int port,Map<String,String> txt,boolean fallback) {
        if(port<1||port>65535)return;
        String mac=Unit.address(txt,name);
        String tag=mac+"@"+host.getHostAddress()+"/"+port+"/"+txt.get("public");
        if(seen.size()>=96||!seen.add((fallback?"raw":"nsd")+tag))return;
        if(fallback)Trace.add(MDNS_SERVICE,++raw);
        if(mac.isEmpty()){Trace.add(NO_MAC);return;}
        for(Channel c:hub.units) if(mac.equals(c.unit.mac)){
            matches++;
            if(Unit.address(txt,"").isEmpty()){
                Trace.add(NAME_FALLBACK,c.index);
                txt.put("macaddr",mac);
            }
            int type=number(txt.get("devtype"));
            Trace.add(MATCH_PROFILE,c.index,type,number(txt.get("protocol")),number(txt.get("curve")),txt.getOrDefault("public","").length());
            if(type!=c.unit.type){Trace.add(WRONG_TYPE,c.index);c.rejected(Ui.t("Найден · другой тип устройства","Found · different device type"));return;}
            if(!"rusclimate".equalsIgnoreCase(txt.getOrDefault("vendor","rusclimate"))){
                Trace.add(WRONG_VENDOR,c.index);c.rejected(Ui.t("Найден · другой производитель","Found · different manufacturer"));return;}
            try {
                byte[] key=c.unit.key(txt);
                if(knownOnly&&!c.knownKey(key)){
                    Trace.add(KEY_CHANGED,c.index);
                    c.rejected(Ui.t("Ключ изменился · повторите поиск дома","Key changed · search again at home"));
                    return;
                }
                c.connect(new InetSocketAddress(host,port),key,route);
            } catch(IllegalArgumentException ex) {Trace.add(UNSUPPORTED_CRYPTO,c.index);c.rejected(Ui.t("Найден · нет защищённого Syncleo","Found · secure Syncleo unavailable"));}
            return;
        }
        Trace.add(MAC_UNMATCHED,number(txt.get("devtype")));
    }
    public void close(){ closed=true;main.removeCallbacksAndMessages(null);stopScan(); }
}
