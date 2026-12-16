package io.airdial.remote;

import android.app.AlertDialog;
import android.widget.*;
import android.os.Build;
import android.os.LocaleList;
import java.util.*;
import java.util.concurrent.*;

/** Only an explicit import may merge the separately fetched list with local grants. */
final class CloudAccount {
    private final MainActivity owner;
    private final Vault vault;
    private final SettingsView.Model model;
    private final HommynClient client;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private HommynClient.Auth challenge,linkChallenge;
    private volatile int generation;
    private String token="",report="";
    private boolean closed,attempted;
    private List<Unit> serverRooms=Collections.emptyList();
    void names(){
        if(closed||model.busy||!model.loggedIn||model.serverOnly)return;
        List<HommynClient.Device> preview=model.devices;
        List<Unit> rooms=owner.rooms();
        ScrollView scroll=new ScrollView(owner);
        LinearLayout form=owner.box(scroll,false);
        form.setPadding(owner.dp(22),owner.dp(10),owner.dp(22),owner.dp(8));
        owner.text(form,Ui.t("Одинаковые приборы в AirBallu и Hommyn получат локальные названия. Изменения будут видны и на других телефонах.","Matching devices in Hommyn will use their local AirBallu names. Other phones will also see these changes."),15,0xffbbcadb);
        CheckBox room=new CheckBox(owner),name=new CheckBox(owner);
        room.setText(Ui.rooms());name.setText(Ui.t("Названия приборов","Device names"));
        form.addView(room);form.addView(name);
        boolean changeRooms=false,changeNames=false;
        for(HommynClient.Device d:preview){
            changeRooms|=d.change(true,false);changeNames|=d.change(false,true);
        }
        room.setEnabled(changeRooms);name.setEnabled(changeNames);
        room.setChecked(changeRooms);name.setChecked(!changeRooms&&changeNames);
        TextView list=owner.text(form,"",15,0xffeff5ff);
        AlertDialog dialog=new AlertDialog.Builder(owner).setTitle(Ui.hommynNames()).setView(scroll)
            .setNegativeButton(Ui.cancel(),null).setPositiveButton(Ui.t("Применить","Apply"),(d,i)->{
                if(!closed&&!model.busy&&model.loggedIn&&preview==model.devices&&rooms.equals(owner.rooms()))
                    applyNames(rooms,preview,room.isChecked(),name.isChecked());
            }).create();
        Runnable update=()->{
            StringBuilder buf=new StringBuilder();
            for(HommynClient.Device d:preview)if(d.change(room.isChecked(),name.isChecked())){
                buf.append(d.type==Unit.AC?Ui.ac():Ui.breezer());
                if(!d.location.isEmpty())buf.append(" · ").append(d.location);
                if(d.change(room.isChecked(),false))buf.append(Ui.t("\nКомната   ","\nRoom   ")).append(d.room.isEmpty()?"—":d.room).append(" → ").append(d.target);
                if(d.change(false,name.isChecked()))buf.append(Ui.t("\nПрибор   ","\nDevice   ")).append(d.name.isEmpty()?"—":d.name).append(" → ").append(d.target);
                buf.append("\n\n");
            }
            list.setText(buf.length()>0?buf.toString().trim():Ui.t("Нет доступных изменений. Проверьте совпадения и права владельца.","Nothing to update. Check matches and owner permissions."));
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(buf.length()>0);
        };
        room.setOnCheckedChangeListener((b,v)->update.run());name.setOnCheckedChangeListener((b,v)->update.run());
        dialog.show();update.run();
    }
    private void applyNames(List<Unit> rooms,List<HommynClient.Device> preview,boolean room,boolean name){
        if(!room&&!name)return;
        final String access=token;
        launch(HommynClient.Step.RENAME,id->{
            HommynClient.Result result=client.rename(access,rooms,preview,room,name);
            return ()->{
                if(!rooms.equals(owner.rooms())){refresh();return;}
                setDevices(result.devices);
                model.status=result.summary();
                report="AirBallu cloud / RENAME / "+result.confirmed+" / "+result.wanted;
                if(result.failure!=null){model.error=result.failure.explain();report+=" / "+result.failure.report();}
                owner.toast(model.status);owner.redrawAccount();
            };
        });
    }
    private void setDevices(List<HommynClient.Device> devices){
        model.devices=devices;model.loaded=true;model.matched=0;
        for(HommynClient.Device d:devices)if(d.matched)model.matched++;
    }
    void importDevices(){
        if(model.busy||!model.loggedIn||!model.serverOnly||serverRooms.isEmpty())return;
        new android.app.AlertDialog.Builder(owner).setTitle(Ui.t("Добавить устройства в AirBallu?","Add devices to AirBallu?"))
            .setMessage(Ui.t("Сохраним только новые приборы на этом телефоне. Ключи и названия имеющихся комнат останутся прежними.","Only new devices will be saved on this phone. Existing room names and keys will be kept."))
            .setNegativeButton(Ui.cancel(),null).setPositiveButton(Ui.add(),(d,i)->{
                if(!closed&&!model.busy&&model.loggedIn&&model.serverOnly)owner.restore(serverRooms);
            }).show();
    }

    static HommynClient client(MainActivity owner){
        LocaleList system=owner.getResources().getConfiguration().getLocales();
        List<String> locales=new ArrayList<>();
        for(int i=0;i<system.size();i++)locales.add(system.get(i).toString());
        return new HommynClient(new HommynClient.Https(),HommynClient.client(
            Build.VERSION.RELEASE,Build.BRAND,Build.MODEL,locales));
    }
    CloudAccount(MainActivity owner,Vault vault,SettingsView.Model model,HommynClient client){
        this.owner=owner;this.vault=vault;this.model=model;this.client=client;
        try{
            token=vault.session();
            model.loggedIn=token!=null&&!token.isEmpty();
        }catch(Exception e){model.error=Ui.t("Не удалось открыть сессию. Войдите снова.","Could not open your session. Sign in again.");report="SESSION_READ";}
    }
    String report(){return report.isEmpty()?Ui.t("AirBallu cloud / запросов пока не было","AirBallu cloud / no requests yet"):report;}
    void opened(){
        if(model.loggedIn&&!attempted&&!model.busy)refresh();
    }
    void close(){closed=true;generation++;linkChallenge=null;worker.shutdownNow();challenge=null;token="";}
    boolean back(){
        if(!model.methods&&challenge==null&&!model.password&&(model.loggedIn||!model.busy))return false;
        generation++;model.busy=false;
        if(model.methods){
            if(linkChallenge!=null){linkChallenge=null;model.verifyingLink=false;}
            else if(!model.linking.isEmpty()){model.linking="";model.destination="";}
            else{model.methods=false;model.profile=null;}
        }else if(challenge!=null){challenge=null;model.challenge="";}
        else model.password=false;
        model.error=model.status="";owner.redrawAccount();return true;
    }
    void password(boolean on,String login){
        if(model.busy||model.loggedIn||challenge!=null)return;
        model.login=login;model.password=on;model.error="";owner.redrawAccount();
    }
    void methods(){
        if(!model.loggedIn||model.busy||!model.linking.isEmpty())return;
        model.methods=true;model.profile=null;
        String access=token;
        launch(HommynClient.Step.PROFILE,id->{
            HommynClient.Profile p=client.profile(access);
            return ()->{model.profile=p;owner.redrawAccount();};
        });
    }
    void prepare(String type){
        if(!model.methods||model.busy||model.profile==null||!model.linking.isEmpty())return;
        if("email".equals(type)?!model.profile.email.isEmpty():!model.profile.phone.isEmpty())return;
        model.linking=type;model.destination=model.status=model.error="";owner.redrawAccount();
    }
    void link(String input,String answer){
        if(!model.methods||!model.loggedIn||model.busy||model.linking.isEmpty())return;
        HommynClient.Auth prior=linkChallenge;
        String contact=HommynClient.contact(input);
        if(prior==null&&(contact.isEmpty()||contact.contains("@")!=model.linking.equals("email"))){
            owner.toast(model.linking.equals("email")?Ui.t("Введите адрес почты","Enter your email"):Ui.t("Введите телефон с кодом страны","Enter your phone number with country code"));return;
        }
        if(prior!=null&&answer.trim().isEmpty()){owner.toast(Ui.t("Введите код подтверждения","Enter verification code"));return;}
        String access=token;
        model.destination=contact;
        launch(prior==null?HommynClient.Step.LINK:HommynClient.Step.LINK_CONFIRM,id->{
            if(prior==null){
                HommynClient.Auth pending=client.link(contact,access);
                return ()->{linkChallenge=pending;model.verifyingLink=true;owner.redrawAccount();};
            }else{
                client.confirmLink(prior,answer.trim(),access);
                return ()->{
                    linkChallenge=null;model.verifyingLink=false;model.linking=model.destination="";
                    owner.toast(Ui.t("Hommyn принял код. Проверьте контакт в профиле.","Hommyn accepted the code. Check your profile."));
                    methods();
                };
            }
        });
    }
    void reset(){
        if(model.busy)return;
        challenge=null;model.challenge="";model.error="";model.status="";model.login="";
        owner.redrawAccount();
    }
    private void connection(){
        Bridge b=Bridge.running;
        if(b!=null)b.account(model.loggedIn);
    }
    void logout(){
        if(model.busy)return;
        try{vault.session("");}
        catch(Exception e){model.error=Ui.t("Не удалось удалить сессию.","Could not clear the session.");report="SESSION_CLEAR";owner.redrawAccount();return;}
        token="";report="";model.loggedIn=false;connection();clearList();reset();
    }
    private void clearList(){
        model.profile=null;model.methods=model.verifyingLink=model.password=false;
        linkChallenge=null;model.linking=model.destination="";
        serverRooms=Collections.emptyList();model.serverOnly=false;model.eligible=0;
        model.loaded=false;model.devices=Collections.emptyList();model.matched=0;
    }
    void roomsChanged(){
        if(model.loggedIn){clearList();attempted=false;}
    }
    // Build the UI callback off the main thread. Only the current request may apply it.
    private interface Request { Runnable run(int id) throws HommynClient.Problem; }
    private void launch(HommynClient.Step step,Request request){
        if(closed||model.busy)return;
        int id=++generation;
        attempted=true;model.busy=true;model.error="";model.status="";owner.redrawAccount();
        worker.execute(()->{
            if(id!=generation)return;
            try{reply(id,request.run(id));}
            catch(HommynClient.Problem p){fail(id,p);}
            catch(RuntimeException e){fail(id,new HommynClient.Problem(step,0,"CLIENT"));}
        });
    }
    private void reply(int id,Runnable task){
        owner.runOnUiThread(()->{
            if(id!=generation||closed||owner.isDestroyed()||owner.isFinishing())return;
            model.busy=false;task.run();
        });
    }
    private void fail(int id,HommynClient.Problem p){
        reply(id,()->{
            report=p.report();
            if(p.expired()){
                try{vault.session("");}catch(Exception ignored){}
                token="";model.loggedIn=false;connection();clearList();
            }
            if(p.step==HommynClient.Step.VERIFY&&p.status!=0){
                challenge=null;model.challenge="";
            }
            model.error=p.explain();owner.redrawAccount();
        });
    }
    void login(String login,String answer){
        if(closed||model.busy||model.loggedIn||model.saved>0&&model.backup<0)return;
        HommynClient.Auth prior=challenge;
        if(prior!=null&&answer.trim().isEmpty()){owner.toast(Ui.t("Заполните поле подтверждения","Complete the verification field"));return;}
        model.login=login;
        launch(prior==null?HommynClient.Step.START:HommynClient.Step.VERIFY,id->{
            HommynClient.Auth next=prior==null?client.start(login):prior;
            // Never send a password as a one-time code or reuse it on a second challenge.
            if(id==generation&&!Thread.currentThread().isInterrupted()&&(prior!=null||("PASSWORD_VERIFIER".equals(next.challenge)&&!answer.isEmpty())))
                next=client.confirm(next,"PASSWORD_VERIFIER".equals(next.challenge)?answer:answer.trim());
            HommynClient.Auth result=next;
            return ()->authenticated(result);
        });
    }
    private void authenticated(HommynClient.Auth result){
        model.challenge=result.challenge;
        if(!result.token.isEmpty()){
            challenge=null;model.password=false;model.loggedIn=true;model.login="";token=result.token;
            try{vault.session(token);}
            catch(Exception failed){owner.toast(Ui.t("Не удалось сохранить вход. Сессия действует до закрытия приложения.","Sign-in could not be saved. Your session will end when the app closes."));}
            connection();refresh();
        }else{
            challenge=result;
            model.status="PASSWORD_VERIFIER".equals(model.challenge)?Ui.t("Введите пароль Hommyn.","Enter your Hommyn password."):
                "SMS_CODE".equals(model.challenge)?Ui.t("Введите код из СМС.","Enter the SMS code."):Ui.t("Введите код из письма Hommyn.","Enter the code from your Hommyn email.");
            owner.redrawAccount();
        }
    }
    void refresh(){refresh(false);}
    void refresh(boolean only){
        if(closed||model.busy||!model.loggedIn)return;
        final List<Unit> rooms=only?Collections.emptyList():owner.rooms();
        final String access=token;
        launch(HommynClient.Step.LIST,id->{
            List<Unit> incoming=only?new ArrayList<>():null;
            List<HommynClient.Device> devices=client.list(access,rooms,incoming);
            return ()->{
                if(!only&&!rooms.equals(owner.rooms())){refresh();return;}
                model.serverOnly=only;
                serverRooms=only?RoomOrder.arrange(incoming):Collections.emptyList();
                model.eligible=serverRooms.size();
                setDevices(devices);
                report="AirBallu cloud v1 / "+BuildConfig.VERSION_NAME+" / LIST OK / total "+devices.size()+
                    " / matched "+model.matched+" / local "+rooms.size()+" / serverOnly "+only+" / eligible "+model.eligible;
                owner.redrawAccount();
            };
        });
    }
}
