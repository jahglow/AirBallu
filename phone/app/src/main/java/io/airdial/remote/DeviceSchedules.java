package io.airdial.remote;

import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

/**
 * Native timers for Syncleo types 59 and 20. Channel owns the lock and the
 * lifetime. Keep one canonical frame per reported slot, never a phone alarm.
 */
final class DeviceSchedules {
    static final int SET=64, REMOVE=65;
    static final String TOPIC="sched/";
    private static final int LIMIT=64;
    private final boolean ac;
    private final Map<Integer,byte[]> rows=new HashMap<>();
    private boolean overflow;

    DeviceSchedules(boolean ac){this.ac=ac;}
    void clear(){rows.clear();overflow=false;}
    private int size(){return ac?75:79;}

    static final class Edit {
        final int id;
        final byte[] before,after;
        Edit(int id,byte[] before,byte[] after){
            this.id=id;this.before=before;this.after=after;
        }
    }
    private static int number(Object value,int min,int max)throws JSONException{
        if(value instanceof Number){
            Number n=(Number)value;
            int x=n.intValue();
            if(x>=min&&x<=max&&x==n.doubleValue())return x;
        }
        throw new JSONException("Invalid timer value");
    }
    private static boolean bit(Object value)throws JSONException{
        if(value instanceof Boolean)return (Boolean)value;
        return number(value,0,1)==1;
    }
    private static byte flag(JSONObject state,String key)throws JSONException{
        return (byte)(bit(state.get(key))?1:0);
    }
    private static int index(byte[] frame){return (frame[1]&255)|((frame[2]&255)<<8);}
    private static byte[] remove(int id){return new byte[]{REMOVE,(byte)id,(byte)(id>>8)};}

    // 16-bit index, 64 UTF-8 bytes, enabled + Mon..Sun mask, local hour
    // and minute, then the model's schedule features in protocol order.
    private byte[] encode(int id,JSONObject item)throws JSONException{
        if(item==null)return remove(id);
        if(item.length()!=6||!(item.get("name") instanceof String))throw new JSONException("Unknown timer fields");
        String label=item.getString("name");
        byte[] name=label.getBytes(StandardCharsets.UTF_8);
        if(name.length>64||!label.equals(new String(name,StandardCharsets.UTF_8))||label.indexOf(0)>=0)
            throw new JSONException("Invalid timer name");
        byte[] f=Arrays.copyOf(remove(id),size());
        f[0]=SET;
        System.arraycopy(name,0,f,3,name.length);
        JSONArray days=item.getJSONArray("repeat");
        if(days.length()!=7)throw new JSONException("Invalid week");
        f[67]=(byte)(bit(item.get("enable"))?128:0);
        for(int i=0;i<7;i++)if(bit(days.get(i)))f[67]|=1<<i;
        f[68]=(byte)number(item.get("hour"),0,23);
        f[69]=(byte)number(item.get("minute"),0,59);
        JSONObject s=item.getJSONObject("state");
        if(s.length()!=(ac?4:7))throw new JSONException("Unknown timer state");
        int mode=number(s.get("mode"),0,ac?5:4);
        int temp=number(s.get("temperature"),0,ac?32:25);
        int speed=number(s.get("speed"),0,ac?3:9);
        if(mode!=0&&(temp<(ac?16:5)||(ac?!AcState.speedAllowed(mode,speed)
                :mode==1?speed<1||speed>8:mode==4?speed!=9:speed!=0)))
            throw new JSONException("Invalid timer mode settings");
        f[70]=(byte)mode;
        f[71]=(byte)temp; // [72] fractional degrees, zero on both profiles
        f[73]=(byte)speed;
        if(ac)f[74]=flag(s,"night");
        else{
            f[74]=flag(s,"ionizer");f[75]=flag(s,"uv");
            f[76]=flag(s,"damper");f[77]=(byte)number(s.get("amount"),0,5);
        }
        return f;
    }
    static JSONObject json(byte[] f)throws JSONException{
        int end=3;
        while(end<67&&f[end]!=0)end++;
        JSONArray days=new JSONArray();
        for(int i=0;i<7;i++)days.put((f[67]&(1<<i))!=0);
        JSONObject state=new JSONObject().put("mode",(int)f[70]).put("temperature",(int)f[71])
            .put("speed",(int)f[73]);
        if(f.length==75)state.put("night",f[74]==1);
        else state.put("ionizer",f[74]==1).put("uv",f[75]==1).put("damper",f[76]==1).put("amount",(int)f[77]);
        return new JSONObject().put("name",new String(f,3,end-3,StandardCharsets.UTF_8))
            .put("enable",f[67]<0).put("repeat",days).put("hour",(int)f[68])
            .put("minute",(int)f[69]).put("state",state);
    }
    static String cloud(byte[] f)throws JSONException{return f[0]==REMOVE?"":json(f).toString();}

    // Unrecognized slots remain occupied and cannot be edited or silently
    // rewritten with defaults. A new session starts with a fresh inventory.
    private byte[] record(int id,byte[] f){
        if(f!=null&&f[0]==REMOVE)rows.remove(id);
        else if(rows.containsKey(id)||rows.size()<LIMIT)rows.put(id,f);
        else overflow=true;
        return f;
    }
    byte[] receive(byte[] f){
        if(f.length<3)return null;
        int id=index(f);
        if(f[0]==REMOVE&&f.length==3)return record(id,f);
        try{
            if(f[0]==SET&&f.length==size()&&Arrays.equals(f,encode(id,json(f))))return record(id,f);
        }catch(JSONException invalid){/* reserve the slot */}
        return record(id,null);
    }
    byte[] receive(String key,String text){
        String tag=key.substring(TOPIC.length());
        if(!tag.matches("[0-9]{1,5}"))return null;
        int id=Integer.parseInt(tag);
        if(id>65535)return null;
        try{
            return record(id,encode(id,text.isEmpty()?null:new JSONObject(text)));
        }catch(JSONException invalid){return record(id,null);}
    }
    JSONObject list()throws JSONException{
        JSONArray items=new JSONArray(),used=new JSONArray();
        for(Map.Entry<Integer,byte[]> e:rows.entrySet()){
            used.put(e.getKey().intValue());
            if(e.getValue()!=null)items.put(json(e.getValue()).put("id",e.getKey().intValue()));
        }
        return new JSONObject().put("items",items).put("used",used).put("full",overflow||rows.size()>=LIMIT);
    }
    Edit edit(JSONObject request)throws JSONException{
        int id=number(request.get("id"),0,65535);
        JSONObject old=request.isNull("before")?null:request.getJSONObject("before");
        JSONObject next=request.isNull("after")?null:request.getJSONObject("after");
        if(!request.has("before")||!request.has("after")||old==null&&(next==null||id>9999))
            throw new JSONException("Invalid timer edit");
        return new Edit(id,old==null?null:encode(id,old),encode(id,next));
    }
    boolean matches(Edit edit){
        return edit.before==null?!overflow&&rows.size()<LIMIT&&!rows.containsKey(edit.id)
            :Arrays.equals(rows.get(edit.id),edit.before);
    }
}
