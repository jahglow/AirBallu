package io.airdial.remote;

import java.time.LocalDateTime;
import org.json.*;
import org.junit.Test;
import static org.junit.Assert.*;

public class OutdoorTest {
    private static final String CURRENT="2026-03-29T02:00";
    private static final long NOW=Outdoor.minute(CURRENT);
    private static JSONObject response()throws JSONException{
        return new JSONObject().put("current",new JSONObject().put("time",CURRENT).put("pm2_5",6.5).put("pm10",12.3));
    }

    @Test public void fillsOneDayAtOriginalUtcHoursWithoutReplacingCurrent()throws Exception{
        JSONArray times=new JSONArray(),fine=new JSONArray(),coarse=new JSONArray();
        for(int i=-24;i<=1;i++){
            times.put(LocalDateTime.parse(CURRENT).plusHours(i).toString());
            fine.put(25+i);coarse.put(50+i);
        }
        JSONObject hourly=new JSONObject().put("time",times).put("pm2_5",fine).put("pm10",coarse);
        Outdoor.Reading r=Outdoor.model(response().put("hourly",hourly),NOW+17);
        assertEquals(0,r.sensor);
        assertEquals(NOW,r.tick);
        assertEquals(7,r.fine);
        assertEquals(12,r.coarse);
        assertEquals(23,r.history.size());
        Timeline day=new Timeline();
        for(Outdoor.Reading point:r.history){
            assertEquals(0,point.sensor);
            assertTrue(point.history.isEmpty());
            day.put("model",point.tick,point.fine,point.coarse);
        }
        day.put("model",r.tick,r.fine,r.coarse);
        JSONArray pm25=day.chart("model",0,NOW+17).getJSONArray("h");
        JSONArray pm10=day.chart("model",1,NOW+17).getJSONArray("h");
        for(int i=0;i<23;i++){
            assertEquals(NOW-(23-i)*60,r.history.get(i).tick);
            assertEquals(i+2,pm25.getInt(i));
            assertEquals(i+27,pm10.getInt(i));
        }
        assertEquals(7,pm25.getInt(23));
        assertEquals(12,pm10.getInt(23));
    }

    @Test public void skipsBrokenHoursAndDuplicatesWithoutShiftingLaterValues()throws Exception{
        JSONArray times=new JSONArray();
        for(String hour:new String[]{"00:00","01:00","00:00","01:15","bad"})times.put("2026-03-29T"+hour);
        for(int i=19;i<=23;i++)times.put("2026-03-28T"+i+":00");
        JSONObject hourly=new JSONObject().put("time",times)
                .put("pm2_5",new JSONArray("[1,2,1,3,4,null,-1,10,5.6,6]"))
                .put("pm10",new JSONArray("[3,4,3,5,6,6,6,10000,7.5]"));
        Outdoor.Reading r=Outdoor.model(response().put("hourly",hourly),NOW);
        assertEquals(3,r.history.size());
        assertEquals(NOW-240,r.history.get(0).tick);
        assertEquals(6,r.history.get(0).fine);
        assertEquals(8,r.history.get(0).coarse);
        assertEquals(NOW-120,r.history.get(1).tick);
        assertEquals(NOW-60,r.history.get(2).tick);
    }

    @Test public void retainsFreshnessChecksAndKeepsSensorSeparate()throws Exception{
        assertNull(Outdoor.model(response(),NOW-1));
        assertNull(Outdoor.model(response(),NOW+76));
        assertTrue(Outdoor.model(response(),NOW+75).history.isEmpty());
        assertTrue(Outdoor.model(response().put("hourly",new JSONObject()),NOW).history.isEmpty());
        assertTrue(new Outdoor.Reading(12,NOW,2,7,10).history.isEmpty());
        JSONObject invalid=response();
        invalid.getJSONObject("current").put("pm2_5",-1);
        assertNull(Outdoor.model(invalid,NOW));
    }
}
