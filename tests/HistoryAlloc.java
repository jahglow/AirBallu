package io.airdial.remote;

import com.sun.management.ThreadMXBean;
import java.lang.management.ManagementFactory;

/** Standalone desktop comparison, not included in the APK. Run with each Timeline version separately. */
public class HistoryAlloc {
    private static volatile String output;
    public static void main(String[] args) {
        Timeline t=new Timeline();
        for(int i=0;i<9;i++){
            String room=i==8?"yaroslavl":"ab12000"+i;
            for(int j=0;j<Timeline.SLOTS;j++){
                long tick=29400000+j;
                if(i<4)t.put(room,tick,500+j,3,-50+i);
                else if(i<8 && j%5==0)t.put(room,tick,1,3,245,21);
                else if(i==8 && j%60==0)t.put(room,tick,16,24);
            }
        }
        ThreadMXBean bean=(ThreadMXBean)ManagementFactory.getThreadMXBean();
        for(int n=0;n<10;n++)output=t.save(29401439);
        long before=bean.getCurrentThreadAllocatedBytes();
        for(int n=0;n<30;n++)output=t.save(29401439);
        long delta=bean.getCurrentThreadAllocatedBytes()-before;
        System.out.println("Bytes allocated per save="+delta/30+" output length="+output.length()+" hash="+output.hashCode());
    }
}
