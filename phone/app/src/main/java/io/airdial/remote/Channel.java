package io.airdial.remote;

import java.net.*;
import java.util.Arrays;
import java.security.GeneralSecurityException;
import java.util.concurrent.TimeUnit;
import java.util.function.BiConsumer;
import org.json.*;
import static io.airdial.remote.Trace.Event.*;

/** One socket and one independent state machine per physical appliance. */
final class Channel implements AutoCloseable {
    interface Binder { void bind(DatagramSocket socket) throws Exception; }
    // Let Android route local traffic on the default network, including VPN policy.
    // Select a specific Wi-Fi network only when another non-VPN network is primary.
    static void route(DatagramSocket socket, boolean vpn, boolean defaultWifi, Binder wifi) throws Exception {
        if(vpn || defaultWifi) {
            Trace.add(ROUTE_SYSTEM,vpn?1:0);
            return;
        }
        Trace.add(ROUTE_WIFI);
        wifi.bind(socket);
    }
    interface CloudOut { boolean send(String key,String value); }
    private volatile Channel remote;
    private CloudOut sender;
    private BiConsumer<Boolean,int[]> observer;
    private boolean cloudOnline, denied, gotLive;
    private long freshCo2, freshPm, freshTemp, freshAc;
    private String expectedKey;
    // The device counts down in seconds. A retained MQTT value has no reliable age.
    private long turboEnd,timerAt;
    synchronized long turboDeadline(){return turboEnd;}
    synchronized int turboSeconds(){
        if(unit.ac()||!connected()||state.mode!=4||turboEnd==0)return -1;
        return (int)Math.max(0,Math.min(900,(turboEnd-now()+999)/1000));
    }
    private void report(byte[] frame,boolean retained){
        int previous=state.mode;
        state.report(frame);
        if(unit.ac())return;
        if(observer!=null&&!retained&&frame.length>=3&&unit.type==Unit.BREEZER){
            if(frame[0]==22&&state.co2>0)observer.accept(sender!=null,new int[]{state.co2,-1,Timeline.EMPTY});
            if(frame[0]==32&&state.pm>=0)observer.accept(sender!=null,new int[]{-1,state.pm,Timeline.EMPTY});
            if(frame[0]==20&&(frame[2]&127)<=99&&state.intake!=Timeline.EMPTY)
                observer.accept(sender!=null,new int[]{-1,-1,state.intake});
        }
        if(frame[0]==15&&switching)notifyAll();
        if(frame[0]==11)Trace.add(MELODY_REPORT,index,state.music);
        if(frame[0]==3&&!retained&&frame.length==5&&frame[3]==0&&frame[4]==0){
            int seconds=(frame[1]&255)+256*(frame[2]&255);
            if(seconds<=900){
                timerAt=now();
                long end=timerAt+1000L*seconds;
                if(seconds==0||Math.abs(end-turboEnd)>1200L)turboEnd=end;
            }
        }
        if(frame[0]==1&&state.mode!=previous){
            if(state.mode!=4)timerAt=turboEnd=0;
            else if(timerAt==0||now()-timerAt>2000||turboEnd<=now()){
                // Only infer a start from a confirmed request on this connection.
                turboEnd=!retained&&pending!=null&&pending.sent&&"m".equals(pending.field)&&
                    pending.value==4?now()+900000L:0;
            }
        }
    }
    final Unit unit;
    Channel route(){
        Channel other=remote;
        return other!=null&&!connected()&&other.connected()?other:this;
    }
    synchronized void observe(BiConsumer<Boolean,int[]> listener){
        observer=listener;
        if(remote!=null)remote.observe(listener);
    }
    synchronized Channel attach(CloudOut out){
        detach();
        Channel other=new Channel(unit,index,unit.ac()?((AcState)state).last:2,saveMode);
        other.sender=out;
        other.observer=observer;
        other.enable(!closed);
        remote=other;
        return other;
    }
    synchronized void detach(){
        Channel other=remote;remote=null;
        if(other!=null)other.close();
    }
    void position(int value){index=value;Channel other=remote;if(other!=null)other.index=value;}
    synchronized String version(){return firmware;}
    synchronized boolean correcting(){return correction!=null;}
    synchronized boolean busy(){return switching||pending!=null;}
    boolean inUse(){Channel other=remote;return busy()||other!=null&&other.busy();}
    synchronized void receive(String name,String raw,boolean retained){
        if(closed||sender==null)return;
        listSignature=null;
        if(name.startsWith(DeviceSchedules.TOPIC)){
            if(!denied)timerReport(schedules.receive(name,raw),retained);
            return;
        }
        if(name.equals("error/token_inv")||name.equals("error/connection")){
            int bit=CloudWire.flag(raw);
            if(bit<0)return;
            if(name.endsWith("token_inv")){denied=bit==1;if(denied)Trace.add(CLOUD_DENIED,index);}
            else if(!retained||!gotLive)cloudOnline=bit==0;
            if(denied||!cloudOnline){
                if(ready)Trace.add(CLOUD_OFFLINE,index);
                if(!retained||denied){
                    reset();gotLive=false;
                    freshCo2=freshPm=freshTemp=freshAc=0;
                }
            }
        }else if(name.equals("firmware")){
            if(raw.matches("[0-9]{1,3}([.][0-9]{1,3}){1,2}"))firmware=raw;
        }else{
            byte[] frame=CloudWire.read(name,raw);
            if(frame==null||denied)return;
            if((frame[0]==22||frame[0]==32)&&!Character.isDigit(raw.trim().charAt(0)))return;
            if(retained&&(frame[0]==22&&freshCo2!=0||frame[0]==32&&freshPm!=0||frame[0]==20&&freshTemp!=0))return;
            if(!retained){
                gotLive=cloudOnline=true;
                long stamp=now();
                switch(frame[0]){
                    case 22:freshCo2=frame[1]==0&&frame[2]==0?0:stamp;break;
                    case 32:freshPm=stamp;break;
                    case 20:freshTemp=stamp;break;
                    case 1:case 2:case 15:freshAc=stamp;break;
                }
            }
            report(frame,retained);
        }
        boolean was=ready;
        ready=cloudOnline&&!denied&&state.mode>=0;
        if(!was&&ready){helloAt=now();Trace.add(CLOUD_STATE,index);}
        if(ready)lastSeen=now();
        if(!retained&&pending!=null&&pending.edit==null&&pending.sent&&name.equals(expectedKey)&&state.get(pending.field)==pending.value)finish("");
    }
    private void timerReport(byte[] frame,boolean retained){
        if(!retained&&pending!=null&&pending.sent&&pending.edit!=null&&Arrays.equals(frame,pending.edit.after))
            finish("");
    }
    synchronized String timerList()throws JSONException{
        if(!connected())return "offline";
        if(now()-helloAt<1500)return "loading";
        return schedules.list().toString();
    }
    synchronized String editTimer(JSONObject request)throws JSONException{
        if(!writable)return "locked";
        if(!connected())return "offline";
        if(busy()||now()-helloAt<1500)return "busy";
        DeviceSchedules.Edit edit=schedules.edit(request);
        if(!schedules.matches(edit))return "stale";
        if(Arrays.equals(edit.before,edit.after))return "";
        return sendAndWait(new Pending(edit));
    }
    private void publish(){
        if(pending.edit!=null){
            DeviceSchedules.Edit edit=pending.edit;
            try{
                String data=DeviceSchedules.cloud(edit.after);
                pending.sent=true;
                if(!sender.send(DeviceSchedules.TOPIC+edit.id,data))finish("offline");
            }catch(JSONException bad){finish("unsupported");}
            return;
        }
        byte[] frame=state.write(pending.field,pending.value);
        if(frame==null){finish("stale");return;}
        String value=CloudWire.encode(frame);
        if(value==null){finish("unsupported");return;}
        expectedKey="p".equals(pending.field)?"mode":CloudWire.key(frame);
        pending.sent=true;
        if(!sender.send(CloudWire.key(frame),value))finish("offline");
    }
    synchronized void advanceCloud(){
        if(correction==null||sender==null||pending==null)return;
        if(now()>=correction.deadline){finish("unconfirmed");return;}
        if(!pending.sent&&now()>=correction.notBefore){
            if(!stepAllowed()||state.get(pending.field)!=pending.old)finish("stale");
            else publish();
        }
    }
    private boolean recent(long stamp){return stamp!=0 && now()-stamp<300000L;}

    volatile int index;
    private long helloAt;
    private String firmware="";
    private String listSignature;
    private boolean connecting;
    private State state;
    private final java.util.function.IntConsumer saveMode;
    private final DeviceSchedules schedules;
    private volatile boolean closed;
    private boolean ready;
    private boolean writable;
    private volatile DatagramSocket socket;
    private volatile String summary = Ui.searchWifi();
    private InetSocketAddress endpoint;
    private byte[] key,verifiedKey;
    private java.util.function.Consumer<byte[]> verified;
    private long epoch;
    private Binder savedBinder;
    private boolean switching;
    private static long now() { return TimeUnit.NANOSECONDS.toMillis(System.nanoTime()); }
    private long lastSeen;
    private Pending pending;
    private Correction correction;
    // Reuse the socket thread and the one outstanding command slot. No sleeping
    // workers or extra connections, even when all four rooms need correction.
    private static final class Correction {
        final Co2Rule rule;
        final java.util.function.BiConsumer<Co2Rule,Co2Rule.Result> done;
        long notBefore,deadline;
        boolean speedConfirmed;
        Correction(Co2Rule rule,java.util.function.BiConsumer<Co2Rule,Co2Rule.Result> done){
            this.rule=rule;this.done=done;
        }
    }
    private static class Pending {
        final String field;
        final int value, old;
        boolean sent;
        final DeviceSchedules.Edit edit;
        String result;
        Pending(DeviceSchedules.Edit edit){this.edit=edit;field="";value=old=-1;}
        Pending(String field,int value,int old) { this.field=field; this.value=value; this.old=old;edit=null; }
    }

    Channel(Unit unit) { this(unit,1); }
    Channel(Unit unit,int index) { this(unit,index,2,ignored->{}); }
    Channel(Unit unit,int index,int last,java.util.function.IntConsumer save) {
        this.unit=unit; this.index=index; saveMode=save;
        schedules=new DeviceSchedules(unit.ac());
        state=unit.ac()?new AcState(last,save):new State();
    }
    synchronized int measured(){return connected()?state.intake:Timeline.EMPTY;}
    synchronized int supply() {
        return !unit.ac() && connected() && state.mode>0 && state.recirc==0?state.intake:Timeline.EMPTY;
    }
    synchronized void search() { if(!ready&&!connecting)summary=Ui.searchWifi(); }
    synchronized void searchDone() { if(!ready&&!connecting&&summary.equals(Ui.searchWifi()))summary=Ui.t("Не найден в Wi-Fi","Not found on Wi-Fi"); }
    synchronized int age(){ return ready?(int)((now()-lastSeen)/1000):-1; }
    synchronized void enable(boolean on) { writable=on; if (!on) finish("locked"); }
    synchronized JSONArray row() { return state.row(unit,live()); }
    // Hidden rooms contribute only to the overall count. Cache the visible row
    // between device reports, never use it for decisions or command validation.
    synchronized String listState(boolean shown){
        if(!shown)return connected()?"1":"0";
        if(!connected())return summary();
        if(listSignature==null)listSignature=summary()+row()+":"+activeFeatures();
        return listSignature;
    }
    synchronized int activeFeatures(){
        return unit.ac() && live()?((AcState)state).activeFeatures():0;
    }
    synchronized JSONArray settings() {
        if(!connected())return new JSONArray();
        if(unit.ac())return ((AcState)state).settings();
        return new JSONArray().put(state.filter).put(state.prefilter).put(state.displayOff);
    }
    synchronized String summary() {
        if(connected())return (sender==null?"Wi-Fi":Ui.cloud())+(firmware.isEmpty()?"":" · FW "+firmware)+(state.windowAlert()?Ui.t(" · Открытое окно"," · Open window"):"");
        if(ready)return now()-helloAt>7000?Ui.t("Связь есть · нет режима","Connected · waiting for mode"):Ui.t("Доступ получен · ждём данные","Access granted · waiting for data");
        return summary;
    }
    synchronized void rejected(String reason) { if (!ready) summary=reason; }
    private boolean live() { return ready && (sender!=null||now()-lastSeen<16000) && !closed; }

    synchronized void connect(InetSocketAddress dest, byte[] publicKey, Binder binder) {
        if (closed || (dest.equals(endpoint) && Arrays.equals(publicKey,key) && (connecting||live()))) return;
        reset();
        endpoint=dest; key=publicKey; savedBinder=binder;
        long generation=epoch;
        summary=Ui.t("Найден · проверяем доступ","Found · checking access");connecting=true;
        new Thread(() -> run(generation,dest,publicKey,binder),"Syncleo").start();
    }
    synchronized void sleep() { reset(); summary=Ui.t("Ожидание","Waiting"); }
    synchronized void lostWifi() {
        reset();endpoint=null;savedBinder=null;summary=Ui.t("Нет прямой связи","No direct connection");
    }
    synchronized boolean knownKey(byte[] candidate){return verifiedKey!=null && Arrays.equals(verifiedKey,candidate);}
    // A restart may rediscover a known public key, never a socket or write permission.
    synchronized void restoreKey(byte[] previous,java.util.function.Consumer<byte[]> onVerified){
        if(previous!=null&&previous.length==32)verifiedKey=previous.clone();
        verified=onVerified;
    }
    synchronized boolean resume() {
        if(endpoint!=null && !live()) connect(endpoint,key,savedBinder);
        return endpoint!=null;
    }
    // Active sockets already stream reports. Restart only a silent endpoint.
    synchronized boolean freshRead(boolean manual) {
        if(closed || connecting || switching || pending!=null || endpoint==null||live())return false;
        Trace.add(READ_AGAIN,index,manual?1:0);
        return resume();
    }
    synchronized boolean connected() { return live() && state.mode>=0; }
    synchronized boolean hasSample() {
        if(unit.ac())return connected() && (state.mode==0 || (state.target>0 && state.speed>=0));
        return connected() && state.co2>0 && state.pm>=0 && state.intake!=Timeline.EMPTY;
    }

    synchronized int[] sample() {
        if(!connected())return null;
        if(sender!=null){
            // A retained MQTT snapshot has no timestamp. Never backfill history from it.
            if(unit.ac()){
                if(!recent(freshAc)&&!recent(freshTemp))return null;
                return new int[]{state.mode,state.speed,recent(freshTemp)?state.intake:Timeline.EMPTY,state.target};
            }
            if(!recent(freshCo2)&&!recent(freshPm)&&!recent(freshTemp))return null;
            return new int[]{recent(freshCo2)?state.co2:-1,recent(freshPm)?state.pm:-1,recent(freshTemp)?state.intake:Timeline.EMPTY};
        }
        return unit.ac()?new int[]{state.mode,state.speed,state.intake,state.target}
                        :new int[]{state.co2,state.pm,state.intake};
    }

    private void reset() {
        epoch++;
        schedules.clear();
        turboEnd=timerAt=0;
        listSignature=null;
        if(socket!=null) socket.close();
        socket=null;
        ready=false;connecting=false;
        state=unit.ac()?new AcState(((AcState)state).last,saveMode):new State();
        finish("offline");
    }
    public synchronized void close() { closed=true; reset();detach(); }
    synchronized boolean startCorrection(int mask,java.util.function.BiConsumer<Co2Rule,Co2Rule.Result> done){
        if(!writable||!connected()||switching||pending!=null||correction!=null)return false;
        if(sender!=null&&!recent(freshCo2))return false;
        Co2Rule rule=Co2Rule.decide(unit.type,state);
        if((mask&rule.bit)==0)return false;
        correction=new Correction(rule,done);
        queueStep("m",rule==Co2Rule.RESET?1:2);
        return true;
    }
    private void queueStep(String field,int value){
        pending=new Pending(field,value,state.get(field));
        correction.notBefore=now()+(correction.speedConfirmed?Co2Rule.SETTLE_MS:0L);
        correction.deadline=correction.notBefore+1800;
    }
    private boolean stepAllowed(){
        if(!writable||!connected())return false;
        if(correction.rule!=Co2Rule.RESET || pending.field.equals("m")&&pending.value==1)
            return Co2Rule.decide(unit.type,state)==correction.rule;
        if(state.mode!=1)return false;
        if(correction.speedConfirmed && state.speed!=1)return false;
        // Once we entered Manual, returning to Auto remains allowed even if
        // the sensor or damper changed before we could request speed 1.
        return pending.field.equals("m") || (state.recirc==0 && state.co2>0 && state.co2<Co2Rule.AMBER);
    }
    private void advanceCorrection(Pending step,boolean confirmed){
        Correction current=correction;
        Co2Rule.Result outcome=Co2Rule.Result.FAILED;
        if(writable && connected()){
            if(current.rule!=Co2Rule.RESET){
                if(confirmed && state.mode==2)outcome=Co2Rule.Result.AUTO_OK;
            }else if(step.field.equals("m") && step.value==2){
                if(confirmed && state.mode==2)outcome=current.speedConfirmed?
                    Co2Rule.Result.RESET_OK:Co2Rule.Result.AUTO_RESTORED;
            }else if(state.mode==1 && (step.field.equals("s")||confirmed)){
                if(step.field.equals("m") && state.speed>1 && state.recirc==0
                        && state.co2>0 && state.co2<Co2Rule.AMBER){
                    queueStep("s",1);
                    return;
                }
                // Restore Auto even after a rejected or unconfirmed speed write.
                current.speedConfirmed=state.speed==1;
                queueStep("m",2);
                return;
            }
        }
        correction=null;
        current.done.accept(current.rule,outcome);
    }
    private void finish(String result) {
        if(pending!=null) {
            Trace.add(COMMAND_RESULT,index,result.isEmpty()?0:"unconfirmed".equals(result)?1:"rejected".equals(result)?2:3);
            Pending step=pending;
            step.result=result;
            pending=null;
            if(correction!=null)advanceCorrection(step,result.isEmpty());
            notifyAll();
        }
    }

    // Only the most recent phone-confirmed value may be edited. A transport ACK is insufficient.
    synchronized String change(String field,int value,int expected) {
        if(switching) return "busy";
        if(!writable) return "locked";
        if(!live() || state.mode<0) return "offline";
        if(pending!=null) return "busy";
        if(unit.ac()){
            AcState ac=(AcState)state;
            if(field.equals("L")){
                if(ac.mode!=0 || expected!=ac.last)return "stale";
                if(value<1 || value>5)return "unsupported";
                ac.remember(value);
                return "";
            }
            // Debounced selection while off, or explicit ON during that preview.
            if(field.equals("A")){
                if(expected!=0)return "unsupported";
                return startAc(ac,value,ac.target,ac.speed,false);
            }
            // Only a gesture that began while OFF may start the unit. The suffix
            // carries the selected mode, including any still-pending preview.
            if(field.length()==2 && (field.charAt(0)=='s'||field.charAt(0)=='t')){
                boolean fan=field.charAt(0)=='s';
                int mode=field.charAt(1)-'0';
                if(ac.mode!=0 || expected!=(fan?ac.speed:ac.target))return "stale";
                if(expected<0 || (fan ? !AcState.speedAllowed(mode,value) : value<16||value>32))return "unsupported";
                if(value==expected)return "";
                return startAc(ac,mode,fan?ac.target:value,fan?value:ac.speed,fan);
            }
            if(field.equals("O")){
                if((value!=0 && value!=1) || (value==1)!=(expected==0))return "unsupported";
                return writeAndWait("M",value==1?ac.last:0,expected);
            }
            if(field.equals("M") && (expected<=0 || value<=0))return "unsupported";
            return writeAndWait(field,value,expected);
        }
        // A fan drag in Auto or Night carries the direction seen at touch-down. Reject a
        // simultaneous change from another controller before switching the mode.
        boolean leaveTurbo="s".equals(field)&&expected==9;
        boolean autoFan="S0".equals(field)||"S1".equals(field)||"S?".equals(field);
        boolean nightFan="N0".equals(field)||"N1".equals(field)||"N?".equals(field);
        if(leaveTurbo||autoFan||nightFan) {
            int direction=leaveTurbo?-1:field.charAt(1)=='?'?state.recirc:field.charAt(1)-'0';
            int initial=leaveTurbo?4:nightFan?3:2;
            if(state.mode!=initial || (!leaveTurbo&&state.recirc!=direction) || state.get("s")!=expected)return "stale";
            if(value<1 || value>8 || expected<1)return "unsupported";
            if(value==expected)return "";
            switching=true;
            long generation=epoch;
            try {
                String result=writeAndWait("m",1,initial);
                if(!result.isEmpty())return result;
                if(generation!=epoch||!live()||!writable||state.mode!=1)return "stale";
                // Mode and damper reports are independent. Firmware can restore its
                // previous manual damper shortly *after* confirming Manual.
                long until=now()+260,remaining;
                while(generation==epoch&&live()&&writable&&state.mode==1&&(remaining=until-now())>0){
                    try{wait(remaining);}catch(InterruptedException ex){
                        Thread.currentThread().interrupt();return "unconfirmed";
                    }
                }
                if(generation!=epoch||!live()||!writable||state.mode!=1)return "stale";
                if(direction<0){
                    // No direction reported at touch-down. Never invent a damper position.
                    // Wait for a normal speed after mode=1. Never transmit 9 as a speed.
                    until=now()+1300;
                    while(state.get("s")<1&&generation==epoch&&live()&&writable&&state.mode==1&&(remaining=until-now())>0){
                        try{wait(remaining);}catch(InterruptedException ex){
                            Thread.currentThread().interrupt();return "unconfirmed";
                        }
                    }
                    if(generation!=epoch||!live()||!writable||state.mode!=1)return "stale";
                    if(state.get("s")<1)return "unconfirmed";
                    return writeAndWait("s",value,state.get("s"));
                }
                if(state.recirc!=direction) {
                    if(state.recirc<0)return "stale";
                    result=writeAndWait("r",direction,state.recirc);
                    if(!result.isEmpty())return result;
                }
                if(generation!=epoch||!live()||!writable||state.mode!=1||state.recirc!=direction)return "stale";
                result=writeAndWait("s",value,state.speed);
                if(!result.isEmpty())return result;
                if(generation!=epoch||!live()||!writable||state.mode!=1||state.recirc<0)return "stale";
                if(state.recirc!=direction)result=writeAndWait("r",direction,state.recirc);
                if(!result.isEmpty())return result;
                return state.mode==1&&state.recirc==direction&&state.speed==value?"":"unconfirmed";
            } finally { switching=false; }
        }
        if("f".equals(field)) {
            // A debounced selection may skip a step. Keep the existing wire IDs and check the original state.
            int flow=state.mode==2?0:state.mode==1 && state.recirc>=0?2-state.recirc:3;
            if(state.mode<=0 || state.recirc<0 || (expected!=flow)) return "stale";
            if(value<0 || value>2) return "unsupported";
            if(value==flow) return "";
            switching=true;
            long generation=epoch;
            try {
                String result=writeAndWait("m",value==0?2:1,state.mode);
                if(value==0 || !result.isEmpty()) return result;
                if(generation!=epoch || !writable || !live() || state.mode!=1) return "stale";
                return writeAndWait("r",value==1?1:0,state.recirc);
            } finally { switching=false; }
        }
        return writeAndWait(field,value,expected);
    }
    // Called with the channel lock. Only follow a confirmed mode change in the
    // same live session. Firmware may report different defaults on startup.
    private String startAc(AcState ac,int mode,int target,int speed,boolean fanFirst){
        if(mode<1||mode>5)return "unsupported";
        if(ac.mode!=0)return "stale";
        // Fan-only has no automatic speed. Keep the firmware's valid
        // startup value if the previous mode used automatic fan control.
        if(mode==5 && speed==0)speed=-1;
        switching=true;
        try {
            String result=writeAndWait("M",mode,0);
            if(!result.isEmpty())return result;
            // Give the initial burst of reports time to arrive without polling.
            long until=now()+220,remaining;
            while(state==ac && writable && ac.mode==mode && (remaining=until-now())>0){
                try { wait(remaining); }
                catch(InterruptedException ex){Thread.currentThread().interrupt();return "unconfirmed";}
            }
            if(mode==5 && speed<0 && ac.speed==0)speed=1;
            for(int i=0;i<2;i++){
                if(state!=ac||!writable||!live()||ac.mode!=mode)return "stale";
                boolean fan=i==0?fanFirst:!fanFirst;
                int value=fan?speed:target;
                int before=fan?ac.speed:ac.target;
                if(value<0||value==before)continue;
                result=writeAndWait(fan?"s":"t",value,before);
                if(!result.isEmpty())return result;
            }
            if(state!=ac||ac.mode!=mode)return "stale";
            if((speed>=0 && ac.speed!=speed)||(target>=0 && ac.target!=target))return "unconfirmed";
            return "";
        } finally {switching=false;}
    }
    private String writeAndWait(String field,int value,int expected) {
        if(expected!=state.get(field)) return "stale";
        if(state.write(field,value)==null) return "unsupported";
        if(value==expected) return "";
        if("l".equals(field))Trace.add(MELODY_REQUEST,index,value);
        return sendAndWait(new Pending(field,value,expected));
    }
    private String sendAndWait(Pending request){
        pending=request;
        if(sender!=null)publish();
        long deadline=now()+(sender!=null?4800:switching?2500:4200);
        while(request.result==null) {
            long left=deadline-now();
            if(left<=0) { finish("unconfirmed"); break; }
            try { wait(left); } catch(InterruptedException ex) {
                Thread.currentThread().interrupt(); finish("unconfirmed");
            }
        }
        return request.result;
    }

    private static void send(DatagramSocket udp,byte[] bytes) throws Exception {
        udp.send(new DatagramPacket(bytes,bytes.length));
    }
    private void run(long generation,InetSocketAddress dest,byte[] publicKey,Binder binder) {
        Trace.Event stage=SOCKET_OPEN_ERROR;
        String failure=Ui.t("Нет ответа на запрос доступа","No reply to access request");
        try(DatagramSocket udp=new DatagramSocket()) {
            stage=NETWORK_BIND_ERROR;
            binder.bind(udp);
            stage=UDP_CONNECT_ERROR;
            udp.connect(dest);
            stage=TIMEOUT_CONFIG_ERROR;
            udp.setSoTimeout(180);
            stage=CRYPTO_ERROR;
            Codec cipher=new Codec(publicKey);
            synchronized(this) {
                if(generation!=epoch) return;
                socket=udp;
            }
            byte[] handshake=cipher.hello(unit.token);
            byte[] buffer=new byte[4096];
            DatagramPacket packet=new DatagramPacket(buffer,buffer.length);
            int timeoutMs=180;
            stage=UDP_ERROR;
            long next=0,diagAt=0;boolean warned=false;
            int attempts=0, seq=0, ping=-1, writeSeq=-1;
            while(!udp.isClosed()) {
                int wanted;
                synchronized(this) {
                    if(generation!=epoch) return;
                    long time=now();
                    if(!ready && time>=next) {
                        if(++attempts>4) {Trace.add(NO_REPLY,index);break;}
                        Trace.add(ACCESS_TRY,index,attempts);
                        stage=HELLO_SEND_ERROR;
                        send(udp,handshake);
                        stage=UDP_ERROR;
                        if(attempts==1)Trace.add(HELLO_SENT,index);
                        next=time+1450;
                    }
                    if(ready) {
                        if(!live()) {Trace.add(CONNECTION_LOST,index);break;}
                        if(state.mode<0&&!warned&&time-helloAt>7000){Trace.add(STATE_TIMEOUT,index);warned=true;}
                        if(diagAt!=0&&time>=diagAt){
                            diagAt=0;seq=(seq+1)&255;
                            send(udp,cipher.encode(seq,Codec.CMD,(byte)141,(byte)0));
                            Trace.add(DIAG_QUERY,index);
                        }
                        if(correction!=null && time>=correction.deadline)finish("unconfirmed");
                        if(pending!=null && !pending.sent && (correction==null||time>=correction.notBefore)) {
                            DeviceSchedules.Edit timer=pending.edit;
                            byte[] edit=timer==null?state.write(pending.field,pending.value):timer.after;
                            if(timer!=null?!schedules.matches(timer):edit==null||state.get(pending.field)!=pending.old||
                                (correction!=null&&!stepAllowed()))finish("stale");
                            else {
                                writeSeq=seq=(seq+1)&255;
                                send(udp,cipher.encode(seq,Codec.CMD,edit));
                                pending.sent=true;
                            }
                        }
                        if(time>=next) {
                            ping=seq=(seq+1)&255;
                            send(udp,cipher.encode(seq,Codec.CMD,(byte)255));
                            next=time+5000;
                        }
                    }
                    wanted=ready&&!writable&&diagAt==0?1000:180;
                }
                // In read-only idle periods we can block on incoming traffic.
                // A report still wakes receive() immediately.
                if(timeoutMs!=wanted){udp.setSoTimeout(wanted);timeoutMs=wanted;}
                packet.setLength(buffer.length);
                try { udp.receive(packet); } catch(SocketTimeoutException timeout) { continue; }
                byte[] payload;
                try { payload=cipher.decode(buffer,packet.getLength()); }
                catch(GeneralSecurityException invalid) { Trace.add(INVALID_FRAME,index,packet.getLength());failure=Ui.t("Ответ не расшифрован","Could not decrypt response");continue; }
                int remoteSeq=buffer[0]&255, type=buffer[1]&255;
                synchronized(this) {
                    if(generation!=epoch) return;
                    if(type==Codec.ACK) {
                        if(ready && remoteSeq==ping) { lastSeen=now(); ping=-1; }
                        continue;
                    }
                    if(type==Codec.NAK&&!ready){ Trace.add(ACCESS_DENIED,index);failure=Ui.t("Доступ отклонён · проверьте ссылку","Access denied · check link");break; }
                    if(type==Codec.NAK && pending!=null && pending.sent && remoteSeq==writeSeq) finish("rejected");
                    if(type!=Codec.CMD || payload.length==0) continue;
                    if(payload[0]==0 && payload.length>=22) {
                        if(!ready){
                            helloAt=now();connecting=false;
                            firmware=(payload[3]&255)+"."+(payload[4]&255);
                            Trace.add(HELLO_FW,index,payload[3]&255,payload[4]&255,payload[5]&255);
                            if(payload[5]==1)diagAt=now()+700;
                        }
                        ready=true;
                        next=now()+5000;
                    }
                    if(!ready) { Trace.add(BEFORE_HELLO,index,payload[0]&255);continue; }
                    lastSeen=now();
                    send(udp,cipher.encode(remoteSeq,Codec.ACK));
                    if(payload[0]==DeviceSchedules.SET||payload[0]==DeviceSchedules.REMOVE){
                        timerReport(schedules.receive(payload),false);
                        continue;
                    }
                    int prior=state.mode;
                    int oldFilter=state.filter,oldPre=state.prefilter;
                    int oldSound=unit.ac()?state.get("b"):-1;
                    report(payload,false);
                    listSignature=null;
                    if(unit.ac() && oldSound<0 && state.get("b")>=0)Trace.add(AC_VOLUME,index);
                    if(unit.ac() && payload[0]==66 && payload.length>1)
                        Trace.add(AC_BLOCK,index,payload[1]&255,payload.length);
                    if(!unit.ac() && (payload[0]&255)==34 && (oldFilter<0||oldPre<0))
                        Trace.add(FILTER_REPORT,index,payload.length,state.filter>=0?1:0,state.prefilter>=0?1:0);
                    if(prior<0&&state.mode>=0){
                        Trace.add(STATE_RECEIVED,index);
                        if(!knownKey(publicKey)){
                            verifiedKey=publicKey.clone();
                            if(verified!=null)verified.accept(verifiedKey);
                        }
                    }
                    if(pending!=null && pending.sent && pending.edit==null && state.get(pending.field)==pending.value) {
                        boolean otherChanged=("F".equals(pending.field)&&state.prefilter!=oldPre)
                            || ("P".equals(pending.field)&&state.filter!=oldFilter);
                        finish(otherChanged?"unconfirmed":"");
                    }
                }
            }
        } catch(Exception error) {
            synchronized(this) {
                if(generation==epoch)Trace.error(stage,index,error);
            }
            switch(stage) {
                case SOCKET_OPEN_ERROR: failure=Ui.t("Не удалось открыть сокет","Could not open socket");break;
                case NETWORK_BIND_ERROR: failure=Ui.t("Не удалось выбрать сеть Wi-Fi","Could not select Wi-Fi");break;
                case UDP_CONNECT_ERROR: failure=Ui.t("Нет соединения по локальной сети","Local network connection failed");break;
                case TIMEOUT_CONFIG_ERROR: failure=Ui.t("Ошибка настройки сокета","Socket setup failed");break;
                case CRYPTO_ERROR: failure=Ui.t("Ошибка шифрования","Encryption failed");break;
                case HELLO_SEND_ERROR: failure=Ui.t("Не удалось отправить запрос доступа","Could not send access request");break;
                default: failure=Ui.t("Ошибка обмена UDP","UDP communication error");
            }
        } finally {
            synchronized(this) {
                if(generation==epoch) {
                    summary=ready?Ui.t("Связь потеряна","Connection lost"):failure;
                    reset();
                }
            }
        }
    }
}
