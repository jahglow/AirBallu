package io.airdial.remote;

import java.util.ArrayList;
import java.util.List;
import org.junit.Test;
import static org.junit.Assert.*;

public class ChannelTest {
    private Channel channel(int type){
        return new Channel(new Unit("00000001","Room","112233445566",new byte[16],type));
    }
    private Channel attach(Channel root){
        return root.attach((key,value)->{throw new AssertionError("Unexpected write");});
    }
    @Test public void liveReportsBeforeModeAreIndependentOfPolling(){
        try(Channel root=channel(Unit.BREEZER)){
            List<int[]> reports=new ArrayList<>();
            root.observe((cloud,data)->{assertTrue(cloud);reports.add(data);});
            Channel cloud=attach(root);
            cloud.receive("sensor/co2","819",false);
            cloud.receive("sensor/pm2","0",false);
            cloud.receive("sensor/temperature","-0.65",false);
            assertFalse(cloud.connected());
            assertNull(cloud.sample());
            assertEquals(3,reports.size());
            assertArrayEquals(new int[]{819,-1,Timeline.EMPTY},reports.get(0));
            assertArrayEquals(new int[]{-1,0,Timeline.EMPTY},reports.get(1));
            assertArrayEquals(new int[]{-1,-1,-7},reports.get(2));
            cloud.receive("mode","2",true);
            assertSame(cloud,root.route());
            cloud.receive("sensor/co2","340",true);
            cloud.receive("sensor/pm2","44",true);
            cloud.receive("sensor/temperature","22.0",true);
            cloud.receive("temperature","24",false);
            cloud.receive("speed","3",false);
            assertArrayEquals(new int[]{819,0,-7},cloud.sample());
            assertEquals(3,reports.size());
            cloud.receive("sensor/co2","819",false);
            assertEquals(4,reports.size());
            assertArrayEquals(new int[]{819,-1,Timeline.EMPTY},reports.get(3));
        }
    }
    @Test public void invalidRetainedAndDeniedMessagesDoNotSeedHistory(){
        try(Channel root=channel(Unit.BREEZER)){
            List<int[]> reports=new ArrayList<>();
            root.observe((cloud,data)->{assertTrue(cloud);reports.add(data);});
            Channel cloud=attach(root);
            cloud.receive("mode","1",false);
            cloud.receive("sensor/co2","823",true);
            cloud.receive("sensor/pm2","112",true);
            cloud.receive("sensor/temperature","19",true);
            for(String value:List.of("0","65535","true","on","auto","-1"))cloud.receive("sensor/co2",value,false);
            for(String value:List.of("-1","65535","false","off","2.5"))cloud.receive("sensor/pm2",value,false);
            for(String value:List.of("NaN","-61","81",""))cloud.receive("sensor/temperature",value,false);
            assertNull(cloud.sample());
            cloud.receive("error/token_inv","1",false);
            cloud.receive("sensor/co2","1000",false);
            assertTrue(reports.isEmpty());
            cloud.receive("error/token_inv","0",false);
            cloud.receive("sensor/pm2","3",false);
            cloud.receive("mode","0",false);
            assertArrayEquals(new int[]{-1,3,Timeline.EMPTY},cloud.sample());
            cloud.receive("error/connection","1",false);
            cloud.receive("sensor/pm2","4",true);
            cloud.receive("mode","1",false);
            assertNull(cloud.sample());
            assertEquals(1,reports.size());
        }
    }
    @Test public void observerFollowsActiveSessionAndIgnoresAc(){
        try(Channel root=channel(Unit.BREEZER); Channel ac=channel(Unit.AC)){
            List<int[]> reports=new ArrayList<>();
            root.observe((cloud,data)->{assertTrue(cloud);reports.add(data);});
            ac.observe((cloud,data)->fail("AC reported as a breezer"));
            attach(ac).receive("sensor/temperature","20",false);
            root.receive("sensor/co2","700",false);
            Channel old=attach(root);
            Channel current=attach(root);
            old.receive("sensor/co2","800",false);
            current.receive("sensor/co2","920",false);
            root.observe(null);
            current.receive("sensor/co2","980",false);
            assertEquals(1,reports.size());
            assertArrayEquals(new int[]{920,-1,Timeline.EMPTY},reports.get(0));
        }
    }
    @Test public void zeroCo2CannotLeaveAPreviousReadingEligibleForControl(){
        try(Channel root=channel(Unit.BREEZER)){
            List<int[]> reports=new ArrayList<>();
            root.observe((cloud,data)->reports.add(data));
            Channel cloud=attach(root);
            cloud.receive("mode","1",true);
            cloud.receive("speed","3",true);
            cloud.receive("damper","0",true);
            cloud.receive("sensor/co2","910",false);
            cloud.receive("sensor/co2","0",false);
            cloud.receive("sensor/co2","900",true);
            assertEquals(1,reports.size());
            assertNull(cloud.sample());
            assertFalse(cloud.startCorrection(Co2Rule.ALL,(rule,result)->fail()));
        }
    }
    @Test public void localReportsSkipInvalidAndUnrelatedFrames()throws Exception{
        try(LoopbackTest.Device device=new LoopbackTest.Device(); Channel root=channel(Unit.BREEZER)){
            List<int[]> reports=new ArrayList<>();
            List<Boolean> sources=new ArrayList<>();
            root.observe((cloud,data)->{sources.add(cloud);reports.add(data);});
            device.handshake(root,20,3);
            for(String frame:List.of("163303","200000","141064","1400","16ffff","160000","20ffff","1400b2")){
                device.emit(frame);
                device.awaitAck(device.n-1);
            }
            root.observe(null);
            assertEquals(List.of(false,false,false,false),sources);
            assertArrayEquals(new int[]{-1,-1,160},reports.get(0));
            assertArrayEquals(new int[]{819,-1,Timeline.EMPTY},reports.get(1));
            assertArrayEquals(new int[]{-1,0,Timeline.EMPTY},reports.get(2));
            assertArrayEquals(new int[]{-1,-1,-5},reports.get(3));
        }
    }
}
