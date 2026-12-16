package io.airdial.remote;

import java.io.*;
import org.json.*;
import org.junit.Test;
import static org.junit.Assert.*;

public class AppReleaseTest {
    private static final String SHA="ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    private JSONObject metadata() throws Exception{
        JSONObject apk=new JSONObject().put("name","AirBallu-0.13.0.apk").put("size",3)
            .put("browser_download_url",AppRelease.PAGE+"/download/v0.13.0/AirBallu-0.13.0.apk");
        return new JSONObject().put("tag_name","v0.13.0").put("assets",new JSONArray().put(apk))
            .put("body","Release notes\nSHA-256\n\n\u0060"+SHA+"\u0060\n");
    }
    @Test public void stableOnly()throws Exception{
        assertTrue(AppRelease.newer("1.10.0","1.9.9"));
        assertFalse(AppRelease.newer("0.12.0","0.13.0"));
        assertFalse(AppRelease.newer("0.14.0-rc","0.13.0"));
        assertNull(AppRelease.parse(metadata(),"0.13.0"));
        assertNull(AppRelease.parse(metadata().put("draft",true),"0.12.0"));
        assertNull(AppRelease.parse(metadata().put("prerelease",true),"0.12.0"));
    }
    @Test public void checksBothChecksumSourcesAndExactSize()throws Exception{
        AppRelease release=AppRelease.parse(metadata(),"0.9.0");
        assertEquals(SHA,release.digest);
        ByteArrayOutputStream out=new ByteArrayOutputStream();
        release.copy(new ByteArrayInputStream("abc".getBytes()),out);
        assertEquals("abc",out.toString());
        for(String invalid:new String[]{"abd","ab","abcd"})
            assertThrows(IOException.class,()->release.copy(new ByteArrayInputStream(invalid.getBytes()),out));
        JSONObject meta=metadata().put("body","");
        assertThrows(IOException.class,()->AppRelease.parse(meta,"0.9.0"));
        meta.getJSONArray("assets").getJSONObject(0).put("digest","sha256:"+SHA);
        assertEquals(SHA,AppRelease.parse(meta,"0.9.0").digest);
    }
    @Test public void rejectUntrustedAssets()throws Exception{
        JSONObject meta=metadata();
        JSONObject apk=meta.getJSONArray("assets").getJSONObject(0);
        apk.put("size",AppRelease.LIMIT+1);
        assertThrows(IOException.class,()->AppRelease.parse(meta,"0.9.0"));
        apk.put("size",3).put("browser_download_url","https://example.org/other.apk");
        assertThrows(IOException.class,()->AppRelease.parse(meta,"0.9.0"));
    }
    @Test public void publishedChecksumMustAgreeWithGitHubDigest()throws Exception{
        JSONObject meta=metadata();
        JSONObject apk=meta.getJSONArray("assets").getJSONObject(0);
        apk.put("digest","sha256:"+SHA);
        assertEquals(SHA,AppRelease.parse(meta,"0.9.0").digest);
        apk.put("digest","sha256:0"+SHA.substring(1));
        assertThrows(IOException.class,()->AppRelease.parse(meta,"0.9.0"));
        apk.put("digest","sha256:truncated");
        assertThrows(IOException.class,()->AppRelease.parse(meta,"0.9.0"));
        apk.put("digest",JSONObject.NULL);
        assertEquals(SHA,AppRelease.parse(meta,"0.9.0").digest);
        meta.put("body","Unsigned APK SHA-256\n\n"+SHA);
        assertThrows(IOException.class,()->AppRelease.parse(meta,"0.9.0"));
    }
    @Test public void noTimerOrSecondCheckWithinOneDay(){
        assertFalse(AppUpdates.due(123456,123455));
        assertTrue(AppUpdates.due(123456,0));
        assertTrue(AppUpdates.due(86400001,1));
    }
}
