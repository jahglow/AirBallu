package io.airdial.remote;

import android.app.Application;
import android.app.LocaleManager;
import android.content.res.Configuration;
import android.content.res.Resources;
import android.os.Build;
import android.os.LocaleList;

/** Use the device's first language, even if Android resolves our resources to a secondary one. */
public final class AirBalluApp extends Application {
    @Override public void onCreate(){
        super.onCreate();
        syncLanguage();
    }
    @Override public void onConfigurationChanged(Configuration config){
        super.onConfigurationChanged(config);
        syncLanguage();
    }
    void syncLanguage(){
        LocaleList system=null;
        if(Build.VERSION.SDK_INT>=33){
            LocaleManager manager=getSystemService(LocaleManager.class);
            if(manager!=null)system=manager.getSystemLocales();
        }
        if(system==null||system.isEmpty())system=Resources.getSystem().getConfiguration().getLocales();
        Ui.useSystemLanguage(system.isEmpty()?null:system.get(0));
    }
}
