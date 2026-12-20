package io.airdial.remote;

import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

/** Shared API for the phone UI and the authenticated Wear Engine receiver. */
final class Hub {
    static final int WATCH_VERSION=2;
    volatile List<Channel> units;
    interface History {
        JSONObject read(String id,int index,long tick) throws JSONException;
        default long version(){return 0;}
        default JSONArray acChart(String room,long minute)throws JSONException{return null;}
    }
    History history;
    private volatile boolean enabled;
    // At most one comparison page per hub. Other clients or page changes simply get a full reply.
    private String previousPage;
    private int revision;
    private String cachedRoom;
    private long cachedMinute,cachedVersion;
    private JSONArray cachedCharts,cachedProjection;
    private JSONArray charts(String room) throws JSONException {
        long minute=System.currentTimeMillis()/Timeline.INTERVAL,version=history.version();
        if(room.equals(cachedRoom)&&minute==cachedMinute&&version==cachedVersion)return cachedCharts;
        JSONArray data=new JSONArray();
        int source=0;
        for(int metric:new int[]{0,2,1,3,4}){
            JSONObject row=history.read(room,metric,minute);
            if(metric==3)source=row.optInt("out",0);
            JSONArray bins=row.getJSONArray("h");
            StringBuilder values=new StringBuilder(108);
            // Latest, age in minutes, then 24 integers. An empty field is a gap.
            append(values,row.getInt("now"),metric);
            values.append(',').append(row.getInt("age"));
            for(int j=0;j<24;j++){
                values.append(',');
                append(values,bins.getInt(j),metric);
            }
            data.put(values.toString());
        }
        cachedRoom=room;cachedMinute=minute;cachedVersion=version;
        cachedProjection=null;
        return cachedCharts=data.put(source);
    }
    private static void append(StringBuilder out,int value,int metric){
        if(value!=Timeline.EMPTY)out.append(metric==2?Math.round(value/10f):value);
    }
    private final Map<String,String> seen=new LinkedHashMap<>();
    Hub(List<Unit> config) { this(config,id->2,(id,m)->{}); }
    Hub(List<Unit> config,java.util.function.ToIntFunction<String> load,java.util.function.BiConsumer<String,Integer> save) {
        List<Channel> channels=new ArrayList<>();
        for(Unit u:config)channels.add(new Channel(u,channels.size()+1,u.ac()?load.applyAsInt(u.id):2,m->save.accept(u.id,m)));
        units=Collections.unmodifiableList(channels);
    }
    // Called on the UI thread. Publish one snapshot, keeping open sockets and room IDs.
    void reorder(List<Unit> rooms) {
        List<Channel> ordered=new ArrayList<>();
        for(Unit room:rooms)for(Channel c:units)if(c.unit.id.equals(room.id))ordered.add(c);
        if(ordered.size()!=units.size() || new HashSet<>(ordered).size()!=units.size())
            throw new IllegalArgumentException("Invalid room order");
        for(int i=0;i<ordered.size();i++)ordered.get(i).position(i+1);
        units=Collections.unmodifiableList(ordered);
    }
    void enable(boolean on) { enabled=on; for(Channel c:units) c.enable(on); }
    boolean enabled() { return enabled||viaCloud(); }
    boolean viaCloud(){for(Channel c:units)if(c.route()!=c)return true;return false;}
    volatile String cloudStatus="";
    String link(){
        boolean local=false,cloud=false;
        for(Channel c:units){
            if(c.connected())local=true;
            else if(c.route()!=c)cloud=true;
        }
        if(local)return cloud?Ui.t("Wi-Fi + облако","Wi-Fi + cloud"):"Wi-Fi";
        if(cloud)return Ui.cloud();
        return !cloudStatus.isEmpty()?cloudStatus:enabled?Ui.search():Ui.t("Нет сети","Offline");
    }
    void close() { enabled=false; for(Channel c:units) c.close(); }
    String change(String id,String field,int value,int old) {
        if(!enabled()) return "locked";
        for(Channel c:units) if(c.unit.id.equals(id)){
            Channel target=c.route();
            if(c.inUse())return "busy";
            return target.change(field,value,old);
        }
        return "missing";
    }
    // Synchronous, read-only first frame for a new WebView. No discovery, network,
    // revision changes or access to credentials. Use the same row shape as live data.
    static JSONObject opening(Hub hub,List<Unit> rooms)throws JSONException{
        JSONArray br=new JSONArray(),ac=new JSONArray();
        for(Unit unit:rooms){
            JSONArray value=null;
            if(hub!=null)for(Channel c:hub.units)if(unit.id.equals(c.unit.id)){
                value=hub.snapshot(c.route(),true);break;
            }
            if(value==null)value=unit.ac()?new AcState(2,n->{}).row(unit,false).put(Timeline.EMPTY).put(0)
                :new State().row(unit,false);
            (unit.ac()?ac:br).put(value);
        }
        return new JSONObject().put("v",1).put("w",0).put("r",br).put("o",ac)
            .put("link",hub==null?Ui.search():hub.link());
    }
    private JSONArray snapshot(Channel channel,boolean badges) {
        JSONArray row;
        int features;
        synchronized(channel){
            row=channel.row();
            features=badges?channel.activeFeatures():0;
        }
        if(channel.unit.ac()){
            int intake=Timeline.EMPTY;
            for(Channel c:units)if(!c.unit.ac() && RoomOrder.key(c.unit).equals(RoomOrder.key(channel.unit))){
                intake=c.route().supply(); break;
            }
            row.put(intake);
            if(badges)row.put(features);
        }
        return row;
    }
    // Both clients use a worker thread. Give a re-opened session a single shared
    // window to deliver the initial reports, regardless of the number of rooms.
    private void refresh(boolean ac,String single,boolean manual,boolean both,boolean phone) {
        List<Channel> waiting=new ArrayList<>();
        for(Channel c:units){
            if((!both && c.unit.ac()!=ac) || (!single.isEmpty()&&!single.equals(c.unit.id)))continue;
            if(c.freshRead(manual))waiting.add(c);
        }
        if(phone||waiting.isEmpty())return;
        try{
            for(int i=0;i<20;i++){
                Thread.sleep(50);
                waiting.removeIf(Channel::connected);
                if(waiting.isEmpty()){Thread.sleep(70);return;}
            }
        }catch(InterruptedException stopped){Thread.currentThread().interrupt();}
    }
    // Only the two-page list may approach the Wear Engine limit. Preserve full
    // names in storage and on room requests. Shorten only oversized list labels.
    private static void fitLabels(JSONArray rows)throws JSONException {
        for(int i=0;i<rows.length();i++){
            JSONArray row=rows.getJSONArray(i);
            String name=row.getString(1);
            if(name.getBytes(StandardCharsets.UTF_8).length<=60)continue;
            int end=name.length();
            do { end=name.offsetByCodePoints(end,-1); }
            while(name.substring(0,end).getBytes(StandardCharsets.UTF_8).length>57);
            row.put(1,name.substring(0,end)+"…");
        }
    }
    synchronized String handle(String raw) {return process(raw,false);}
    synchronized String phone(String raw) {return process(raw,true);}
    private String process(String raw,boolean phone) {
        if(raw==null || raw.getBytes(StandardCharsets.UTF_8).length>256) return null;
        try {
            JSONObject q=new JSONObject(raw);
            String id=q.getString("id");
            int version=phone?1:WATCH_VERSION;
            if(!id.matches("[0-9]{1,18}") || !Integer.valueOf(version).equals(q.opt("v"))) return null;
            String error="";
            boolean ac=q.optInt("a",0)==1;
            if(phone&&"history".equals(q.getString("op"))) {
                if(history==null) return null;
                int index=q.getInt("z");
                if(index<0 || index>7) return null;
                for(Channel c:units) if(!ac && !c.unit.ac() && c.unit.id.equals(q.getString("d"))) {
                    // Same hour boundaries for every series. Keep 0..5 for older clients.
                    long tick=System.currentTimeMillis()/Timeline.INTERVAL;
                    String room=c.unit.id;
                    JSONObject data;
                    if(index==7) data=new JSONObject().put("a",history.read(room,1,tick))
                        .put("b",history.read(room,3,tick)).put("c",history.read(room,4,tick));
                    else if(index>=5) data=new JSONObject().put("a",history.read(room,0,tick))
                        .put("b",history.read(room,index==6?2:1,tick));
                    else data=history.read(room,index,tick);
                    String result=data.put("v",1).put("id",id).put("z",index).toString();
                    return result.getBytes(StandardCharsets.UTF_8).length<=1024?result:null;
                }
                return null;
            }
            if("set".equals(q.getString("op"))) {
                for(Channel c:units)if(c.unit.id.equals(q.getString("d")) && c.unit.ac()!=ac)return null;
                if(seen.containsKey(id)) error=seen.get(id);
                else {
                    if(!(q.get("x") instanceof Integer) || !(q.get("old") instanceof Integer)) return null;
                    error=change(q.getString("d"),q.getString("k"),q.getInt("x"),q.getInt("old"));
                    if(seen.size()>=64) seen.remove(seen.keySet().iterator().next());
                    seen.put(id,error);
                }
            } else if(!"get".equals(q.getString("op"))) return null;
            JSONArray rows=new JSONArray();
            JSONObject reply=new JSONObject().put("v",version).put("w",enabled()?1:0).put("e",error);
            String single=q.optString("u","");
            boolean lists=single.isEmpty() && q.optInt("l",0)==1;
            boolean badges=q.optInt("b",0)==1;
            JSONArray conditioners=lists?new JSONArray():null;
            Channel turbo=null;
            if(ac&&!lists)reply.put("a",1);
            int read=q.optInt("j",0);
            if("get".equals(q.getString("op")) && (read==1||read==2))refresh(ac,single,read==2,phone&&lists,phone);
            if(phone)reply.put("link",link());
            for(Channel base:units) {
                Channel c=base.route();
                if(lists){
                    (c.unit.ac()?conditioners:rows).put(snapshot(c,badges));
                    continue;
                }
                if(c.unit.ac()!=ac)continue;
                if(single.isEmpty())rows.put(snapshot(c,badges));
                else if(c.unit.id.equals(single)){
                    rows.put(snapshot(c,badges));reply.put("u",single);
                    if(q.optInt("f",0)==1)reply.put("f",c.settings());
                    if(phone)reply.put("info",c.summary());
                    if(phone&&ac)reply.put("roomTemp",c.measured());
                    if(!ac&&rows.getJSONArray(0).getInt(2)==4)turbo=c;
                }
            }
            reply.put("r",rows);
            if(lists){
                reply.put("o",conditioners);
                // Reserve bytes for the request ID and revision appended below.
                if(!phone&&reply.toString().getBytes(StandardCharsets.UTF_8).length>980){
                    fitLabels(rows);fitLabels(conditioners);
                }
            }
            if("get".equals(q.getString("op"))){
                String page=reply.toString();
                if(turbo!=null)page+=turbo.turboDeadline();
                if(!page.equals(previousPage)){
                    previousPage=page;
                    revision=revision==Integer.MAX_VALUE?1:revision+1;
                } else if(q.optInt("c",0)==revision) {
                    return new JSONObject().put("v",version).put("id",id).put("n",revision).toString();
                }
                reply.put("c",revision);
            }
            reply.put("id",id);
            // Keep the changing countdown outside the revision. The visible phone
            // page ticks locally. No per-second polls or watch traffic.
            if(turbo!=null)reply.put("turbo",turbo.turboSeconds());
            if(phone && history!=null && ac && !single.isEmpty() && rows.length()==1
                    && q.optInt("h",0)==1 && "get".equals(q.optString("op")))
                reply.put("acChart",history.acChart(single,System.currentTimeMillis()/Timeline.INTERVAL));
            if(history!=null && !ac && !single.isEmpty() && rows.length()==1 && (phone||read==1)
                    && q.optInt("h",0)==1 && "get".equals(q.optString("op"))){
                JSONArray historyRows=charts(single);
                if(phone)return reply.put("h",historyRows).toString();
                if(cachedProjection==null)cachedProjection=WatchCharts.project(historyRows);
                String projected=reply.put("g",cachedProjection).toString();
                if(projected.getBytes(StandardCharsets.UTF_8).length<=1024)return projected;
                reply.remove("g");
            }
            String result=reply.toString();
            return phone||result.getBytes(StandardCharsets.UTF_8).length<=1024?result:null;
        } catch(JSONException invalid) { return null; }
    }
}
