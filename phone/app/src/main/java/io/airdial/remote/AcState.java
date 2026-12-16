package io.airdial.remote;

import org.json.JSONArray;
import java.util.function.IntConsumer;

/** Syncleo type 20. Mode zero is off. Positive modes also select the next startup mode. */
final class AcState extends State {
    private static final String[] MODES_RU={"Выключен","Авто","Холод","Осушение","Тепло","Вентиляция"};
    private static final String[] MODES_EN={"Off","Auto","Cool","Dry","Heat","Fan"};
    static String modeName(int mode){return (Ui.english()?MODES_EN:MODES_RU)[mode];}
    static final String FLAGS="hvegcqiundb";
    // Bits for the running split overview, in order. Settings retain tri-state values.
    private static final String OVERVIEW="hvegqiun";
    private static final int[] DIRECT={24,49,50,28,9};
    private final int[] flags={-1,-1,-1,-1,-1};
    private int error=-1;
    private final byte[][] blocks=new byte[2][];
    private final IntConsumer save;
    int last;

    AcState(int last,IntConsumer save) {
        this.last=last>=1 && last<=5?last:2;
        this.save=save;
    }
    void remember(int next) {
        if(next>=1 && next<=5 && next!=last){last=next;save.accept(next);}
    }
    @Override void report(byte[] b) {
        if(b.length<2)return;
        int cmd=b[0]&255,x=b[1]&255;
        switch(cmd){
            case 1:mode=check(x,0,5); remember(mode);break;
            case 2:target=b.length==3 && b[2]==0?check(x,16,32):-1;break;
            case 7:error=b.length==2?x:-1;break;
            case 20:if(b.length==3)intake=temperature(b);break;
            case 15:speed=check(x,0,3);break;
            case 66:
                // Preserve the complete last reported block, including unknown extension bytes.
                if(x<=1)blocks[x]=b.length>=(x==0?6:4) && b.length<=66?b.clone():null;
                break;
            default:
                for(int i=0;i<DIRECT.length;i++)if(cmd==DIRECT[i])flags[i]=b.length==2?check(x,0,1):-1;
        }
    }
    private int flag(int i){
        if(i>=6)return flags[i-6];
        byte[] block=blocks[i<4?0:1];
        return block==null?-1:check(block[2+i%4],0,1);
    }
    @Override int get(String field) {
        switch(field){
            case "M":return mode;
            case "s":return speed;
            case "t":return target;
            default:
                int i=field.length()==1?FLAGS.indexOf(field):-1;
                return i<0?-1:flag(i);
        }
    }
    static boolean speedAllowed(int program,int value){
        return program>=1 && program<=5 && value>=(program==5?1:0) && value<=3;
    }
    @Override byte[] write(String field,int value) {
        if(mode<0 || value<0 || get(field)<0)return null;
        if(field.equals("M"))return value<=5?new byte[]{1,(byte)value}:null;
        if(mode==0 && !field.equals("c") && !field.equals("g"))return null;
        if(field.equals("s"))return speedAllowed(mode,value)?new byte[]{15,(byte)value}:null;
        if(field.equals("t"))return value>=16 && value<=32?new byte[]{2,(byte)value,0}:null;
        if(value>1)return null;
        switch(field){
            case "g": case "c": if(mode!=0)return null; break;
            case "e": if(mode!=2)return null; break;
            case "u": if((mode!=2 && mode!=4) || (value==1 && get("n")==1))return null; break;
            case "n": if(mode==5 || (value==1 && get("u")==1))return null; break;
        }
        int i=FLAGS.indexOf(field);
        if(i>=6)return new byte[]{(byte)DIRECT[i-6],(byte)value};
        byte[] edit=blocks[i<4?0:1].clone();
        edit[2+i%4]=(byte)value;
        return edit;
    }
    int activeFeatures(){
        if(mode<=0)return 0;
        int bits=0;
        for(int i=0;i<OVERVIEW.length();i++)
            if(flag(FLAGS.indexOf(OVERVIEW.charAt(i)))==1)bits|=1<<i;
        return bits;
    }
    JSONArray settings() {
        JSONArray out=new JSONArray();
        for(int i=0;i<FLAGS.length();i++)out.put(flag(i));
        // The volume capability is optional, never infer it from silent mode.
        return out.put(error);
    }
    @Override JSONArray row(Unit unit,boolean online) {
        // Hub appends the paired breezer's supply temperature on the phone.
        return new JSONArray().put(unit.id).put(unit.name).put(online?mode:-1)
            .put(speed).put(target).put(last);
    }
}
