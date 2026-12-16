package io.airdial.remote;

import java.io.*;
import java.util.*;
import java.nio.charset.StandardCharsets;

/** DNS-SD fallback for the Syncleo service on one Wi-Fi link. No IP range probing. */
final class Mdns {
    static final String SERVICE="_syncleo._udp.local";
    static final class Record {
        final String instance;
        int port;
        Map<String,String> txt;
        Record(String name) { instance=name; }
    }
    static byte[] query(String name) throws IOException {
        boolean browse=name.equals(SERVICE);
        if(!browse && !instance(name)) throw new IOException();
        ByteArrayOutputStream bytes=new ByteArrayOutputStream();
        DataOutputStream d=new DataOutputStream(bytes);
        d.writeInt(0); d.writeShort(browse?1:2); d.write(new byte[6]);
        for(int type:browse?new int[]{12}:new int[]{33,16}) {
            for(String label:name.split("[.]")) {
                byte[] encoded=label.getBytes(StandardCharsets.UTF_8);
                if(encoded.length<1||encoded.length>63)throw new IOException();
                d.writeByte(encoded.length);d.write(encoded);
            }
            d.writeByte(0);d.writeShort(type);d.writeShort(1);
        }
        return bytes.toByteArray();
    }
    private static boolean instance(String name) {
        return name.endsWith("."+SERVICE) && name.length()>SERVICE.length()+1 && name.length()<=SERVICE.length()+64;
    }
    private final byte[] data;
    private int pos;
    private Mdns(byte[] packet) { data=packet; }
    private void check(int n) throws IOException {
        if(n<0||pos+n>data.length) throw new IOException();
    }
    private int u16() throws IOException {
        check(2); return ((data[pos++]&255)<<8) | (data[pos++]&255);
    }
    private String name() throws IOException {
        int resume=-1;
        StringBuilder text=new StringBuilder();
        for(int count=0;count<64;count++) {
            check(1);int n=data[pos++]&255;
            if(n==0) {
                if(resume>=0)pos=resume;
                return text.toString().toLowerCase(Locale.ROOT);
            }
            if((n&192)==192) {
                check(1);int pointer=((n&63)<<8)|(data[pos++]&255);
                if(pointer>=pos-2)throw new IOException();
                if(resume<0)resume=pos;
                pos=pointer;
            } else {
                if(n>63 || text.length()+n>255)throw new IOException();
                check(n);if(text.length()>0)text.append('.');
                text.append(new String(data,pos,n,StandardCharsets.UTF_8));pos+=n;
            }
        }
        throw new IOException();
    }
    static Collection<Record> parse(byte[] packet) throws IOException {
        Mdns r=new Mdns(packet); Map<String,Record> out=new LinkedHashMap<>();
        r.u16(); if((r.u16()&0x8000)==0)return out.values();
        int q=r.u16(),n=r.u16()+r.u16()+r.u16();
        if(q>64||n>256)throw new IOException();
        for(int i=0;i<q;i++){r.name();r.check(4);r.pos+=4;}
        for(int i=0;i<n;i++) {
            String name=r.name();int type=r.u16(),cl=r.u16()&32767;
            int ttl=r.u16()|r.u16(),len=r.u16();r.check(len);int end=r.pos+len;
            if(ttl!=0&&cl==1){
                if(type==12 && SERVICE.equals(name)){
                    String ptr=r.name();
                    if(instance(ptr))out.computeIfAbsent(ptr,Record::new);
                } else if(instance(name)&&type==33&&len>=7) {
                    r.pos+=4;int port=r.u16();r.name();
                    if(port>0)out.computeIfAbsent(name,Record::new).port=port;
                } else if(instance(name)&&type==16){
                    Map<String,String> fields=new HashMap<>();
                    while(r.pos<end) {
                        int size=packet[r.pos++]&255;if(r.pos+size>end) throw new IOException();
                        String part=new String(packet,r.pos,size,StandardCharsets.UTF_8);r.pos+=size;
                        int k=part.indexOf('=');
                        if(k>0) {
                            String key=part.substring(0,k).toLowerCase(Locale.ROOT);
                            if(key.matches("macaddr|mac|vendor|devtype|protocol|curve|public"))
                                fields.put(key,part.substring(k+1).trim());
                        }
                    }
                    out.computeIfAbsent(name,Record::new).txt=fields;
                }
            }
            if(r.pos>end) throw new IOException();
            r.pos=end;
        }
        return out.values();
    }
}
