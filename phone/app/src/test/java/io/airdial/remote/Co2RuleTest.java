package io.airdial.remote;

import java.util.concurrent.*;
import org.junit.Test;
import static org.junit.Assert.*;
import static io.airdial.remote.Co2Rule.*;

public class Co2RuleTest {
    private static class Room extends LoopbackTest.Device {
        final Channel channel;
        final CompletableFuture<Result> result=new CompletableFuture<>();
        Room(int speed,int mode,int path,int ppm)throws Exception{
            channel=new Channel(new Unit("B","Room","112233445566",new byte[16]));
            handshake(channel,20,speed);
            emit("010"+mode);emit("260"+path);
            emit(String.format("16%02x%02x",ppm%256,ppm/256));
            for(int i=0;i<3;i++)assertEquals(0,receive()[1]);
        }
        boolean run(int mask){return channel.startCorrection(mask,(r,value)->result.complete(value));}
        void start(int mask){
            assertFalse(run(mask)); // read-only
            channel.enable(true);
            assertFalse(run(ALL^mask));
            assertTrue(run(mask));
            assertFalse(run(mask)); // in flight
        }
        @Override public void close(){channel.close();super.close();}
    }
    @Test public void modeSpeedDamperAndPpmBoundaries(){
        State s=new State();
        for(int mode=-1;mode<=4;mode++)for(int speed=-1;speed<=9;speed++)
        for(int path=-1;path<=1;path++)for(int ppm:new int[]{-1,0,600,799,800,1199,1200,65535}){
            s.mode=mode;s.speed=speed;s.recirc=path;s.co2=ppm;
            Co2Rule expected=NONE;
            if(ppm>0&&ppm<65535&&speed>0&&speed<9){
                if(mode==2 && path==0 && ppm<=799 && (speed==7||speed==8))expected=RESET;
                if(mode==1 && ppm>=800 && path==0 && speed<6)expected=INTAKE;
                if(mode==1 && ppm>=800 && path==1)expected=RECIRC;
            }
            assertEquals(expected,decide(59,s));
            assertEquals(NONE,decide(20,s));
        }
    }
    @Test public void resetRequiresConfirmationAndDelayOnBothHighSpeeds()throws Exception{
        for(int speed:new int[]{7,8})try(Room d=new Room(speed,2,0,799)){
            d.start(RESET.bit);
            d.next("0101",true);d.next("0f01",false);
            assertFalse(d.result.isDone());
            long t=System.nanoTime();
            d.emit("0f01");d.next("0102",true);
            assertTrue(TimeUnit.NANOSECONDS.toMillis(System.nanoTime()-t)>=SETTLE_MS-2);
            assertEquals(Result.RESET_OK,d.result.get(2,TimeUnit.SECONDS));
            assertEquals(2,d.channel.row().getInt(2));assertEquals(3,d.count);
        }
    }
    @Test public void manualIntakeFiveAndRecircEightBecomeAuto()throws Exception{
        for(int path:new int[]{0,1})try(Room d=new Room(path==1?8:5,1,path,800)){
            d.start(path==1?RECIRC.bit:INTAKE.bit);
            d.next("0102",true);
            assertEquals(Result.AUTO_OK,d.result.get(2,TimeUnit.SECONDS));
            assertEquals(1,d.count);
        }
    }
    @Test public void noSpeedEchoStillAttemptsToRestoreAuto()throws Exception{
        try(Room d=new Room(7,2,0,680)){
            d.start(ALL);d.next("0101",true);d.next("0f01",false);
            d.next("0102",true);
            assertEquals(Result.AUTO_RESTORED,d.result.get(2,TimeUnit.SECONDS));
        }
    }
    @Test public void userSelectingNightCancelsTheReturnToAuto()throws Exception{
        try(Room d=new Room(8,2,0,650)){
            d.start(ALL);d.next("0101",true);d.next("0f01",true);
            d.emit("0103");
            assertEquals(Result.FAILED,d.result.get(2,TimeUnit.SECONDS));
            assertEquals(3,d.channel.row().getInt(2));
        }
    }
    @Test public void disablingControlStopsTheSequence()throws Exception{
        try(Room d=new Room(8,2,0,650)){
            d.start(ALL);d.next("0101",false);
            d.channel.enable(false);
            assertEquals(Result.FAILED,d.result.get(2,TimeUnit.SECONDS));
            assertFalse(d.run(ALL));
        }
    }
}
