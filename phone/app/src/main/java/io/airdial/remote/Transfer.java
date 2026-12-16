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
        new AlertDialog.Builder(owner).setTitle(Ui.t("Диагностика · без адресов и ключей","Diagnostics · no addresses or keys")).setView(scroll)
            .setPositiveButton(Ui.t("Сохранить TXT","Save TXT"),(d,i)->create(LOG,report.getBytes(StandardCharsets.UTF_8)))
            .setNeutralButton(Ui.t("Копировать","Copy"),(d,i)->{
                owner.getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("AirBallu",report));
                owner.toast(Ui.t("Отчёт скопирован","Report copied"));
            }).setNegativeButton(Ui.close(),null).show();
    }
    private void create(int code,byte[] data){
        if(pending!=null){owner.toast(Ui.t("Завершите сохранение","Finish saving first"));return;}
        pending=data;
        try{
            Intent file=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType(code==LOG?"text/plain":"application/octet-stream")
                .putExtra(Intent.EXTRA_TITLE,code==LOG?"AirBallu-diagnostic.txt":"AirBallu-rooms.airbackup");
            owner.startActivityForResult(file,code);
        }catch(ActivityNotFoundException e){pending=null;owner.toast(Ui.installFiles());}
    }
    void restore(){
        try{
            owner.startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),LOAD);
        }catch(ActivityNotFoundException e){owner.toast(Ui.installFiles());}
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
        try{owner.startActivity(Intent.createChooser(intent,Ui.t("Передать устройства · пароль сообщите отдельно","Share devices · send the password separately")));}
        catch(ActivityNotFoundException e){owner.toast(Ui.t("Нет приложения для отправки. Сохраните копию в файл.","No sharing app found. Save a backup file."));}
    }
    void paste(){
        EditText link=new EditText(owner);
        link.setHint("airdial://rooms/v1#…");
        link.setSingleLine(true);link.setSaveEnabled(false);
        link.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        link.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_URI|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        AlertDialog d=new AlertDialog.Builder(owner).setTitle(Ui.t("Получить устройства","Receive devices")).setView(link)
            .setPositiveButton(Ui.t("Далее","Next"),(dialog,i)->receive(link.getText().toString().trim()))
            .setNegativeButton(Ui.cancel(),null).create();
        d.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        d.show();
    }
    void receive(String link){
        try{password(null,Backup.unpack(link),false);}
        catch(IllegalArgumentException ex){owner.toast(Ui.t("Нужна полная ссылка AirBallu на набор устройств","A full AirBallu device link is required"));}
    }
    void password(Uri from){password(from,null,false);}
    private void password(Uri from,byte[] encrypted,boolean sharing){
        boolean saving=from==null&&encrypted==null;
        if(working){owner.toast(Ui.t("Дождитесь завершения операции","Wait for the operation to finish"));return;}
        LinearLayout body=owner.box(null,false);body.setPadding(owner.dp(20),owner.dp(12),owner.dp(20),owner.dp(4));
        owner.text(body,sharing?Ui.t("Все комнаты и ключи Hommyn будут зашифрованы. Сообщите длинный пароль отдельно. Автоматика, адрес и история останутся на этом телефоне.","Room names and Hommyn keys will be encrypted. Share a strong password separately. Automation, location and history stay on this phone."):saving?Ui.t("Копия содержит доступ к устройствам. Придумайте длинный пароль от 8 символов и сохраните его отдельно. Не отправляйте файл и пароль в чат.","The backup gives access to your devices. Use a strong password of at least eight characters and keep it separate. Do not send the file and password in chat."):Ui.t("Введите пароль от копии. Уже добавленные устройства останутся без изменений.","Enter the backup password. Existing devices will remain unchanged."),15,0xffb0bfd0);
        EditText pass=secret(body,Ui.t("Пароль копии","Backup password"));
        EditText confirm=saving?secret(body,Ui.t("Повторите пароль","Repeat password")):null;
        AlertDialog d=new AlertDialog.Builder(owner).setTitle(sharing?Ui.t("Передать устройства","Share devices"):saving?Ui.t("Резервная копия комнат","Room backup"):Ui.t("Восстановление комнат","Restore rooms")).setView(body)
            .setPositiveButton(sharing?Ui.t("Поделиться","Share"):saving?Ui.save():Ui.restore(),null).setNegativeButton(Ui.cancel(),null).create();
        d.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        d.show();
        d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v->{
            if(pass.length()<8){pass.setError(Ui.t("Не менее 8 символов","At least 8 characters"));return;}
            if(confirm!=null&&!android.text.TextUtils.equals(pass.getText(),confirm.getText())){
                confirm.setError(Ui.t("Пароли не совпадают","Passwords do not match"));return;}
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
                }catch(Exception error){done(()->owner.toast(saving?Ui.t("Не удалось создать копию","Could not create backup"):Ui.t("Проверьте копию и пароль","Check backup and password")));}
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
        if(file==null){owner.toast(Ui.t("Повторите сохранение файла","Try saving the file again"));return;}
        working=true;
        new Thread(()->{
            try{
                try(OutputStream out=owner.getContentResolver().openOutputStream(uri,"wt")){
                    if(out==null)throw new IOException();out.write(file);
                }
                done(()->owner.toast(request==SAVE?Ui.t("Зашифрованная копия сохранена","Encrypted backup saved"):Ui.t("Отчёт сохранён","Report saved")));
            }catch(Exception e){done(()->owner.toast(Ui.t("Не удалось записать файл","Could not write file")));}
        },"AirBallu-file").start();
    }
}
