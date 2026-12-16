package io.airdial.remote;

import android.app.*;
import android.content.*;
import android.net.Uri;
import java.io.*;
import java.net.URL;
import java.security.*;
import java.util.zip.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

/** Stable release catalog for ASP-200S. No arbitrary URLs, device writes or auto-installation. */
final class Firmware {
    static final String CDN="https://firmware.cdn.rusklimat.ru/";
    private static final String STABLE=CDN+"stable/rusclimate/59/0/";
    static final String SHA121="87ea0b8399a21b51249e4fb3337c32e392f58730061fc4434370b6756528b2fe";
    static final String IMAGE121="6a7f7ecf0401bc3ce6819163f261251738ceed07724f8c480ac8ffd26a5213aa";
    static final int EXPORT=4271;
    final String version,path,etag;
    final int size;
    private static int number(String value){
        if(!value.matches("[0-9]{1,3}\\.[0-9]{1,3}(\\.[0-9]{1,3})?"))return -1;
        String[] parts=value.split("\\.");
        return 1000000*Integer.parseInt(parts[0])+1000*Integer.parseInt(parts[1])+
            (parts.length==3?Integer.parseInt(parts[2]):0);
    }
    private Firmware(JSONObject item)throws Exception{
        version=item.getString("version");path=item.getString("path");
        etag=item.getString("etag");size=item.getInt("size");
        if(number(version)<0||!path.equals(STABLE+version+".zip")||
            !etag.matches("[0-9a-f]{32}")||size<1||size>8388608)throw new IOException();
    }
    static Firmware latest(String data)throws Exception{
        JSONArray list=new JSONObject(data).getJSONArray("stable");
        Firmware best=null;
        for(int i=0;i<list.length();i++){
            JSONObject row=list.getJSONObject(i);
            if(!row.optString("path").startsWith(STABLE))continue;
            Firmware next=new Firmware(row);
            if(best==null||number(next.version)>number(best.version))best=next;
        }
        if(best==null)throw new IOException();
        return best;
    }
    String info(String current){
        int installed=number(current),available=number(version);
        String msg=installed<0?Ui.t("Установленная версия неизвестна","Installed version unknown"):installed==available?Ui.t("Версия актуальна","Up to date"):
            installed>available?Ui.t("На приборе более новая версия","A newer version is installed"):Ui.t("Доступно обновление","Update available");
        return msg+Ui.t("\n\nНа бризере  ·  ","\n\nBreezer  ·  ")+(installed<0?"—":current)+Ui.t("\nВ каталоге  ·  ","\nCatalog  ·  ")+version+
            Ui.t("\n\n«Состав» скачает и проверит официальный архив. Прибор продолжит работать без изменений.","\n\nDetails downloads and verifies the official archive. The device keeps running unchanged.");
    }
    EspImage verify(InputStream in,File file)throws Exception{
        MessageDigest md5=MessageDigest.getInstance("MD5"); // Vendor's published ETag, not an authenticity signature.
        MessageDigest sha=MessageDigest.getInstance("SHA-256");
        byte[] buf=new byte[32768];
        int total=0,n;
        try(OutputStream out=new FileOutputStream(file)){
            while((n=in.read(buf))!=-1){
                if(n>size-total)throw new IOException();
                md5.update(buf,0,n);sha.update(buf,0,n);total+=n;out.write(buf,0,n);
            }
        }
        if(total!=size||!etag.equals(CloudWire.hex(md5.digest(),0))||
            ("1.21.0".equals(version)&&!SHA121.equals(CloudWire.hex(sha.digest(),0))))throw new IOException();
        try(ZipInputStream zip=new ZipInputStream(new FileInputStream(file))){
            ZipEntry entry=zip.getNextEntry();
            if(entry==null||!"10000.bin".equals(entry.getName()))throw new IOException();
            EspImage image=new EspImage(zip);
            if(zip.getNextEntry()!=null||("1.21.0".equals(version)&&!IMAGE121.equals(image.sha256)))
                throw new IOException();
            return image;
        }
    }
    static void show(MainActivity owner,Channel channel){
        if(channel.unit.ac())return;
        String current=channel.route().version();
        String title=channel.unit.name+" · ASP-200S";
        owner.toast(Ui.t("Проверяем каталог прошивок","Checking firmware catalog"));
        new Thread(()->{
            try{
                Firmware f=latest(Web.read(CDN+"rusclimate/59/slots/latest.json",65536));
                owner.runOnUiThread(()->{
                    if(owner.isFinishing()||owner.isDestroyed()||!owner.hasWindowFocus()&&!owner.isDialVisible())return;
                    new AlertDialog.Builder(owner).setTitle(title).setMessage(f.info(current))
                        .setNegativeButton(Ui.close(),null)
                        .setNeutralButton(Ui.t("Сохранить ZIP","Save ZIP"),(d,i)->owner.exportFirmware(f))
                        .setPositiveButton(Ui.t("Состав","Details"),(d,i)->f.fetch(owner.getApplicationContext(),null,owner)).show();
                });
            }catch(Exception e){notify(owner.getApplicationContext(),Ui.t("Каталог прошивок недоступен. Повторите позже.","Firmware catalog unavailable. Try again later."));}
        },"AirBallu catalog").start();
    }
    private static void notify(Context app,String text){
        new android.os.Handler(android.os.Looper.getMainLooper()).post(()->
            android.widget.Toast.makeText(app,text,android.widget.Toast.LENGTH_LONG).show());
    }
    void download(Context context,Uri dest){fetch(context.getApplicationContext(),dest,null);}
    private void inspect(MainActivity owner,EspImage image){
        if(owner.isFinishing()||owner.isDestroyed()||!owner.isDialVisible())return;
        String sound=IMAGE121.equals(image.sha256)?
            Ui.t("\n\nЗвук\nВ программе четыре пути к MP3. В обработчике мелодий значения 0 и 1 останавливают воспроизведение. Самих MP3 в архиве отдельными файлами нет.","\n\nAudio\nThis build references four MP3 files. Melody values 0 and 1 stop playback. The archive has no separate MP3 files."):"";
        new AlertDialog.Builder(owner).setTitle(Ui.t("Состав · ","Details · ")+version).setMessage(image.describe()+sound+
            Ui.t("\n\nАрхив содержит программу ESP32. Установка из AirBallu пока недоступна.","\n\nThe archive contains ESP32 firmware. AirBallu cannot install it yet."))
            .setNegativeButton(Ui.close(),null).setPositiveButton("Hommyn",(d,i)->owner.openHommyn()).show();
    }
    private void fetch(Context app,Uri dest,MainActivity owner){
        if(owner!=null)owner.toast(Ui.t("Проверяем образ прошивки…","Checking firmware image…"));
        new Thread(()->{
            File tmp=null;
            HttpsURLConnection http=null;
            try{
                tmp=File.createTempFile("stable-",".zip",app.getCacheDir());
                http=(HttpsURLConnection)new URL(path).openConnection();
                http.setInstanceFollowRedirects(false);http.setUseCaches(false);
                http.setConnectTimeout(6000);http.setReadTimeout(15000);
                if(http.getResponseCode()!=200)throw new IOException();
                EspImage image;
                try(InputStream in=http.getInputStream()){image=verify(in,tmp);}
                if(owner!=null){
                    owner.runOnUiThread(()->inspect(owner,image));
                    return;
                }
                try(InputStream in=new FileInputStream(tmp);OutputStream out=app.getContentResolver().openOutputStream(dest,"wt")){
                    byte[] buf=new byte[32768];int n;
                    while((n=in.read(buf))!=-1)out.write(buf,0,n);
                }
                notify(app,Ui.t("Архив ","Archive ")+version+Ui.t(" проверен и сохранён"," verified and saved"));
            }catch(Exception failed){notify(app,owner!=null?Ui.t("Не удалось подтвердить формат и целостность образа","Could not verify image format and integrity"):Ui.t("Не удалось проверить или сохранить архив","Could not verify or save archive"));}
            finally{if(http!=null)http.disconnect();if(tmp!=null&&!tmp.delete())tmp.deleteOnExit();}
        },"AirBallu firmware").start();
    }
}
