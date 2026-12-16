package io.airdial.remote;


import org.json.*;

/** Only reported values belong here. Unknown values stay at -1. */
class State {
    private static final String[] MODES_RU={"Выключен","Ручной","Авто","Ночь","Турбо"};
    private static final String[] MODES_EN={"Off","Manual","Auto","Night","Turbo"};
    static String modeName(int mode){return (Ui.english()?MODES_EN:MODES_RU)[mode];}
    int mode=-1, speed=-1, target=-1, heater=-1, uvInstalled=-1, co2=-1, pm=-1;
    int intake=-1000; // tenths of a degree
    int recirc=-1, ion=-1, uv=-1, sound=-1, music=-1, night=-1, auto=-1;
    int filter=-1, prefilter=-1, displayOff=-1;
    byte[] program;

    static int check(int x,int min,int max) { return x>=min && x<=max?x:-1; }
    static int temperature(byte[] b) {
        int fraction=b[2]&127;
        if(fraction>99)return Timeline.EMPTY;
        int tenths=Math.round((Math.abs((int)b[1])*100+fraction)/10f);
        if(b[1]<0 || (b[1]==0 && b[2]<0))tenths=-tenths;
        return tenths>=-600 && tenths<=800?tenths:Timeline.EMPTY;
    }
    void report(byte[] b) {
        if (b.length<2) return;
        int x=b[1]&255, y=b.length>2?b[2]&255:-1;
        switch (b[0]&255) {
            case 1: mode=check(x,0,4); break;
            case 2: target=y==0?check(x,5,25):-1; break;
            case 15: speed=check(x,1,9); break; // 9 is a Turbo report only.
            case 20:
                if(y>=0 && (y&127)<=99)intake=temperature(b);
                break;
            case 22: co2=check(x+256*y,1,65534); break;
            case 32: pm=check(x+256*y,0,65534); break;
            case 34:
                // Type 59 sends two little-endian uint16 percentages.
                filter=b.length==5?check(x+256*y,0,100):-1;
                prefilter=b.length==5?check((b[3]&255)+256*(b[4]&255),0,100):-1;
                break;
            case 38: recirc=check(x,0,1); break;
            case 24: ion=check(x,0,1); break;
            case 28: displayOff=check(x,0,1); break;
            case 33: uv=check(x,0,1); break;
            case 9: sound=check(x,0,1); break;
            case 11: music=check(x+256*y,0,5); break;
            case 66:
                if(x==0 && y>=0) {
                    heater=check(y,0,1);
                    uvInstalled=b.length>3?check(b[3],0,1):-1;
                }
                if(x==1) {
                    program=b.length>=6 && b.length<=66?b.clone():null;
                    night=program==null?-1:check(b[3],1,3);
                    auto=program==null?-1:check(b[5],1,3);
                }
                break;
        }
    }

    // Type 59, program data block 1. This alert is independent of command 38.
    boolean windowAlert(){return program!=null && program[4]==1;}

    int get(String field) {
        switch(field) {
            case "m":return mode;
            case "p":return mode<0?-1:mode==0?0:1;
            case "s":return mode==4?9:speed==9?-1:speed;
            case "t":return heater==0?-1:target;
            case "r":return recirc;
            case "i":return ion;
            case "u":return uvInstalled==1?uv:-1;
            case "b":return sound;
            case "l":return music;
            case "n":return night;
            case "a":return auto;
            case "F":return filter;
            case "P":return prefilter;
            case "d":return displayOff;
            default:return -1;
        }
    }
    byte[] write(String field,int value) {
        if (get(field)<0 || value<0 || mode<0 || (mode==0 && !field.equals("p"))) return null;
        switch(field) {
            case "m": if(value>=1 && value<=4) return new byte[]{1,(byte)value}; break;
            case "s": if(mode==1 && value>=1 && value<=8) return new byte[]{15,(byte)value}; break;
            case "t": if(mode!=4 && value>=5 && value<=25) return new byte[]{2,(byte)value,0}; break;
            case "F": case "P":
                // Reset only the selected counter. Nonzero means leave that counter alone.
                if(value!=100 || filter<0 || prefilter<0 || get(field)==100)return null;
                return "F".equals(field)?new byte[]{34,0,0,100,0}:new byte[]{34,100,0,0,0};
            case "p":
                if(value==0) return new byte[]{1,0};
                if(value==1 && program!=null && mode==0) {
                    byte[] wake=program.clone(); wake[2]=1; return wake;
                }
                break;
            case "r": if(value<2) return new byte[]{38,(byte)value}; break;
            case "i": if(value<2) return new byte[]{24,(byte)value}; break;
            case "d": if(value<2) return new byte[]{28,(byte)value}; break;
            case "u": if(value<2) return new byte[]{33,(byte)value}; break;
            case "b": if(value<2) return new byte[]{9,(byte)value}; break;
            case "l": if(value!=1 && value<=5) return new byte[]{11,(byte)value,0}; break;
            case "n": case "a":
                if(program!=null && value>=1 && value<=3) {
                    byte[] edit=program.clone();
                    edit[2]=0; // the wake flag is a command, never replay a previous pulse
                    edit[field.equals("n")?3:5]=(byte)value;
                    return edit;
                }
        }
        return null;
    }
    JSONArray row(Unit unit,boolean online) {
        return new JSONArray().put(unit.id).put(unit.name).put(online?mode:-1)
            .put(get("s")).put(get("t")).put(co2).put(pm).put(recirc).put(ion).put(get("u"))
            .put(sound).put(music).put(night).put(auto).put(program==null?0:1).put(intake);
    }
}
