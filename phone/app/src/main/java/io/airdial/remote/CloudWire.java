package io.airdial.remote;

import java.util.Arrays;
import org.json.JSONArray;

/** Convert the authenticated MQTT channel to the same typed reports used by LAN. */
final class CloudWire {
    private static final String[] names=new String[67];
    static {
        names[1]="mode";names[2]="temperature";names[3]="time";names[7]="error/code";names[9]="volume";
        names[11]="amount";names[15]="speed";names[20]="sensor/temperature";names[22]="sensor/co2";
        names[24]="ioniser";names[28]="backlight";names[32]="sensor/pm2";names[33]="ultraviolet";
        names[34]="expendables";names[38]="damper";names[49]="turbo";names[50]="night";
    }
    static String hex(byte[] data,int from){
        StringBuilder text=new StringBuilder(data.length*2);
        for(int i=from;i<data.length;i++)text.append(Character.forDigit((data[i]&255)>>4,16))
            .append(Character.forDigit(data[i]&15,16));
        return text.toString();
    }
    static String prefix(Unit room){return "rusclimate/"+room.type+"/"+hex(room.token,0);}
    static String key(byte[] frame){
        int cmd=frame[0]&255;
        return cmd==66?"program_data/"+(frame[1]&255):cmd<names.length?names[cmd]:null;
    }
    // Only the parameters with known non-destructive cloud encodings.
    static String encode(byte[] frame){
        switch(frame[0]&255){
            case 66:return hex(frame,2);
            case 1:case 2:case 9:case 11:case 15:case 24:case 28:case 33:case 38:case 49:case 50:
                return Integer.toString(frame[1]&255);
            default:return null;
        }
    }
    static int flag(String raw){
        if("1".equals(raw)||"true".equalsIgnoreCase(raw)||"on".equalsIgnoreCase(raw))return 1;
        if("0".equals(raw)||"false".equalsIgnoreCase(raw)||"off".equalsIgnoreCase(raw))return 0;
        return -1;
    }
    static byte[] read(String key,String text){
        if(text==null||text.length()>256||text.isEmpty())return null;
        try{
            String raw=text.trim();
            if("program_data/1".equals(key)||"program_data/0".equals(key)){
                if(raw.length()>128)return null;
                byte[] data=Unit.hex(raw),out=new byte[2+data.length];
                out[0]=66;out[1]=(byte)(key.endsWith("1")?1:0);
                System.arraycopy(data,0,out,2,data.length);return out;
            }
            int cmd=Arrays.asList(names).indexOf(key);
            if(cmd<1)return null;
            if(cmd==34){
                JSONArray a=new JSONArray(raw);
                if(a.length()!=2)return null;
                int f=a.getInt(0),p=a.getInt(1);
                return f>=0&&p>=0&&f<=100&&p<=100?new byte[]{34,(byte)f,0,(byte)p,0}:null;
            }
            if(cmd==20){
                double t=Double.parseDouble(raw);
                if(!Double.isFinite(t)||t< -60||t>80)return null;
                int n=(int)Math.round(t*100);
                return new byte[]{20,(byte)(n/100),(byte)(Math.abs(n%100)|(n<0?128:0))};
            }
            if(cmd==7)return raw.matches("[\\da-fA-F]{1,2}")?new byte[]{7,(byte)Integer.parseInt(raw,16)}:null;
            int x=flag(raw);
            if(x<0){
                if(!raw.matches("\\d{1,5}(\\.0+)?"))return null;
                x=(int)Double.parseDouble(raw);
            }
            if(cmd==3)return x<=900?new byte[]{3,(byte)x,(byte)(x>>8),0,0}:null;
            if(cmd==22||cmd==32||cmd==11)return x<65535?new byte[]{(byte)cmd,(byte)x,(byte)(x>>8)}:null;
            if(x>255)return null;
            return cmd==2?new byte[]{2,(byte)x,0}:new byte[]{(byte)cmd,(byte)x};
        }catch(Exception malformed){return null;}
    }
    private CloudWire(){}
}
