package io.airdial.remote;

import java.io.*;
import java.util.*;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import org.junit.Test;
import static org.junit.Assert.*;

public class DiagnosticTest {
    private static final String MAC="112233445566", SECRET="abbaabbaabbaabbaabbaabbaabbaabba";
    private static final String LINK="rusklimat://device-share/rusclimate/59/"+MAC+"?token="+SECRET;
    @Test public void hommynRoomAndEdits() throws Exception {
        String metadata="&name=Ballu&deviceLocation=Home";
        String text="Hommyn\n"+LINK+metadata+"&deviceRoom=%D0%9C%D0%B0%D0%BB%D0%B0%D1%8F%20%D0%B4%D0%B5%D1%82%D1%81%D0%BA%D0%B0%D1%8F";
        assertEquals("Малая детская",Unit.roomFromLink(text));
        Unit first=Unit.edit(null,"",text);
        assertEquals("Малая детская",first.name);
        assertArrayEquals(Unit.hex(SECRET),first.token);
        assertEquals("Моя комната",Unit.parse(" Моя комната ",text).name);
        String newLink=LINK.replace("?token=","?deviceRoom="+java.net.URLEncoder.encode("Большая детская","UTF-8")+"&amp;token=")+metadata;
        assertEquals("Большая детская",Unit.roomFromLink(newLink));
        Unit update=Unit.edit(first,"",newLink);
        assertEquals(first.id,update.id);assertEquals(first.mac,update.mac);
        assertEquals("Большая детская",update.name);
        Unit manual=Unit.edit(update,"Кухня","");
        assertEquals("Кухня",manual.name);
        assertEquals(first.id,manual.id);assertArrayEquals(first.token,manual.token);
        assertThrows(IllegalArgumentException.class,()->Unit.edit(first,"",newLink.replace(MAC,"112233445599")));
        assertThrows(IllegalArgumentException.class,()->Unit.parse("",text+"\n"+newLink));
        assertEquals("",Unit.roomFromLink(text+"\n"+newLink));
    }
    @Test public void missingAndInvalidRoomNeverUsesDeviceName() {
        String base=LINK+"&name=Ballu&deviceLocation=Home";
        for(String suffix:new String[]{"","&deviceRoom=","&deviceRoom=++","&deviceRoom=%D0%GG",
            "&deviceRoom=%3Cbad%3E","&deviceRoom=012345678901234567890123456789012","&otherdeviceRoom=Child"}) {
            assertEquals("",Unit.roomFromLink(base+suffix));
            assertThrows(IllegalArgumentException.class,()->Unit.parse("",base+suffix));
            assertEquals("Столовая",Unit.parse("Столовая",base+suffix).name);
        }
    }
    @Test public void fourLongLabelsFitWearEngineAndBackup() throws Exception {
        List<Unit> rooms=new ArrayList<>();
        for(int i=1;i<=4;i++)rooms.add(Unit.parse("寝".repeat(31)+i,LINK.replace("11",i+"1")));
        char[] pass="temporary password".toCharArray();
        Hub hub=new Hub(Backup.decode(Backup.encode(rooms,pass),pass));
        String data=hub.handle("{\"v\":1,\"id\":\"123456789012345678\",\"op\":\"get\"}");
        assertNotNull(data);assertTrue(data.getBytes(StandardCharsets.UTF_8).length<=1024);
        assertTrue(data.contains(rooms.get(3).name));hub.close();
    }
    @Test public void exportRoundTripAndRejection() throws Exception {
        List<Unit> items=new ArrayList<>();
        for(int i=1;i<=4;i++)items.add(Unit.parse("Комната "+i,LINK.replace("11",i+"1")));
        char[] pass="длинный пароль 543".toCharArray();
        byte[] file=Backup.encode(items,pass);
        assertFalse(new String(file,StandardCharsets.ISO_8859_1).contains(MAC));
        assertFalse(Arrays.equals(file,Backup.encode(items,pass)));
        List<Unit> decoded=Backup.decode(file,pass);
        assertEquals(4,decoded.size());
        for(int i=0;i<4;i++){
            Unit u=decoded.get(i),old=items.get(i);
            assertEquals(old.name,u.name);assertEquals(old.id,u.id);assertEquals(old.mac,u.mac);
            assertArrayEquals(old.token,u.token);
        }
        assertEquals(4,Backup.merge(items,decoded).size());
        Unit another=Unit.parse("Комната 1",LINK.replace("11","77"));
        assertThrows(IOException.class,()->Backup.merge(Collections.singletonList(another),decoded));
        assertEquals(4,items.size());
        assertThrows(GeneralSecurityException.class,()->Backup.decode(file,"badpassword".toCharArray()));
        file[file.length-7]^=1;
        assertThrows(GeneralSecurityException.class,()->Backup.decode(file,pass));
        assertThrows(IOException.class,()->Backup.decode(new byte[5000],pass));
    }
    @Test public void reportHasNoPrivateFields() {
        Trace.clear();
        Unit u=Unit.parse("Детская",LINK);
        Hub hub=new Hub(Collections.singletonList(u));
        Channel c=hub.units.get(0);
        c.search();c.searchDone();assertFalse(c.connected());assertEquals("Не найден в Wi-Fi",c.summary());
        Trace.add(Trace.Event.MATCH_PROFILE,c.index,59,2,29,64);
        Trace.add(Trace.Event.NO_REPLY,c.index);
        String report=Trace.report(35,5,1);
        for(String secret:new String[]{u.name,u.id,u.mac,SECRET,"token=","rusklimat://","192.168."})assertFalse(report.contains(secret));
        assertTrue(report.contains("MATCH_PROFILE 1 59 2 29 64"));
        assertTrue(report.contains("NO_REPLY 1"));
        for(int i=0;i<500;i++)Trace.add(Trace.Event.SCAN,i);
        assertTrue(Trace.report(35,5,1).split("\n").length<265);
        hub.close();
    }
    @Test public void macResolution(){
        Unit u=Unit.parse("Детская",LINK.replace(MAC,"11%3A22%3A33%3A44%3A55%3A66"));
        assertEquals(MAC,u.mac);
        Map<String,String> txt=new HashMap<>();
        assertEquals(MAC,Unit.address(txt,MAC+"._syncleo._udp.local."));
        txt.put("macaddr","");txt.put("mac","11-22-33-44-55-77");
        assertEquals("112233445577",Unit.address(txt,MAC));
        txt.put("macaddr","conflict");assertEquals("",Unit.address(txt,MAC));
    }
    private static void string(DataOutputStream d,String text)throws IOException{
        byte[] x=text.getBytes(StandardCharsets.UTF_8);d.writeByte(x.length);d.write(x);
    }
    private static void name(DataOutputStream d,String name)throws IOException{
        for(String label:name.split("[.]"))string(d,label);
        d.writeByte(0);
    }
    private static void head(DataOutputStream d,int type,int length)throws IOException{
        d.writeShort(type);d.writeShort(0x8001);d.writeInt(90);d.writeShort(length);
    }
    @Test public void dnsSdAnswerWithCompressedNames()throws Exception{
        byte[] query=Mdns.query(Mdns.SERVICE);
        assertTrue(Mdns.parse(query).isEmpty());assertEquals(1,query[5]);
        assertEquals(2,Mdns.query(MAC+"."+Mdns.SERVICE)[5]);
        ByteArrayOutputStream buf=new ByteArrayOutputStream();
        DataOutputStream d=new DataOutputStream(buf);
        d.writeShort(0);d.writeShort(0x8400);d.writeShort(0);d.writeShort(1);d.writeShort(0);d.writeShort(2);
        name(d,Mdns.SERVICE);head(d,12,15);
        int ptr=0xc000|buf.size();
        string(d,MAC);d.writeShort(0xc00c);
        d.writeShort(ptr);head(d,33,8);
        d.writeInt(0);d.writeShort(43001);d.writeShort(0xc00c);
        ByteArrayOutputStream fields=new ByteArrayOutputStream();DataOutputStream attr=new DataOutputStream(fields);
        for(String val:new String[]{"devtype=59","protocol=3","Curve=29","public="+SECRET+SECRET,"token="+SECRET})string(attr,val);
        d.writeShort(ptr);head(d,16,fields.size());d.write(fields.toByteArray());
        byte[] frame=buf.toByteArray();
        Collection<Mdns.Record> answers=Mdns.parse(frame);
        assertEquals(1,answers.size());
        Mdns.Record rec=answers.iterator().next();assertEquals(43001,rec.port);
        assertEquals(MAC,Unit.address(rec.txt,rec.instance));assertFalse(rec.txt.containsKey("token"));
        rec.txt.put("macaddr",MAC);
        assertArrayEquals(Unit.hex(SECRET+SECRET),Unit.parse("Тест",LINK).key(rec.txt));
        assertThrows(IOException.class,()->Mdns.parse(Arrays.copyOf(frame,frame.length-1)));
        frame[12]=(byte)192;frame[13]=12;assertThrows(IOException.class,()->Mdns.parse(frame));
    }
}
