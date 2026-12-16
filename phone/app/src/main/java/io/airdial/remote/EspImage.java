package io.airdial.remote;

import java.io.*;
import java.security.*;
import java.nio.charset.StandardCharsets;

/** Bounded, streaming preflight for an ESP-IDF app image with appended SHA-256. */
final class EspImage {
    static final int MAX=8*1024*1024;
    final int segments,bytes;
    final String project,build,date,time,idf,sha256;
    private static void check(boolean ok)throws IOException{if(!ok)throw new IOException("Image format");}
    private static String text(byte[] data,int pos,int len)throws IOException{
        int end=pos;
        while(end<pos+len&&data[end]!=0){check(data[end]>=32&&data[end]<=126);end++;}
        return new String(data,pos,end-pos,StandardCharsets.US_ASCII);
    }
    private static int little(byte[] b,int at){
        return (b[at]&255)|((b[at+1]&255)<<8)|((b[at+2]&255)<<16)|(b[at+3]<<24);
    }
    EspImage(InputStream input)throws Exception{
        MessageDigest full=MessageDigest.getInstance("SHA-256"),hash=MessageDigest.getInstance("SHA-256");
        DigestInputStream content=new DigestInputStream(new DigestInputStream(input,full),hash);
        DataInputStream in=new DataInputStream(content);
        byte[] buf=new byte[16384],desc=new byte[144];
        in.readFully(buf,0,24);
        segments=buf[1]&255;
        check((buf[0]&255)==0xe9&&segments>=1&&segments<=16&&buf[12]==0&&buf[13]==0&&buf[23]==1);
        int size=24,xor=0xef;
        for(int i=0;i<segments;i++){
            in.readFully(buf,0,8);size+=8;
            int len=little(buf,4);
            check(len>=0&&len<=MAX-size&&(len&3)==0&&(i!=0||len>=desc.length));
            boolean first=i==0;
            while(len>0){
                int n=Math.min(len,buf.length);
                in.readFully(buf,0,n);
                if(first){System.arraycopy(buf,0,desc,0,desc.length);first=false;}
                for(int j=0;j<n;j++)xor^=buf[j]&255;
                size+=n;len-=n;
            }
        }
        int tail=16-(size&15);
        bytes=size+tail+32;
        check(bytes>=1024&&bytes<=MAX);
        in.readFully(buf,0,tail);
        check((buf[tail-1]&255)==xor);
        for(int i=0;i<tail-1;i++)check(buf[i]==0);
        content.on(false);
        byte[] expected=new byte[32];in.readFully(expected);
        check(MessageDigest.isEqual(expected,hash.digest())&&in.read()==-1);
        sha256=CloudWire.hex(full.digest(),0);
        check(little(desc,0)==0xabcd5432);
        build=text(desc,16,32);project=text(desc,48,32);time=text(desc,80,16);
        date=text(desc,96,16);idf=text(desc,112,32);
        check("OneAir_esp32".equals(project));
    }
    String describe(){
        return project+" · ESP32\n"+date+"  "+time+"\n"+build+" · IDF "+idf+
            "\n\n10000.bin · "+bytes+Ui.t(" байт\nСегментов · "," bytes\nSegments · ")+segments+Ui.t("\nКонтрольная сумма и SHA-256 образа совпали.","\nImage checksum and SHA-256 verified.");
    }
}
