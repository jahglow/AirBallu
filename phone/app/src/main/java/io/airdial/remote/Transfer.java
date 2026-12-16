package io.airdial.remote;

import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.Build;
import android.text.InputType;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

/** User-initiated storage through the Android document picker. Credentials never enter the report. */
final class Transfer {
    private final MainActivity owner;
    private static final int LOG=71, SAVE=72, LOAD=73;
    private byte[] pending;
    private boolean working;
    Transfer(MainActivity activity){owner=activity;}
    void report(){
        String report=Trace.report(Build.VERSION.SDK_INT,BuildConfig.VERSION_CODE,owner.rooms().size())
            +new BackgroundLog(owner).report();
        report(report);
    }
    void report(String report){
        TextView text=new TextView(owner);text.setText(report);text.setTextSize(13);text.setTextIsSelectable(true);
        text.setPadding(owner.dp(18),owner.dp(8),owner.dp(18),owner.dp(8));
        ScrollView scroll=new ScrollView(owner);scroll.addView(text);
        new AlertDialog.Builder(owner).setTitle("Диагностика · без адресов и ключей").setView(scroll)
            .setPositiveButton("Сохранить TXT",(d,i)->create(LOG,report.getBytes(StandardCharsets.UTF_8)))
            .setNeutralButton("Копировать",(d,i)->{
                owner.getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("AirBallu",report));
                owner.toast("Отчёт скопирован");
            }).setNegativeButton("Закрыть",null).show();
    }
    private void create(int code,byte[] data){
        if(pending!=null){owner.toast("Завершите сохранение");return;}
        pending=data;
        try{
            Intent file=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType(code==LOG?"text/plain":"application/octet-stream")
                .putExtra(Intent.EXTRA_TITLE,code==LOG?"AirBallu-diagnostic.txt":"AirBallu-rooms.airbackup");
            owner.startActivityForResult(file,code);
        }catch(ActivityNotFoundException e){pending=null;owner.toast("Установите приложение Файлы");}
    }
    void restore(){
        try{
            owner.startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),LOAD);
        }catch(ActivityNotFoundException e){owner.toast("Установите приложение Файлы");}
    }
    private EditText secret(LinearLayout body,String hint) {
        EditText edit=new EditText(owner);edit.setSingleLine(true);edit.setHint(hint);
        edit.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        edit.setSaveEnabled(false);edit.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        body.addView(edit,-1,-2);return edit;
    }
    void share(){ password(null,null,true); }
    private void send(byte[] data){
        Intent intent=new Intent(Intent.ACTION_SEND).setType("text/plain")
                .putExtra(Intent.EXTRA_TEXT,Backup.link(data));
        try{owner.startActivity(Intent.createChooser(intent,"Передать устройства · пароль сообщите отдельно"));}
        catch(ActivityNotFoundException e){owner.toast("Нет приложения для отправки. Сохраните копию в файл.");}
    }
    void paste(){
        EditText link=new EditText(owner);
        link.setHint("airdial://rooms/v1#…");
        link.setSingleLine(true);link.setSaveEnabled(false);
        link.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        link.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_URI|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        AlertDialog d=new AlertDialog.Builder(owner).setTitle("Получить устройства").setView(link)
            .setPositiveButton("Далее",(dialog,i)->receive(link.getText().toString().trim()))
            .setNegativeButton("Отмена",null).create();
        d.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        d.show();
    }
    void receive(String link){
        try{password(null,Backup.unpack(link),false);}
        catch(IllegalArgumentException ex){owner.toast("Нужна полная ссылка AirBallu на набор устройств");}
    }
    void password(Uri from){password(from,null,false);}
    private void password(Uri from,byte[] encrypted,boolean sharing){
        boolean saving=from==null&&encrypted==null;
        if(working){owner.toast("Дождитесь завершения операции");return;}
        LinearLayout body=owner.box(null,false);body.setPadding(owner.dp(20),owner.dp(12),owner.dp(20),owner.dp(4));
        owner.text(body,sharing?"Все комнаты и ключи Hommyn будут зашифрованы. Сообщите длинный пароль отдельно. Автоматика, адрес и история останутся на этом телефоне.":saving?"Копия содержит доступ к устройствам. Придумайте длинный пароль от 8 символов и сохраните его отдельно. Не отправляйте файл и пароль в чат.":"Введите пароль от копии. Уже добавленные устройства останутся без изменений.",15,0xffb0bfd0);
        EditText pass=secret(body,"Пароль копии");
        EditText confirm=saving?secret(body,"Повторите пароль"):null;
        AlertDialog d=new AlertDialog.Builder(owner).setTitle(sharing?"Передать устройства":saving?"Резервная копия комнат":"Восстановление комнат").setView(body)
            .setPositiveButton(sharing?"Поделиться":saving?"Сохранить":"Восстановить",null).setNegativeButton("Отмена",null).create();
        d.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        d.show();
        d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v->{
            if(pass.length()<8){pass.setError("Не менее 8 символов");return;}
            if(confirm!=null&&!android.text.TextUtils.equals(pass.getText(),confirm.getText())){
                confirm.setError("Пароли не совпадают");return;}
            char[] chars=new char[pass.length()];pass.getText().getChars(0,chars.length,chars,0);
            pass.setText("");if(confirm!=null)confirm.setText("");d.dismiss();
            List<Unit> rooms=owner.rooms();working=true;
            new Thread(()->{
                try{
                    if(saving){
                        byte[] data=Backup.encode(rooms,chars);
                        done(()->{if(sharing)send(data);else create(SAVE,data);});
                    }else{
                        List<Unit> incoming=Backup.decode(encrypted==null?read(from):encrypted,chars);
                        done(()->owner.restore(incoming));
                    }
                }catch(Exception error){done(()->owner.toast(saving?"Не удалось создать копию":"Проверьте копию и пароль"));}
                finally{Arrays.fill(chars,'\0');}
            },"AirBallu-backup").start();
        });
    }
    private void done(Runnable result){
        owner.runOnUiThread(()->{working=false;if(!owner.isDestroyed()&&!owner.isFinishing())result.run();});
    }
    private byte[] read(Uri uri)throws IOException{
        ByteArrayOutputStream result=new ByteArrayOutputStream();
        try(InputStream in=owner.getContentResolver().openInputStream(uri)){
            if(in==null)throw new IOException();
            byte[] buf=new byte[512];int n;
            while((n=in.read(buf))!=-1){
                if(result.size()+n>Backup.MAX_BYTES)throw new IOException();
                result.write(buf,0,n);
            }
        }
        return result.toByteArray();
    }
    void result(int request,int code,Intent data){
        if(request!=SAVE&&request!=LOAD&&request!=LOG)return;
        byte[] file=pending;pending=null;
        if(code!=Activity.RESULT_OK||data==null||data.getData()==null)return;
        Uri uri=data.getData();
        if(request==LOAD){password(uri);return;}
        if(file==null){owner.toast("Повторите сохранение файла");return;}
        working=true;
        new Thread(()->{
            try{
                try(OutputStream out=owner.getContentResolver().openOutputStream(uri,"wt")){
                    if(out==null)throw new IOException();out.write(file);
                }
                done(()->owner.toast(request==SAVE?"Зашифрованная копия сохранена":"Отчёт сохранён"));
            }catch(Exception e){done(()->owner.toast("Не удалось записать файл"));}
        },"AirBallu-file").start();
    }
}
