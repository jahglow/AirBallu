package io.airdial.remote;

import java.util.*;
import java.util.regex.*;
import java.net.URLDecoder;
import java.io.*;

final class Unit {
    final String id, name, mac,roomKey;
    static final int AC=20, BREEZER=59;
    final int type;
    final byte[] token;
    boolean ac(){return type==AC;}
    static int count(List<Unit> list,int type){
        int n=0;
        for(Unit u:list)if(u.type==type)n++;
        return n;
    }
    boolean conflicts(Unit u){ return type==u.type && roomKey.equals(u.roomKey); }

    // Existing encrypted records use an eight-hex-digit ID. Only AC records add a tag.
    void write(DataOutputStream out) throws IOException {
        out.writeUTF(ac()?"20:"+id:id); out.writeUTF(name); out.writeUTF(mac); out.write(token);
    }
    static Unit read(DataInputStream in) throws IOException {
        String tag=in.readUTF(),name=in.readUTF(),mac=in.readUTF();
        boolean ac=tag.startsWith("20:");
        String id=ac?tag.substring(3):tag;
        if(!id.matches("[0-9a-f]{8}") || !validName(name) || !mac.matches("[0-9a-f]{12}"))throw new IOException();
        byte[] key=new byte[16];in.readFully(key);
        return new Unit(id,name,mac,key,ac?AC:BREEZER);
    }

    Unit(String id, String name, String mac, byte[] token) {
        this(id,name,mac,token,BREEZER);
    }
    Unit(String id,String name,String mac,byte[] token,int type) {
        this.type=type;
        this.id = id;
        this.name = name;
        this.roomKey = RoomOrder.normalize(name);
        this.mac = mac;
        this.token = token;
    }

    static String mac(String value) {
        return value.replace(":", "").replace("-", "").toLowerCase(Locale.ROOT);
    }

    private static final Pattern NAME=Pattern.compile("[\\p{L}\\p{N} ._-]{1,32}");
    private static final Pattern SHARE=Pattern.compile("(?i)rusklimat://device-share/rusclimate/(\\d+)/([0-9a-f:-]+)\\?([^\\s#]+)");
    private static final Pattern ROOM=Pattern.compile("(?i)(?:^|&)deviceRoom=([^&]*)");
    private static final Pattern TOKEN=Pattern.compile("(?:^|&)token=([0-9A-Fa-f]{32})(?:&|$)");
    static boolean validName(String room) { return !room.trim().isEmpty() && NAME.matcher(room).matches(); }

    private static Matcher share(String text) {
        return SHARE.matcher(text.replaceAll("(?i)%3a",":").replace("&amp;","&"));
    }

    private static String roomFromQuery(String query) {
        Matcher param=ROOM.matcher(query);
        if(!param.find()) return "";
        try {
            String room=URLDecoder.decode(param.group(1),"UTF-8").replaceAll("[\\s\\p{Zs}]+"," ").trim();
            return validName(room)?room:"";
        } catch(IllegalArgumentException | UnsupportedEncodingException badEncoding) { return ""; }
    }

    static String roomFromLink(String text) {
        Matcher link=share(text);
        if(!link.find() || !link.group(1).matches("59|20"))return "";
        String query=link.group(3);
        return link.find()?"":roomFromQuery(query);
    }

    private static String checkedName(String room) {
        if(!validName(room))throw new IllegalArgumentException(Ui.t("Укажите комнату до 32 знаков. Подойдут буквы, цифры, пробел, точка, дефис и подчёркивание.","Enter a room name of up to 32 characters. Use letters, numbers, spaces, periods, hyphens and underscores."));
        return room;
    }

    static Unit edit(Unit original,String name,String text) {
        if(original==null)return parse(name,text);
        if(text.trim().isEmpty())return new Unit(original.id,checkedName(name.trim()),original.mac,original.token,original.type);
        Unit updated=parse(name,text);
        if(original.type!=updated.type||!original.mac.equals(updated.mac))throw new IllegalArgumentException(Ui.t("Это ссылка другого устройства","This link belongs to another device"));
        return new Unit(original.id,updated.name,updated.mac,updated.token,updated.type);
    }

    static String address(Map<String,String> txt,String service) {
        String claimed=txt.getOrDefault("macaddr","").trim();
        if(claimed.isEmpty()) claimed=txt.getOrDefault("mac","").trim();
        if(claimed.isEmpty() && service!=null) claimed=service.split("[.]",2)[0].trim();
        String normalized=mac(claimed);
        return normalized.matches("[0-9a-f]{12}") ? normalized : "";
    }

    static Unit parse(String name, String text) {
        String room = name.trim();
        Matcher link = share(text);
        if (!link.find() || !mac(link.group(2)).matches("[0-9a-f]{12}"))
            throw new IllegalArgumentException(Ui.t("Нужна ссылка Hommyn вида rusklimat://device-share/…","Use a Hommyn link beginning with rusklimat://device-share/…"));
        if (!link.group(1).matches("59|20"))
            throw new IllegalArgumentException(Ui.t("Поддерживаются ASP-200S (59) и Olympio Legend (20)","Supported devices are ASP-200S (59) and Olympio Legend (20)"));
        String address=mac(link.group(2)), query=link.group(3);
        int type=Integer.parseInt(link.group(1));
        if(type==AC)for(String param:query.split("&"))
            if(param.startsWith("attributes_model=") && !param.equalsIgnoreCase("attributes_model=ballu_olympio_legend"))
                throw new IllegalArgumentException(Ui.t("Для типа 20 поддерживается Ballu Olympio Legend","Type 20 supports Ballu Olympio Legend"));
        if(link.find())throw new IllegalArgumentException(Ui.t("Вставьте одну ссылку Hommyn","Paste one Hommyn link"));
        Matcher key = TOKEN.matcher(query);
        if (!key.find()) throw new IllegalArgumentException(Ui.t("Проверьте ссылку и токен","Check the link and token"));
        if(room.isEmpty())room=roomFromQuery(query);
        return new Unit(UUID.randomUUID().toString().substring(0,8),checkedName(room),address,hex(key.group(1)),type);
    }

    static byte[] hex(String s) {
        if (s.length()%2!=0 || !s.matches("[0-9A-Fa-f]+")) throw new IllegalArgumentException();
        byte[] v = new byte[s.length()/2];
        for (int i=0; i<v.length; i++) v[i]=(byte)Integer.parseInt(s.substring(i*2,i*2+2),16);
        return v;
    }

    byte[] key(Map<String,String> txt) {
        String address = address(txt,"");
        if (!mac.equals(mac(address)) || !String.valueOf(type).equals(txt.get("devtype"))
            || !"rusclimate".equalsIgnoreCase(txt.getOrDefault("vendor","rusclimate")))
            throw new IllegalArgumentException(Ui.t("Тип устройства не совпадает","Device type mismatch"));
        String pub = txt.getOrDefault("public","");
        if (!txt.getOrDefault("protocol","").matches("[23]") || !"29".equals(txt.get("curve"))
            || !pub.matches("[0-9a-fA-F]{64}"))
            throw new IllegalArgumentException(Ui.t("Нет защищённого Syncleo v2","Secure Syncleo v2 unavailable"));
        return hex(pub);
    }
}
