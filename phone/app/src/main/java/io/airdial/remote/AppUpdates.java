package io.airdial.remote;

import android.app.AlertDialog;
import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.provider.Settings;
import java.io.*;
import java.util.Arrays;
import java.util.concurrent.*;

/** Checks are opt-in and run only on a visible phone. No additional polling service. */
final class AppUpdates {
    private final MainActivity owner;
    private final SharedPreferences prefs;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private boolean visible,busy;
    private Runnable deferred;
    private File pending;

    AppUpdates(MainActivity owner){
        this.owner=owner;
        prefs=owner.getSharedPreferences("appUpdates",0);
    }
    void resume(){
        visible=true;
        if(pending!=null){
            File apk=pending;pending=null;
            if(owner.getPackageManager().canRequestPackageInstalls())install(apk);
            else{
                apk.delete();
                owner.toast(Ui.t("Установка не разрешена","Installation permission was declined"));
            }
        }else if(deferred!=null){
            Runnable callback=deferred;deferred=null;callback.run();
        }else if(prefs.getBoolean("daily",false)&&due(System.currentTimeMillis(),prefs.getLong("checked",0)))check(false);
    }
    static boolean due(long now,long last){return last<=0||last>now||now-last>=TimeUnit.DAYS.toMillis(1);}
    void pause(){visible=false;}
    void close(){visible=false;deferred=null;worker.shutdownNow();}
    private void complete(Runnable action){
        owner.runOnUiThread(()->{
            if(owner.isFinishing()||owner.isDestroyed()||worker.isShutdown())return;
            busy=false;
            if(visible)action.run();else deferred=action;
        });
    }
    private boolean open(Intent intent){
        try{owner.startActivity(intent);return true;}
        catch(ActivityNotFoundException|SecurityException e){
            owner.toast(Ui.t("Не удалось открыть приложение","No app available to open this"));
            return false;
        }
    }
    private void releases(){open(new Intent(Intent.ACTION_VIEW,Uri.parse(AppRelease.PAGE)));}
    void settings(){
        String daily=Ui.t("Раз в сутки при открытии","Once a day when opened");
        new AlertDialog.Builder(owner).setTitle("AirBallu "+BuildConfig.VERSION_NAME)
            .setMultiChoiceItems(new String[]{daily},new boolean[]{prefs.getBoolean("daily",false)},
                (d,i,on)->prefs.edit().putBoolean("daily",on).apply())
            .setPositiveButton(Ui.t("Проверить","Check now"),(d,i)->check(true))
            .setNeutralButton("GitHub",(d,i)->releases()).setNegativeButton(Ui.close(),null).show();
    }
    private void message(String text){
        new AlertDialog.Builder(owner).setTitle("AirBallu").setMessage(text)
            .setPositiveButton("GitHub",(d,i)->releases()).setNegativeButton(Ui.close(),null).show();
    }
    private void check(boolean manual){
        if(busy){if(manual)owner.toast(Ui.t("Обновление уже проверяется","Update check in progress"));return;}
        busy=true;
        if(manual)owner.toast(Ui.checking());
        prefs.edit().putLong("checked",System.currentTimeMillis()).apply();
        worker.execute(()->{
            try{
                AppRelease next=AppRelease.latest();
                complete(()->{
                    if(next==null){
                        if(manual)owner.toast(Ui.t("Установлена последняя версия","AirBallu is up to date"));
                        return;
                    }
                    String prompt=Ui.t("Загрузить обновление с GitHub? Установку подтвердите в Android.","Download this update from GitHub? Android will ask you to confirm installation.");
                    new AlertDialog.Builder(owner).setTitle("AirBallu "+next.version).setMessage(prompt)
                        .setPositiveButton(Ui.t("Загрузить","Download"),(d,i)->download(next))
                        .setNeutralButton("GitHub",(d,i)->releases())
                        .setNegativeButton(Ui.t("Позже","Later"),null).show();
                });
            }catch(Exception e){
                complete(()->{
                    if(manual)message(e instanceof FileNotFoundException?
                        Ui.t("Нет публичного выпуска. Для приватного репозитория откройте GitHub и войдите в аккаунт.",
                             "No public release. For a private repository, open GitHub and sign in."):
                        Ui.t("Не удалось проверить выпуск. Проверьте сеть или откройте GitHub.",
                             "Could not check the release. Check your connection or open GitHub."));
                });
            }
        });
    }
    static boolean matches(PackageInfo candidate,PackageInfo current,String expected){
        if(candidate==null||current==null||current.signingInfo==null||candidate.signingInfo==null||
            !current.packageName.equals(candidate.packageName)||!expected.equals(candidate.versionName)||
            candidate.getLongVersionCode()<=current.getLongVersionCode())return false;
        Signature[] installed=current.signingInfo.getApkContentsSigners();
        return installed!=null&&installed.length>0&&Arrays.equals(installed,candidate.signingInfo.getApkContentsSigners());
    }
    static boolean compatiblePairing(PackageInfo candidate,String required){
        if("phone".equals(required))return true;
        if(candidate==null||candidate.applicationInfo==null||candidate.applicationInfo.metaData==null)return false;
        String id=candidate.applicationInfo.metaData.getString("io.airdial.remote.PAIRING_ID");
        return required.startsWith("paired-v1-")&&required.equals(id);
    }
    private void download(AppRelease next){
        if(busy)return;
        busy=true;owner.toast(Ui.t("Загрузка и проверка APK…","Downloading and verifying APK…"));
        worker.execute(()->{
            try{
                File folder=owner.getCacheDir();
                File[] old=folder.listFiles((d,name)->name.matches("AirBallu-[0-9]+\\.apk"));
                if(old!=null)for(File file:old)if(file.lastModified()<System.currentTimeMillis()-86400000L)file.delete();
                File apk=File.createTempFile("AirBallu-",".apk",folder);
                try{
                    next.download(apk);
                    PackageManager pm=owner.getPackageManager();
                    PackageInfo current=pm.getPackageInfo(owner.getPackageName(),PackageManager.GET_SIGNING_CERTIFICATES);
                    PackageInfo candidate=pm.getPackageArchiveInfo(apk.getPath(),
                        PackageManager.GET_SIGNING_CERTIFICATES|PackageManager.GET_META_DATA);
                    if(!matches(candidate,current,next.version))throw new SecurityException();
                    if(!compatiblePairing(candidate,BuildConfig.PAIRING_ID)){
                        apk.delete();
                        complete(()->new AlertDialog.Builder(owner).setTitle("AirBallu")
                            .setMessage(Ui.t("Это обновление не подходит для ваших часов. Установка отменена, чтобы сохранить связь.",
                                             "This update cannot keep your watch connection. Installation was cancelled."))
                            .setPositiveButton(Ui.close(),null).show());
                        return;
                    }
                }catch(Exception e){apk.delete();throw e;}
                complete(()->install(apk));
            }catch(Exception e){
                complete(()->message(Ui.t("Не удалось загрузить или проверить APK. Установка отменена.",
                                          "Could not download or verify the APK. Installation cancelled.")));
            }
        });
    }
    private void install(File apk){
        if(!apk.isFile()){
            message(Ui.t("Обновление удалено из кэша. Загрузите его ещё раз.","Update cleared from cache. Please download it again."));
            return;
        }
        if(!owner.getPackageManager().canRequestPackageInstalls()){
            new AlertDialog.Builder(owner).setTitle(Ui.t("Разрешение Android","Android permission"))
                .setMessage(Ui.t("Для установки подтверждённого обновления разрешите AirBallu устанавливать приложения из этого источника.",
                                 "To install the verified update, allow AirBallu to install apps from this source."))
                .setPositiveButton(Ui.t("Настройки","Settings"),(d,i)->{
                    Intent settings=new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+owner.getPackageName()));
                    if(open(settings))pending=apk;
                    else apk.delete();
                }).setNegativeButton(Ui.cancel(),(d,i)->apk.delete()).setOnCancelListener(d->apk.delete()).show();
        }else if(!open(new Intent(Intent.ACTION_VIEW).setDataAndType(ApkProvider.uri(apk),ApkProvider.MIME)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)))apk.delete();
    }
}
