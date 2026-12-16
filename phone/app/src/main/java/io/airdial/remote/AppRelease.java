package io.airdial.remote;

import java.io.*;
import java.util.regex.*;
import java.security.*;
import javax.net.ssl.HttpsURLConnection;
import java.net.URL;
import org.json.*;

/** Public metadata only. Never share Hommyn credentials, device IDs or a GitHub access token. */
final class AppRelease {
    static final String REPO="jahglow/AirBallu";
    static final String PAGE="https://github.com/"+REPO+"/releases";
    static final int LIMIT=32*1024*1024;
    private static final Pattern HASH=Pattern.compile("(?im)^SHA-256\\s+\u0060?([a-f0-9]{64})\u0060?(?=\\s|$)");
    final String version,url,digest;
    final int size;
    private AppRelease(String version,String digest,int size){
        this.version=version;this.digest=digest;this.size=size;
        url=PAGE+"/download/v"+version+"/AirBallu-"+version+".apk";
    }
    static boolean newer(String candidate,String current){
        if(!candidate.matches("[0-9]{1,6}\\.[0-9]{1,6}\\.[0-9]{1,6}"))return false;
        String[] a=candidate.split("\\."),b=current.split("\\.");
        for(int i=0;i<3;i++){
            int cmp=Integer.compare(Integer.parseInt(a[i]),Integer.parseInt(b[i]));
            if(cmp!=0)return cmp>0;
        }
        return false;
    }
    static AppRelease parse(JSONObject meta,String current)throws JSONException,IOException{
        String tag=meta.getString("tag_name");
        if(meta.optBoolean("draft")||meta.optBoolean("prerelease")||!tag.startsWith("v")||!newer(tag.substring(1),current))return null;
        String version=tag.substring(1);
        JSONArray assets=meta.getJSONArray("assets");
        for(int i=0;i<assets.length();i++){
            JSONObject asset=assets.getJSONObject(i);
            if(!asset.getString("name").equals("AirBallu-"+version+".apk"))continue;
            long size=asset.getLong("size");
            String hash=null;
            if(!asset.isNull("digest")){
                String digest=asset.getString("digest");
                if(!digest.matches("sha256:[a-f0-9]{64}"))throw new IOException("Invalid asset digest");
                hash=digest.substring(7);
            }
            Matcher notes=HASH.matcher(meta.optString("body"));
            while(notes.find()){
                if(hash!=null&&!hash.equalsIgnoreCase(notes.group(1)))throw new IOException("Conflicting checksums");
                hash=notes.group(1);
            }
            if(hash==null)throw new IOException("Missing checksum");
            if(size<=0||size>LIMIT)throw new IOException("APK size");
            AppRelease result=new AppRelease(version,hash,(int)size);
            if(!result.url.equals(asset.getString("browser_download_url")))throw new IOException("Unexpected asset");
            return result;
        }
        throw new IOException("No APK for this version");
    }
    private static HttpsURLConnection connect(String url)throws IOException{
        HttpsURLConnection c=(HttpsURLConnection)new URL(url).openConnection();
        c.setRequestProperty("User-Agent","AirBallu");
        c.setConnectTimeout(7000);c.setReadTimeout(12000);
        c.setUseCaches(false);
        return c;
    }
    static AppRelease latest()throws IOException,JSONException{
        HttpsURLConnection c=connect("https://api.github.com/repos/"+REPO+"/releases/latest");
        c.setInstanceFollowRedirects(false);
        try{
            if(c.getResponseCode()==404)throw new FileNotFoundException();
            if(c.getResponseCode()!=200)throw new IOException("Release metadata");
            try(InputStream in=c.getInputStream();ByteArrayOutputStream body=new ByteArrayOutputStream()){
                byte[] buf=new byte[4096];int n;
                while((n=in.read(buf))!=-1){
                    if(Thread.currentThread().isInterrupted())throw new InterruptedIOException();
                    if(body.size()+n>262144)throw new IOException("Release metadata too large");
                    body.write(buf,0,n);
                }
                return parse(new JSONObject(body.toString("UTF-8")),BuildConfig.VERSION_NAME);
            }
        }finally{c.disconnect();}
    }
    void download(File file)throws Exception{
        HttpsURLConnection c=connect(url);
        try{
            if(c.getResponseCode()!=200)throw new IOException("Download failed");
            try(InputStream in=c.getInputStream();OutputStream out=new FileOutputStream(file)){copy(in,out);}
        }finally{c.disconnect();}
    }
    void copy(InputStream in,OutputStream out)throws Exception{
        MessageDigest sha=MessageDigest.getInstance("SHA-256");
        byte[] buffer=new byte[16384];
        int n,total=0;
        while((n=in.read(buffer))!=-1){
            total+=n;
            if(total>size||Thread.currentThread().isInterrupted())throw new IOException("Download interrupted");
            sha.update(buffer,0,n);out.write(buffer,0,n);
        }
        if(total!=size||!MessageDigest.isEqual(sha.digest(),Unit.hex(digest)))throw new IOException("Invalid APK");
    }
}
