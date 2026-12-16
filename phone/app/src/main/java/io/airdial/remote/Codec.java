package io.airdial.remote;

import org.bouncycastle.math.ec.rfc7748.X25519;
import java.security.*;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.spec.IvParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** Syncleo crypto v2. See licenses/Syncleo.txt and docs/verification.md. */
final class Codec {
    private final byte[] pub, input, output;
    static final int ACK=0, CMD=1, NAK=255;

    Codec(byte[] remote) throws GeneralSecurityException {
        this(remote, new SecureRandom().generateSeed(32));
    }
    Codec(byte[] remote, byte[] secret) throws GeneralSecurityException {
        byte[] shared=new byte[32], local=new byte[32];
        X25519.generatePublicKey(secret,0,local,0);
        pub = reverse(local);
        if (remote.length!=32 || !X25519.calculateAgreement(secret,0,reverse(remote),0,shared,0))
            throw new GeneralSecurityException();
        byte[] digest=MessageDigest.getInstance("SHA-256").digest(reverse(shared));
        input=Arrays.copyOf(digest,16);
        output=Arrays.copyOfRange(digest,16,32);
    }
    private static byte[] reverse(byte[] a) {
        byte[] b=new byte[a.length];
        for(int i=0;i<a.length;i++) b[i]=a[a.length-1-i];
        return b;
    }
    private static byte[] rotate(byte[] a,int n) {
        byte[] b=new byte[16];
        for(int i=0;i<16;i++) b[i]=a[(i+n)&15];
        return b;
    }
    private byte[] crypt(int seq, boolean send, boolean padded, byte[] data) throws GeneralSecurityException {
        return crypt(seq,send,padded,data,0,data.length);
    }
    private byte[] crypt(int seq,boolean send,boolean padded,byte[] data,int offset,int size) throws GeneralSecurityException {
        Cipher c=Cipher.getInstance(padded ? "AES/CBC/PKCS5Padding" : "AES/CBC/NoPadding");
        c.init(send?Cipher.ENCRYPT_MODE:Cipher.DECRYPT_MODE,
                new SecretKeySpec(rotate(send?output:input,seq&15),"AES"),
                new IvParameterSpec(rotate(send?input:output,seq>>4)));
        return c.doFinal(data,offset,size);
    }
    private static byte[] frame(int seq,int type,byte[] payload) {
        byte[] data=new byte[4+payload.length];
        data[0]=(byte)seq; data[1]=(byte)type;
        data[2]=(byte)payload.length; data[3]=(byte)(payload.length>>8);
        System.arraycopy(payload,0,data,4,payload.length);
        return data;
    }
    byte[] hello(byte[] token) throws GeneralSecurityException {
        if(token.length!=16) throw new GeneralSecurityException();
        byte[] body=new byte[49];
        System.arraycopy(pub,0,body,1,32);
        System.arraycopy(crypt(0,true,false,token),0,body,33,16);
        return frame(0,CMD,body);
    }
    byte[] encode(int seq,int type,byte... command) throws GeneralSecurityException {
        byte[] plain=new byte[1+command.length];
        plain[0]=(byte)seq;
        System.arraycopy(command,0,plain,1,command.length);
        return frame(seq,type,crypt(seq,true,true,plain));
    }
    byte[] decode(byte[] packet) throws GeneralSecurityException {
        return decode(packet,packet.length);
    }
    byte[] decode(byte[] packet,int length) throws GeneralSecurityException {
        int n=length-4;
        if(length<4 || length>packet.length || n%16!=0 || n!=((packet[2]&255)+256*(packet[3]&255))) throw new GeneralSecurityException();
        if(n==0 && packet[1]==ACK) return new byte[0];
        if(n==0) throw new GeneralSecurityException();
        byte[] plain=crypt(packet[0]&255,false,true,packet,4,n);
        if(plain.length==0 || packet[0]!=plain[0]) throw new GeneralSecurityException();
        return Arrays.copyOfRange(plain,1,plain.length);
    }
}
