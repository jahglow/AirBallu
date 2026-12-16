package io.airdial.remote;

import java.io.*;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
final class Web {
    static String read(String url,int limit)throws IOException{
        HttpsURLConnection c=(HttpsURLConnection)new URL(url).openConnection();
        c.setConnectTimeout(3500);c.setReadTimeout(4500);c.setUseCaches(false);
        c.setInstanceFollowRedirects(false);
        try{
            int status=c.getResponseCode();
            if(status!=200)throw new IOException("HTTP "+status);
            try(InputStream in=c.getInputStream()){
                ByteArrayOutputStream data=new ByteArrayOutputStream();
                byte[] buf=new byte[4096];int n;
                while((n=in.read(buf))!=-1){
                    if(data.size()+n>limit)throw new IOException();
                    data.write(buf,0,n);
                }
                return data.toString("UTF-8");
            }
        }finally{c.disconnect();}
    }
}
