package io.airdial.remote;

import android.content.Context;
import android.content.SharedPreferences;
import java.nio.charset.StandardCharsets;
import android.security.keystore.*;
import android.util.Base64;
import java.security.KeyStore;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import java.io.*;
import java.util.*;

final class Vault {
    private static final String ALIAS="airdial.credentials";
    private final Context app;
    Vault(Context context) { app=context.getApplicationContext(); }
    private SecretKey key() throws Exception {
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if(ks.containsAlias(ALIAS)) return (SecretKey)ks.getKey(ALIAS,null);
        KeyGenerator g=KeyGenerator.getInstance("AES","AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256).build());
        return g.generateKey();
    }
    List<Unit> read() throws Exception {
        return RoomOrder.arrange(decode(app.getSharedPreferences("private",0).getString("units",null)));
    }
    private List<Unit> decode(String value)throws Exception{
        List<Unit> out=new ArrayList<>();
        if(value==null)return out;
        byte[] data=decrypt(value,false);
        try(DataInputStream in=new DataInputStream(new ByteArrayInputStream(data))){
            while(in.available()>0)out.add(Unit.read(in));
            return out;
        }finally{Arrays.fill(data,(byte)0);}
    }
    // Never update this checkpoint on edits, account changes, or an empty cloud result.
    int ensureCheckpoint(int count)throws Exception{
        SharedPreferences backup=app.getSharedPreferences("precloud_v1",0);
        if(count>0&&!backup.contains("units")){
            String original=app.getSharedPreferences("private",0).getString("units",null);
            if(decode(original).size()!=count||!backup.edit().putString("units",original).commit())
                throw new IOException();
        }
        int saved=checkpoint().size();
        if(count>0&&saved==0)throw new IOException();
        return saved;
    }
    List<Unit> checkpoint()throws Exception{
        return decode(app.getSharedPreferences("precloud_v1",0).getString("units",null));
    }
    private static final byte[] SESSION="airdial.hommyn.v1".getBytes(StandardCharsets.UTF_8);
    private byte[] decrypt(String value,boolean session)throws Exception{
        byte[] bytes=Base64.decode(value,Base64.NO_WRAP);
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,bytes,0,12));
        if(session)c.updateAAD(SESSION);
        return c.doFinal(bytes,12,bytes.length-12);
    }
    private String encrypt(byte[] data,boolean session)throws Exception{
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE,key());
        if(session)c.updateAAD(SESSION);
        ByteArrayOutputStream bytes=new ByteArrayOutputStream();
        try{
            bytes.write(c.getIV());bytes.write(c.doFinal(data));
            return Base64.encodeToString(bytes.toByteArray(),Base64.NO_WRAP);
        }finally{Arrays.fill(data,(byte)0);}
    }
    private SharedPreferences account(){return app.getSharedPreferences("hommyn_v1",0);}
    String session()throws Exception{
        String encoded=account().getString("access",null);
        if(encoded==null)return "";
        byte[] token=decrypt(encoded,true);
        try{return new String(token,StandardCharsets.UTF_8);}
        finally{Arrays.fill(token,(byte)0);}
    }
    void session(String token)throws Exception{
        if(token.isEmpty())account().edit().remove("access").apply();
        else account().edit().putString("access",encrypt(token.getBytes(StandardCharsets.UTF_8),true)).apply();
    }
    void save(List<Unit> units) throws Exception {
        ByteArrayOutputStream bytes=new ByteArrayOutputStream();
        DataOutputStream out=new DataOutputStream(bytes);
        for(Unit u:units) {
            u.write(out);
        }
        String encrypted=encrypt(bytes.toByteArray(),false);
        app.getSharedPreferences("private",0).edit().putString("units",encrypted).apply();
    }
}
