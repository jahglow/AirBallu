package io.airdial.remote;

import android.app.AlertDialog;
import android.content.SharedPreferences;
import android.location.*;
import android.text.InputType;
import android.widget.*;
import java.util.*;

final class Place {
    static void edit(MainActivity owner,SharedPreferences prefs){
        LinearLayout form=owner.box(null,false);int d=owner.dp(18);form.setPadding(d,d,d,0);
        owner.text(form,"Введите город, улицу и дом или две координаты через пробел. Адрес получит системная служба поиска. Для координат поиск не нужен.",14,0xffb0bfd0);
        EditText text=new EditText(owner);text.setSingleLine(true);text.setHint("Город, улица, дом");
        text.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        text.setSaveEnabled(false);form.addView(text,-1,-2);
        new AlertDialog.Builder(owner).setTitle("Место для уличных показаний").setView(form)
            .setPositiveButton("Найти",(dlg,i)->{
                String query=text.getText().toString().trim();
                if(query.isEmpty()||query.length()>250){owner.toast("Укажите адрес или координаты");return;}
                owner.toast("Ищем место…");
                new Thread(()->locate(owner,prefs,query),"AirBallu-place").start();
            }).setNegativeButton("Отмена",null).show();
    }
    @SuppressWarnings("deprecation")
    private static void locate(MainActivity owner,SharedPreferences prefs,String query){
        List<Address> result=new ArrayList<>();
        try{
            if(query.matches("[-+0-9.]+[,\\s]+[-+0-9.]+")){
                String[] parts=query.split("[,\\s]+");
                Address a=new Address(Locale.ROOT);
                a.setLatitude(Double.parseDouble(parts[0]));a.setLongitude(Double.parseDouble(parts[1]));
                result.add(a);
            }else if(Geocoder.isPresent()){
                List<Address> found=new Geocoder(owner.getApplicationContext(),new Locale("ru")).getFromLocationName(query,4);
                if(found!=null)result.addAll(found);
            }
        }catch(Exception ignored){}
        result.removeIf(a->!a.hasLatitude()||!a.hasLongitude()||!Outdoor.valid(a.getLatitude(),a.getLongitude()));
        owner.runOnUiThread(()->{
            if(owner.isFinishing()||owner.isDestroyed())return;
            if(result.isEmpty()){owner.toast("Не удалось найти адрес. Введите широту и долготу, например 57.63 39.89");return;}
            String[] labels=new String[result.size()];
            for(int i=0;i<result.size();i++){
                Address a=result.get(i);
                labels[i]=(a.getAddressLine(0)==null?"":a.getAddressLine(0)+"\n")
                    +String.format(Locale.ROOT,"%.4f, %.4f",a.getLatitude(),a.getLongitude());
            }
            new AlertDialog.Builder(owner).setTitle("Выберите точку").setItems(labels,(dlg,index)->{
                Address a=result.get(index);
                prefs.edit().putFloat("lat",(float)a.getLatitude()).putFloat("lon",(float)a.getLongitude())
                    .putBoolean("outdoor",true).remove("attempt").remove("source").remove("sensor").apply();
                owner.locationChanged();
            }).setNegativeButton("Отмена",null).show();
        });
    }
}
