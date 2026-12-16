package io.airdial.remote;

import java.io.*;
import java.util.*;
import java.security.*;
import javax.crypto.*;
import javax.crypto.spec.*;

/** Portable credential export. Independent of the phone's non-exportable Keystore key. */
final class Backup {
    private static final byte[] MAGIC={65,68,66,1};
    static final int MAX_BYTES=4096;
    private static final SecureRandom RNG=new SecureRandom();
    private static Cipher cipher(int direction,char[] pass,byte[] salt,byte[] iv) throws GeneralSecurityException {
        PBEKeySpec spec=new PBEKeySpec(pass,salt,260000,256);
        byte[] raw=null;
        try {
            raw=SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
            Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
            c.init(direction,new SecretKeySpec(raw,"AES"),new GCMParameterSpec(128,iv));
            c.updateAAD(MAGIC);
            return c;
        } finally { spec.clearPassword(); if(raw!=null) Arrays.fill(raw,(byte)0); }
    }
    static byte[] encode(List<Unit> units,char[] pass) throws IOException,GeneralSecurityException {
        if(pass.length<8 || units.isEmpty() || Unit.count(units,Unit.AC)>4 || Unit.count(units,Unit.BREEZER)>4) throw new IOException();
        byte[] salt=new byte[16], iv=new byte[12];
        RNG.nextBytes(salt); RNG.nextBytes(iv);
        ByteArrayOutputStream body=new ByteArrayOutputStream();
        try(DataOutputStream out=new DataOutputStream(body)) {
            out.writeByte(units.size());
            for(Unit u:units) {
                u.write(out);
            }
        }
        ByteArrayOutputStream dest=new ByteArrayOutputStream();
        dest.write(MAGIC); dest.write(salt); dest.write(iv);
        dest.write(cipher(Cipher.ENCRYPT_MODE,pass,salt,iv).doFinal(body.toByteArray()));
        return dest.toByteArray();
    }
    static List<Unit> decode(byte[] input,char[] pass) throws GeneralSecurityException,IOException {
        if(input.length<49 || input.length>MAX_BYTES || !Arrays.equals(MAGIC,Arrays.copyOf(input,4))) throw new IOException();
        byte[] plain=cipher(Cipher.DECRYPT_MODE,pass,Arrays.copyOfRange(input,4,20),Arrays.copyOfRange(input,20,32))
            .doFinal(input,32,input.length-32);
        try(DataInputStream in=new DataInputStream(new ByteArrayInputStream(plain))) {
            int n=in.readUnsignedByte();
            if(n<1||n>8) throw new IOException();
            List<Unit> result=new ArrayList<>();
            for(int i=0;i<n;i++){
                Unit u=Unit.read(in);
                if(Unit.count(result,u.type)>=4)throw new IOException();
                for(Unit known:result)if(u.id.equals(known.id)||u.conflicts(known)||u.mac.equals(known.mac))throw new IOException();
                result.add(u);
            }
            if(in.available()!=0) throw new IOException();
            return result;
        } finally { Arrays.fill(plain,(byte)0); }
    }
    private static final String PREFIX="airdial://rooms/v1#";
    static String link(byte[] encrypted){
        return PREFIX+Base64.getUrlEncoder().withoutPadding().encodeToString(encrypted);
    }
    static byte[] unpack(String link) {
        if(link==null||link.length()>PREFIX.length()+((MAX_BYTES*4+2)/3)||!link.startsWith(PREFIX))
            throw new IllegalArgumentException();
        byte[] data=Base64.getUrlDecoder().decode(link.substring(PREFIX.length()));
        if(data.length<49||!link(data).equals(link)||!Arrays.equals(MAGIC,Arrays.copyOf(data,4)))
            throw new IllegalArgumentException();
        return data;
    }
    static List<Unit> merge(List<Unit> current,List<Unit> imported) throws IOException {
        List<Unit> out=new ArrayList<>(current);
        for(Unit u:imported) {
            boolean exists=false;
            for(Unit known:out) {
                if(known.mac.equals(u.mac)) { exists=true;break; }
                if(known.conflicts(u)||known.id.equals(u.id)) throw new IOException();
            }
            if(!exists) out.add(u);
        }
        if(Unit.count(out,Unit.AC)>4 || Unit.count(out,Unit.BREEZER)>4) throw new IOException();
        return out;
    }
}
