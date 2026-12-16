package io.airdial.remote;
import static org.junit.Assert.*;
import static io.airdial.remote.HommynClient.*;
import java.util.*;
import org.json.*;
import org.junit.*;

public class CloudNamesTest {
    private static final String MAC="112233445566",KEY="00112233445566778899aabbccddeeff";
    private static final List<Unit> rooms=Collections.singletonList(new Unit("a1234abc","Детская",MAC,new byte[16]));
    private final JSONObject server=new JSONObject();
    int writes;
    boolean ignore;
    private JSONObject row;
    @Before public void init()throws Exception{
        row=new JSONObject().put("name","Ballu").put("vendor","rusclimate").put("type",59).put("level","admin")
            .put("token",KEY).put("synced",true).put("place",new JSONObject().put("location","Дом").put("room","Старая").put("floor",2))
            .put("custom_fields",new JSONObject().put("setting",1024));
        server.put(MAC,row);
    }
    private final HommynClient api=new HommynClient(new Transport(){
        @Override public Reply send(Step step,JSONObject body,String bearer){
            assertEquals(Step.LIST,step);return new Reply(200,server.toString());
        }
        @Override public Reply rename(String mac,JSONObject body,String bearer){
            assertEquals("account",bearer);assertEquals(MAC,mac);
            assertEquals(KEY,body.optString("token"));assertEquals(6,body.length());
            assertEquals(1024,body.optJSONObject("custom_fields").optInt("setting"));
            assertEquals(2,body.optJSONObject("place").optInt("floor"));
            assertEquals("Дом",body.optJSONObject("place").optString("location"));
            assertFalse(body.has("synced"));writes++;
            try{if(!ignore)server.put(MAC,body);}catch(JSONException ex){throw new AssertionError(ex);}
            return new Reply(204,"");
        }
    },new JSONObject());
    private List<Device> preview()throws Exception{return api.list("account",rooms);}
    @Test public void roomsAndTitlesIndependent()throws Exception{
        List<Device> plan=preview();assertEquals(0,writes);
        Result first=api.rename("account",rooms,plan,true,false);
        assertEquals(1,first.confirmed);
        assertEquals("Ballu",first.devices.get(0).name);assertEquals("Детская",first.devices.get(0).room);
        Result second=api.rename("account",rooms,first.devices,false,true);
        assertEquals(1,second.confirmed);assertEquals("Детская",second.devices.get(0).name);
        assertEquals(0,api.rename("account",rooms,second.devices,true,true).wanted);assertEquals(2,writes);
    }
    @Test public void neverRecreateOrOverwriteChangedDevices()throws Exception{
        List<Device> plan=preview();
        row.put("name","Из другого приложения");
        assertEquals(0,api.rename("account",rooms,plan,true,true).confirmed);
        row.put("name","Ballu").put("level","control");
        api.rename("account",rooms,plan,true,true);
        row.put("level","admin").put("deleted",true);
        api.rename("account",rooms,plan,true,true);
        row.put("deleted",false).put("type",20);
        api.rename("account",rooms,plan,true,true);
        row.put("type",59);server.put("11:22:33:44:55:66",row);
        api.rename("account",rooms,plan,true,true);
        server.remove(MAC);server.remove("11:22:33:44:55:66");
        api.rename("account",rooms,plan,true,true);
        assertEquals(0,writes);
    }
    @Test public void successRequiresReadBack()throws Exception{
        ignore=true;Result result=api.rename("account",rooms,preview(),false,true);
        assertEquals(1,result.wanted);assertEquals(1,writes);assertEquals(0,result.confirmed);
    }
    @Test public void supportsNestedSplitModel()throws Exception{
        row.put("custom_fields",new JSONObject().put("device_attributes",new JSONObject().put("model","ballu_olympio_legend")));
        assertNotNull(candidate(row,20,MAC,"Зал"));
    }
}
