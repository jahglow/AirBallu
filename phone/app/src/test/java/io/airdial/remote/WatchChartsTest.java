package io.airdial.remote;

import java.nio.charset.StandardCharsets;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.*;

public class WatchChartsTest {
    private static final String ROOM="abcdef01";

    private static Hub fixture(String name){
        Hub hub=new Hub(List.of(new Unit(ROOM,name,"123456789ab1",new byte[16])));
        hub.history=(id,metric,tick)->{
            JSONArray values=new JSONArray();
            for(int i=0;i<24;i++)values.put(new int[]{500+i*10,3,-50+i*10,10,5}[metric]);
            return new JSONObject().put("h",values).put("now",new int[]{880,4,-125,11,6}[metric]).put("age",59);
        };
        return hub;
    }

    private static JSONObject request()throws org.json.JSONException{
        return new JSONObject().put("v",2).put("id","123456789012345678").put("op","get")
            .put("u",ROOM).put("f",1).put("h",1).put("j",1);
    }

    public static void main(String[] args)throws Exception{
        Hub hub=fixture("Кабинет");
        try{
            System.out.println(hub.handle(request().toString()));
        }finally{hub.close();}
    }

    @Test public void chartsAreReadyForNativeWidgets()throws Exception{
        Hub hub=fixture("Кабинет");
        try{
            JSONObject q=request();
            String wire=hub.handle(q.toString());
            assertTrue(wire.getBytes(StandardCharsets.UTF_8).length<=1024);
            JSONObject full=new JSONObject(wire);
            assertEquals(2,full.getInt("v"));
            assertFalse(full.has("h"));
            JSONArray g=full.getJSONArray("g");
            assertEquals("[500,880,-120,170,4,11,6]",g.getJSONArray(7).toString());
            assertEquals(56,g.getJSONArray(0).getInt(0));
            assertEquals(98,g.getJSONArray(1).getInt(11));
            assertEquals(98,g.getJSONArray(2).getInt(11));
            assertEquals(2,g.getJSONArray(3).getInt(11));
            assertEquals(27,g.getJSONArray(4).getInt(23));
            assertEquals(73,g.getJSONArray(5).getInt(23));
            assertEquals(40,g.getJSONArray(6).getInt(23));
            q.remove("h");
            JSONObject delta=new JSONObject(hub.handle(q.put("c",full.getInt("c")).toString()));
            assertEquals(2,delta.getInt("v"));
            assertEquals(full.getInt("c"),delta.getInt("n"));
            assertFalse(delta.has("g"));
        }finally{hub.close();}
    }

    @Test public void staleAndPartialSeriesDoNotDistortScales()throws Exception{
        String gap=",-1"+",".repeat(24);
        JSONArray rows=new JSONArray().put(gap).put(gap).put("2000,60,"+",9999".repeat(23))
            .put("11,60"+",4".repeat(24)).put(gap);
        JSONArray g=WatchCharts.project(rows);
        for(int i:new int[]{0,1,2,3,4,6})assertEquals(0,g.getJSONArray(i).length());
        assertEquals(80,g.getJSONArray(5).getInt(23));
        assertEquals("[-1000,-1000,-1000,-1000,9999,4,-1000]",g.getJSONArray(7).toString());
    }

    @Test public void oversizeReplyKeepsOnlyTheDialAndSettings()throws Exception{
        Hub hub=fixture("Я".repeat(330));
        try{
            String wire=hub.handle(request().toString());
            assertTrue(wire.getBytes(StandardCharsets.UTF_8).length<=1024);
            JSONObject reply=new JSONObject(wire);
            assertTrue(reply.has("r")&&reply.has("f"));
            assertFalse(reply.has("h")||reply.has("g"));
        }finally{hub.close();}
    }

    @Test public void watchAndPhoneProtocolsStaySeparate()throws Exception{
        Hub hub=fixture("Кабинет");
        try{
            JSONObject q=request();
            assertNull(hub.phone(q.toString()));
            assertNull(hub.handle(q.put("v",1).toString()));
            JSONObject phone=new JSONObject(hub.phone(q.toString()));
            assertTrue(phone.has("h"));
            assertFalse(phone.has("g"));
            assertNull(hub.handle(q.put("v",2).put("op","history").put("d",ROOM).put("z",5).toString()));
        }finally{hub.close();}
    }
}
