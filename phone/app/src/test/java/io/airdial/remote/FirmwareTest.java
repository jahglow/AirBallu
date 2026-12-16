package io.airdial.remote;
import static org.junit.Assert.*;
import org.junit.Test;
import java.io.*;
import java.util.zip.*;
import java.security.*;
import org.json.*;
public class FirmwareTest {
    private static String manifest(String v,String md5,int size)throws Exception{
        return new JSONObject().put("stable",new JSONArray().put(new JSONObject()
            .put("version",v).put("path",Firmware.CDN+"stable/rusclimate/59/0/"+v+".zip")
            .put("etag",md5).put("size",size))).toString();
    }
    @Test public void stableOnly()throws Exception{
        String m=manifest("1.21.0","636a4b9b573d57fb6a3d9fa8cc95c2d8",1402990);
        Firmware f=Firmware.latest(m);
        assertTrue(f.info("1.21").contains("актуальна"));
        assertTrue(f.info("1.9").contains("Доступно"));
        assertTrue(f.info("1.22").contains("новая версия"));
        assertThrows(Exception.class,()->Firmware.latest(m.replace("59/","20/")));
        assertThrows(Exception.class,()->Firmware.latest(m.replace("stable","beta")));
        assertThrows(Exception.class,()->Firmware.latest(m.replace("https:","http:")));
        assertThrows(Exception.class,()->Firmware.latest(m.replace("1402990","9000000")));
        String fixture=System.getenv("AIRDIAL_FW_TEST");
        if(fixture!=null){
            File tmp=File.createTempFile("asp","zip");
            try(InputStream in=new FileInputStream(fixture)){
                EspImage image=f.verify(in,tmp);
                assertEquals(6,image.segments);assertEquals(2056384,image.bytes);
                assertEquals(Firmware.IMAGE121,image.sha256);
                assertEquals("OneAir_esp32",image.project);assertEquals("7d97548-dirty",image.build);
                try(ZipFile zip=new ZipFile(tmp)){
                    byte[] data=new byte[image.bytes];
                    new DataInputStream(zip.getInputStream(zip.getEntry("10000.bin"))).readFully(data);
                    for(int i:new int[]{0,1,29,10000,data.length-33,data.length-1}){
                        data[i]^=1;assertThrows(IOException.class,()->new EspImage(new ByteArrayInputStream(data)));data[i]^=1;
                    }
                    assertThrows(IOException.class,()->new EspImage(new ByteArrayInputStream(data,0,data.length-1)));
                }
            }
            finally{tmp.delete();}
        }
    }
    @Test public void corruptedFileCannotBeSaved()throws Exception{
        ByteArrayOutputStream mem=new ByteArrayOutputStream();
        try(ZipOutputStream zip=new ZipOutputStream(mem)){
            zip.putNextEntry(new ZipEntry("10000.bin"));zip.write(233);zip.write(new byte[2000]);
        }
        byte[] raw=mem.toByteArray();String digest=CloudWire.hex(MessageDigest.getInstance("MD5").digest(raw),0);
        Firmware f=Firmware.latest(manifest("1.22.0",digest,raw.length));
        File file=File.createTempFile("asp","zip");
        try{
            assertThrows(IOException.class,()->f.verify(new ByteArrayInputStream(raw),file));
            Firmware pinned=Firmware.latest(manifest("1.21.0",digest,raw.length));
            assertThrows(IOException.class,()->pinned.verify(new ByteArrayInputStream(raw),file));
            raw[0]++;
            assertThrows(IOException.class,()->f.verify(new ByteArrayInputStream(raw),file));
        }finally{file.delete();}
    }
}
