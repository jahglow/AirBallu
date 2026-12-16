package io.airdial.remote;

import java.io.*;
import java.net.*;
import java.util.*;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLException;
import java.nio.charset.StandardCharsets;
import org.json.*;

/** User-initiated access only. No LAN credentials in requests, no server bodies in diagnostics. */
final class HommynClient {
    enum Step {
        START("https://auth-iot.api.rusklimat.ru/auth"),
        VERIFY("https://auth-iot.api.rusklimat.ru/auth/response"),
        LIST("https://user-iot.api.rusklimat.ru/devices"),
        RENAME(LIST.url+"/"),
        PROFILE("https://auth-iot.api.rusklimat.ru/profile"),
        LINK("https://auth-iot.api.rusklimat.ru/link"),
        LINK_CONFIRM("https://auth-iot.api.rusklimat.ru/link/response");
        final String url;
        Step(String url){this.url=url;}
    }
    static final class Problem extends Exception {
        final Step step;
        final int status;
        final String kind;
        Problem(Step step,int status,String kind){this.step=step;this.status=status;this.kind=kind;}
        String report(){return "AirBallu cloud v1 / "+BuildConfig.VERSION_NAME+" / "+step+" / HTTP "+status+" / "+kind;}
        boolean expired(){return step!=Step.START&&step!=Step.VERIFY&&status==401;}
        String explain(){
            if("CONTACT".equals(kind))return Ui.t("Введите почту или номер телефона с кодом страны.","Enter your email or phone number with country code.");
            if("LIMIT".equals(kind))return Ui.t("Слишком много попыток. Подождите и попробуйте позже.","Too many attempts. Try again later.");
            if("CHALLENGE".equals(kind))return Ui.t("Этот способ подтверждения пока не поддерживается.","This verification method is currently unavailable.");
            if("TLS".equals(kind))return Ui.t("Не удалось проверить защищённое соединение с Hommyn.","Could not verify the secure connection to Hommyn.");
            if(status==0)return Ui.t("Нет ответа от Hommyn. Проверьте подключение к интернету.","No response from Hommyn. Check your internet connection.");
            if(expired())return Ui.t("Срок входа истёк. Войдите снова.","Your session expired. Sign in again.");
            if(step==Step.LINK_CONFIRM)return Ui.t("Код не принят. Проверьте способы входа перед новой попыткой.","Code rejected. Check your sign-in methods before trying again.");
            if(step==Step.LINK)return Ui.t("Hommyn не подтвердил привязку. Проверьте контакт и его связь с другим аккаунтом.","Hommyn did not confirm the link. Check if another account uses this contact.");
            if(step==Step.PROFILE)return Ui.t("Не удалось получить способы входа из профиля Hommyn.","Could not load sign-in methods from your Hommyn profile.");
            if(status==403)return Ui.t("Hommyn отклонил запрос. Проверьте доступ к аккаунту.","Hommyn rejected the request. Check account access.");
            if(status>=500)return Ui.t("Сервис Hommyn временно недоступен.","Hommyn is temporarily unavailable.");
            if(status==400||status==401||status==422)
                return step==Step.VERIFY?Ui.t("Hommyn не принял пароль или код. Начните вход заново.","Hommyn rejected the password or code. Start again."):Ui.t("Hommyn отклонил запрос. Проверьте данные для входа.","Hommyn rejected the request. Check your sign-in details.");
            return Ui.t("Не удалось ","Could not ")+(step==Step.LIST?Ui.t("прочитать список устройств.","load your devices."):Ui.t("завершить вход.","sign in."))+Ui.t(" Сохраните диагностику."," Save a diagnostic report.");
        }
    }
    static final class Reply {
        final int status;
        final String body;
        Reply(int status,String body){this.status=status;this.body=body;}
    }
    interface Transport {
        Reply send(Step step,JSONObject body,String bearer) throws IOException;
        default Reply rename(String mac,JSONObject body,String bearer)throws IOException{throw new IOException();}
    }
    static final class Https implements Transport {
        public Reply send(Step step,JSONObject body,String bearer) throws IOException {
            if(step==Step.RENAME)throw new IOException();
            return send(step,body,bearer,step.url);
        }
        public Reply rename(String mac,JSONObject body,String bearer)throws IOException{
            if(!mac.matches("[0-9a-f]{12}"))throw new IOException();
            return send(Step.RENAME,body,bearer,Step.RENAME.url+mac);
        }
        private Reply send(Step step,JSONObject body,String bearer,String url)throws IOException{
            HttpsURLConnection c=(HttpsURLConnection)new URL(url).openConnection();
            try {
                c.setConnectTimeout(10000);c.setReadTimeout(15000);
                c.setInstanceFollowRedirects(false);c.setUseCaches(false);
                c.setRequestProperty("Accept","application/json");
                c.setRequestProperty("Content-Type","application/json");
                c.setRequestProperty("Cache-Control","no-store");
                if(bearer!=null)c.setRequestProperty("Authorization","Bearer "+bearer);
                if(step==Step.LIST||step==Step.PROFILE){
                    c.setRequestMethod("GET");
                    if(step==Step.LIST)c.setRequestProperty("If-Modified-Since","Thu, 01 Jan 1970 00:00:00 GMT");
                }else{
                    c.setRequestMethod(step==Step.RENAME?"PUT":"POST");c.setDoOutput(true);
                    byte[] data=body.toString().getBytes(StandardCharsets.UTF_8);
                    c.setFixedLengthStreamingMode(data.length);
                    try(OutputStream out=c.getOutputStream()){out.write(data);}
                    finally{Arrays.fill(data,(byte)0);}
                }
                int status=c.getResponseCode();
                if(status<200||status>=300)return new Reply(status,"");
                if(status==204)return new Reply(status,"");
                int limit=step==Step.LIST?2097152:65536;
                try(InputStream in=c.getInputStream();ByteArrayOutputStream buf=new ByteArrayOutputStream()){
                    byte[] part=new byte[4096];int n;
                    while((n=in.read(part))!=-1){
                        if(Thread.currentThread().isInterrupted()||buf.size()+n>limit)throw new IOException();
                        buf.write(part,0,n);
                    }
                    return new Reply(status,buf.toString("UTF-8"));
                }
            }finally{c.disconnect();}
        }
    }
    static final class Auth {
        final String challenge,session,token;
        Auth(String kind,String session,String token){challenge=kind;this.session=session;this.token=token;}
    }
    static final class Device {
        final String name,location,room,localId,target;
        final int type;
        final boolean matched;
        Device(String name,String location,String room,int type,boolean matched){
            this(name,location,room,type,matched,null);
        }
        Device(String name,String location,String room,int type,boolean matched,Unit unit){
            this.name=name;this.location=location;this.room=room;this.type=type;this.matched=matched;
            localId=unit==null?"":unit.id;target=unit==null?"":unit.name;
        }
        boolean change(boolean rooms,boolean names){
            return !target.isEmpty()&&((rooms&&!target.equals(room))||(names&&!target.equals(name)));
        }
    }
    final Transport transport;
    private final JSONObject metadata;
    HommynClient(Transport transport,JSONObject metadata){this.transport=transport;this.metadata=metadata;}
    static JSONObject client(String version,String vendor,String model,List<String> locales){
        try{
            JSONObject device=new JSONObject().put("vendor",vendor).put("model",model).put("name","AirBallu");
            return new JSONObject().put("platform","android").put("osVersion",version)
                .put("deviceInfo",device).put("locales",new JSONArray(locales))
                .put("bundle",BuildConfig.APPLICATION_ID).put("version",BuildConfig.VERSION_NAME);
        }catch(JSONException impossible){throw new IllegalStateException();}
    }
    private JSONObject request(Step step,JSONObject body,String token)throws Problem{
        return request(step,body,token,null);
    }
    private JSONObject request(Step step,JSONObject body,String token,String mac)throws Problem{
        if(step!=Step.START&&step!=Step.VERIFY&&(token==null||!token.matches("[!-~]{1,16384}")))
            throw new Problem(step,401,"TOKEN");
        Reply reply;
        try{reply=step==Step.RENAME?transport.rename(mac,body,token):transport.send(step,body,token);}
        catch(SSLException failed){throw new Problem(step,0,"TLS");}
        catch(IOException failed){throw new Problem(step,0,"NETWORK");}
        int status=reply.status;
        if(status<200||status>=300)throw new Problem(step,status,status==429?"LIMIT":"HTTP");
        if(step==Step.RENAME||(step==Step.LINK_CONFIRM&&reply.body.trim().isEmpty()))return new JSONObject();
        try{
            JSONObject json=new JSONObject(reply.body);
            if(!json.isNull("error")&&!json.optString("error").isEmpty())
                throw new Problem(step,status,"TOO_MANY_REQUESTS".equals(json.optString("error"))?"LIMIT":"REJECTED");
            return json;
        }catch(JSONException invalid){throw new Problem(step,status,"JSON");}
    }
    Auth start(String input)throws Problem{return start(Step.START,input,null);}
    Auth link(String input,String token)throws Problem{return start(Step.LINK,input,token);}
    static String contact(String input){
        String login=input.trim();
        boolean email=login.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+");
        if(!email){
            login=login.replaceAll("[ ()-]","");
            if(login.matches("9[0-9]{9}"))login="7"+login;
            if(login.matches("8[0-9]{10}"))login="7"+login.substring(1);
            if(login.matches("[0-9]{7,15}"))login="+"+login;
        }
        if(login.length()>254||(!email&&!login.matches("\\+[0-9]{7,15}")))return "";
        return login;
    }
    private Auth start(Step step,String input,String token)throws Problem{
        String login=contact(input);
        if(login.isEmpty())throw new Problem(step,0,"CONTACT");
        try{
            JSONObject init=new JSONObject().put(login.contains("@")?"email":"phone",login).put("client",metadata);
            Auth result=auth(step,request(step,init,token));
            if(step==Step.LINK&&!result.challenge.equals(login.contains("@")?"EMAIL_CODE":"SMS_CODE"))
                throw new Problem(step,200,"CHALLENGE");
            return result;
        }catch(JSONException invalid){throw new Problem(step,0,"CONTACT");}
    }
    Auth confirm(Auth init,String answer)throws Problem{
        return auth(Step.VERIFY,response(Step.VERIFY,init,answer,null));
    }
    void confirmLink(Auth init,String code,String token)throws Problem{
        if(init==null||!("SMS_CODE".equals(init.challenge)||"EMAIL_CODE".equals(init.challenge)))
            throw new Problem(Step.LINK_CONFIRM,0,"CHALLENGE");
        response(Step.LINK_CONFIRM,init,code,token);
    }
    private JSONObject response(Step step,Auth init,String answer,String token)throws Problem{
        if(init==null||init.challenge.isEmpty()||answer.isEmpty())throw new Problem(step,0,"MISSING");
        try{
            JSONObject body=new JSONObject().put("session",init.session).put("challenge",init.challenge).put("response",answer);
            return request(step,body,token);
        }catch(JSONException invalid){throw new Problem(step,0,"MISSING");}
    }
    static final class Profile {
        final String email,phone;
        final boolean google;
        Profile(JSONObject json){
            JSONObject identities=json.optJSONObject("identities");
            google=!value(identities,"accounts.google.com").isEmpty();
            String mail=label(json,"email"),number=label(json,"phone");
            int at=mail.indexOf('@');
            email=mail.isEmpty()?"":at>0?mail.substring(0,1)+"•••"+mail.substring(at):Ui.t("Подключена","Linked");
            phone=number.isEmpty()?"":number.length()>4?"••• "+number.substring(number.length()-4):Ui.linked();
        }
    }
    Profile profile(String token)throws Problem{
        JSONObject json=request(Step.PROFILE,null,token);
        if(!json.has("identities")&&!json.has("phone")&&!json.has("email")&&!json.has("first_name")&&!json.has("places"))
            throw new Problem(Step.PROFILE,200,"PROFILE");
        return new Profile(json);
    }
    private static String value(JSONObject obj,String key){
        return obj!=null&&obj.opt(key) instanceof String?obj.optString(key):"";
    }
    private static Auth auth(Step step,JSONObject json)throws Problem{
        String token=value(json,"access_token");
        if(step==Step.VERIFY&&!token.isEmpty()){
            if(!token.matches("[!-~]{1,16384}"))throw new Problem(step,200,"TOKEN");
            return new Auth("","",token);
        }
        String id=value(json,"session"),kind=value(json,"challenge");
        if(id.isEmpty()||id.length()>16384)throw new Problem(step,200,"SESSION");
        if(!Arrays.asList("PASSWORD_VERIFIER","EMAIL_CODE","SMS_CODE").contains(kind))
            throw new Problem(step,200,"CHALLENGE");
        return new Auth(kind,id,"");
    }
    private static String label(JSONObject o,String key){
        String s=value(o,key).replaceAll("[\\p{Cc}\\p{Cf}]"," ").trim();
        return s.substring(0,Math.min(96,s.length()));
    }
    List<Device> list(String token,List<Unit> local)throws Problem{
        return list(token,local,null);
    }
    static Unit candidate(JSONObject row,int type,String mac,String room){
        String grant=value(row,"token");
        if(type!=Unit.BREEZER&&type!=Unit.AC||!Unit.validName(room)||!mac.matches("[0-9a-f]{12}")||
                !grant.matches("[0-9A-Fa-f]{32}"))return null;
        String vendor=value(row,"vendor"),level=value(row,"level");
        if(!vendor.isEmpty()&&!"rusclimate".equalsIgnoreCase(vendor))return null;
        if(!level.isEmpty()&&!Arrays.asList("admin","owner","control","user","full").contains(level.toLowerCase(Locale.ROOT)))return null;
        if(row.optBoolean("read_only")||row.optBoolean("readonly"))return null;
        if(type==Unit.AC){
            String model=value(row.optJSONObject("attributes"),"model");
            if(model.isEmpty())model=value(row.optJSONObject("device_attributes"),"model");
            JSONObject fields=row.optJSONObject("custom_fields");
            if(model.isEmpty()&&fields!=null)model=value(fields.optJSONObject("device_attributes"),"model");
            if(!model.equalsIgnoreCase("ballu_olympio_legend")&&
                    !(model.isEmpty()&&value(row,"name").toLowerCase(Locale.ROOT).contains("olympio legend")))return null;
        }
        return new Unit(UUID.randomUUID().toString().substring(0,8),room,mac,Unit.hex(grant),type);
    }
    List<Device> list(String token,List<Unit> local,List<Unit> grants)throws Problem{
        return devices(request(Step.LIST,null,token),local,grants);
    }
    private static boolean editable(JSONObject row){
        String level=value(row,"level").toLowerCase(Locale.ROOT);
        return (level.isEmpty()||"admin".equals(level)||"owner".equals(level))&&
            !row.optBoolean("read_only")&&!row.optBoolean("readonly")&&
            "rusclimate".equalsIgnoreCase(value(row,"vendor"))&&value(row,"token").matches("[a-fA-F0-9]{32}")&&
            row.optJSONObject("place")!=null&&row.optJSONObject("custom_fields")!=null;
    }
    private List<Device> devices(JSONObject data,List<Unit> local,List<Unit> grants)throws Problem{
        List<Device> out=new ArrayList<>();
        Map<String,Unit> remaining=new HashMap<>();
        Set<String> ambiguous=new HashSet<>(),seen=new HashSet<>();
        for(Unit u:local)if(remaining.put(u.type+"/"+u.mac,u)!=null)ambiguous.add(u.mac);
        for(Iterator<String> it=data.keys();it.hasNext();){
            String key=it.next(),mac=Unit.mac(key.substring(key.lastIndexOf('/')+1));
            if(!seen.add(mac))ambiguous.add(mac);
        }
        // Full sync is a map keyed by device address. 'synced' belongs to each record.
        for(Iterator<String> it=data.keys();it.hasNext();){
            String key=it.next();
            JSONObject row=data.optJSONObject(key);
            if(row==null)throw new Problem(Step.LIST,200,"SHAPE");
            if(row.optBoolean("deleted")||row.optInt("deleted")==1)continue;
            int type=row.optInt("type",-1);
            if(type<0)throw new Problem(Step.LIST,200,"TYPE");
            JSONObject place=row.optJSONObject("place");
            String mac=Unit.mac(key.substring(key.lastIndexOf('/')+1));
            if(!mac.matches("[0-9a-f]{12}"))mac=Unit.mac(value(row,"mac"));
            Unit match=mac.matches("[0-9a-f]{12}")?remaining.remove(type+"/"+mac):null;
            boolean canEdit=match!=null&&!ambiguous.contains(mac)&&mac.equals(Unit.mac(key))&&editable(row)
                &&(!row.has("mac")||mac.equals(Unit.mac(value(row,"mac"))));
            if(grants!=null){
                Unit incoming=candidate(row,type,mac,label(place,"room"));
                if(incoming!=null)grants.add(incoming);
            }
            out.add(new Device(label(row,"name"),label(place,"location"),label(place,"room"),type,match!=null,canEdit?match:null));
        }
        out.sort(Comparator.comparing((Device d)->d.location).thenComparing(d->d.room).thenComparingInt(d->d.type));
        return Collections.unmodifiableList(out);
    }
    static final class Result {
        int wanted,confirmed;
        List<Device> devices;
        Problem failure;
        String summary(){
            return Ui.t("Hommyn подтвердил названия для ","Hommyn confirmed names for ")+confirmed+Ui.of()+wanted+Ui.t(" приборов."," devices.")+
                (wanted==confirmed?"":Ui.t(" Проверьте права и обновите список перед повтором."," Check permissions and refresh before retrying."));
        }
    }
    private static Device find(List<Device> list,Device expected){
        for(Device d:list)if(!d.localId.isEmpty()&&d.localId.equals(expected.localId)&&d.type==expected.type&&
                d.target.equals(expected.target)&&d.location.equals(expected.location))return d;
        return null;
    }
    // Fresh read, compare against the user's preview, write only existing records, then read back.
    // Keep service credentials and vendor-specific settings from this account, never the LAN grant.
    Result rename(String token,List<Unit> local,List<Device> preview,boolean rooms,boolean names)throws Problem{
        Result result=new Result();
        JSONObject data=request(Step.LIST,null,token);
        List<Device> fresh=result.devices=devices(data,local,null);
        Map<String,String> keys=new HashMap<>();
        for(Iterator<String> it=data.keys();it.hasNext();){
            String key=it.next();keys.put(Unit.mac(key),key);
        }
        List<Device> sent=new ArrayList<>();
        for(Device old:preview){
            if(!old.change(rooms,names))continue;
            result.wanted++;
            Device d=find(fresh,old);
            if(d==null||!d.name.equals(old.name)||!d.room.equals(old.room)||result.failure!=null||
                    Thread.currentThread().isInterrupted())continue;
            Unit u=null;
            for(Unit item:local)if(item.id.equals(old.localId)&&item.type==d.type)u=item;
            if(u==null)continue;
            try{
                JSONObject row=data.getJSONObject(keys.get(u.mac));
                if(!value(row,"name").equals(d.name)||!value(row.getJSONObject("place"),"room").equals(d.room))continue;
                JSONObject payload=new JSONObject(row,new String[]{"vendor","type","token","name","place","custom_fields"});
                if(names)payload.put("name",d.target);
                if(rooms)payload.getJSONObject("place").put("room",d.target);
                request(Step.RENAME,payload,token,u.mac);
                sent.add(d);
            }catch(JSONException bad){throw new Problem(Step.RENAME,200,"SHAPE");}
            catch(Problem p){
                if(p.expired())throw p;
                if(p.status!=403&&p.status!=404&&p.status!=422)result.failure=p;
            }
        }
        if(!sent.isEmpty()&&!Thread.currentThread().isInterrupted()){
            List<Device> check=result.devices=list(token,local);
            for(Device old:sent){
                Device d=find(check,old);
                if(d!=null&&d.room.equals(rooms?old.target:old.room)&&d.name.equals(names?old.target:old.name))
                    result.confirmed++;
            }
        }
        return result;
    }
}
