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
        owner.text(form,"Одинаковые приборы в AirDial и Hommyn получат локальные названия. Изменения будут видны и на других телефонах.",15,0xffbbcadb);
        CheckBox room=new CheckBox(owner),name=new CheckBox(owner);
        room.setText("Комнаты");name.setText("Названия приборов");
        form.addView(room);form.addView(name);
        boolean changeRooms=false,changeNames=false;
        for(HommynClient.Device d:preview){
            changeRooms|=d.change(true,false);changeNames|=d.change(false,true);
        }
        room.setEnabled(changeRooms);name.setEnabled(changeNames);
        room.setChecked(changeRooms);name.setChecked(!changeRooms&&changeNames);
        TextView list=owner.text(form,"",15,0xffeff5ff);
        AlertDialog dialog=new AlertDialog.Builder(owner).setTitle("Названия в Hommyn").setView(scroll)
            .setNegativeButton("Отмена",null).setPositiveButton("Применить",(d,i)->{
                if(!closed&&!model.busy&&model.loggedIn&&preview==model.devices&&rooms.equals(owner.rooms()))
                    applyNames(rooms,preview,room.isChecked(),name.isChecked());
            }).create();
        Runnable update=()->{
            StringBuilder buf=new StringBuilder();
            for(HommynClient.Device d:preview)if(d.change(room.isChecked(),name.isChecked())){
                buf.append(d.type==Unit.AC?"Сплит":"Бризер");
                if(!d.location.isEmpty())buf.append(" · ").append(d.location);
                if(d.change(room.isChecked(),false))buf.append("\nКомната   ").append(d.room.isEmpty()?"—":d.room).append(" → ").append(d.target);
                if(d.change(false,name.isChecked()))buf.append("\nПрибор   ").append(d.name.isEmpty()?"—":d.name).append(" → ").append(d.target);
                buf.append("\n\n");
            }
            list.setText(buf.length()>0?buf.toString().trim():"Нет доступных изменений. Проверьте совпадения и права владельца.");
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(buf.length()>0);
        };
        room.setOnCheckedChangeListener((b,v)->update.run());name.setOnCheckedChangeListener((b,v)->update.run());
        dialog.show();update.run();
    }
    private void applyNames(List<Unit> rooms,List<HommynClient.Device> preview,boolean room,boolean name){
        if(!room&&!name)return;
        final String access=token;
        int id=busy();
        worker.execute(()->{
            if(id!=generation)return;
            try{
                HommynClient.Result result=client.rename(access,rooms,preview,room,name);
                reply(id,()->{
                    if(!rooms.equals(owner.rooms())){refresh();return;}
                    setDevices(result.devices);
                    model.status=result.summary();
                    report="AirDial cloud / RENAME / "+result.confirmed+" / "+result.wanted;
                    if(result.failure!=null){model.error=result.failure.explain();report+=" / "+result.failure.report();}
                    owner.toast(model.status);owner.redrawAccount();
                });
            }catch(HommynClient.Problem p){fail(id,p);}
            catch(RuntimeException e){fail(id,new HommynClient.Problem(HommynClient.Step.RENAME,0,"CLIENT"));}
        });
    }
    private void setDevices(List<HommynClient.Device> devices){
        model.devices=devices;model.loaded=true;model.matched=0;
        for(HommynClient.Device d:devices)if(d.matched)model.matched++;
    }
    void importDevices(){
        if(model.busy||!model.loggedIn||!model.serverOnly||serverRooms.isEmpty())return;
        new android.app.AlertDialog.Builder(owner).setTitle("Добавить устройства в AirDial?")
            .setMessage("Сохраним только новые приборы на этом телефоне. Ключи и названия имеющихся комнат останутся прежними.")
            .setNegativeButton("Отмена",null).setPositiveButton("Добавить",(d,i)->{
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
        }catch(Exception e){model.error="Не удалось открыть сессию. Войдите снова.";report="SESSION_READ";}
    }
    String report(){return report.isEmpty()?"AirDial cloud / запросов пока не было":report;}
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
        int id=busy();
        worker.execute(()->{
            if(id!=generation)return;
            try{
                HommynClient.Profile p=client.profile(access);
                reply(id,()->{model.profile=p;owner.redrawAccount();});
            }catch(HommynClient.Problem problem){fail(id,problem);}
            catch(RuntimeException problem){fail(id,new HommynClient.Problem(HommynClient.Step.PROFILE,0,"CLIENT"));}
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
            owner.toast(model.linking.equals("email")?"Введите адрес почты":"Введите телефон с кодом страны");return;
        }
        if(prior!=null&&answer.trim().isEmpty()){owner.toast("Введите код подтверждения");return;}
        String access=token;
        model.destination=contact;
        int id=busy();
        worker.execute(()->{
            if(id!=generation)return;
            try{
                if(prior==null){
                    HommynClient.Auth pending=client.link(contact,access);
                    reply(id,()->{linkChallenge=pending;model.verifyingLink=true;owner.redrawAccount();});
                }else{
                    client.confirmLink(prior,answer.trim(),access);
                    reply(id,()->{
                        linkChallenge=null;model.verifyingLink=false;model.linking=model.destination="";
                        owner.toast("Hommyn принял код. Проверьте контакт в профиле.");
                        methods();
                    });
                }
            }catch(HommynClient.Problem problem){fail(id,problem);}
            catch(RuntimeException problem){fail(id,new HommynClient.Problem(prior==null?
                HommynClient.Step.LINK:HommynClient.Step.LINK_CONFIRM,0,"CLIENT"));}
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
        catch(Exception e){model.error="Не удалось удалить сессию.";report="SESSION_CLEAR";owner.redrawAccount();return;}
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
    private int busy(){
        attempted=true;model.busy=true;model.error="";model.status="";owner.redrawAccount();return ++generation;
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
        if(prior!=null&&answer.trim().isEmpty()){owner.toast("Заполните поле подтверждения");return;}
        model.login=login;int id=busy();
        worker.execute(()->{
            if(id!=generation)return;
            try{
                HommynClient.Auth next=prior==null?client.start(login):prior;
                // Never send a password as a one-time code or reuse it on a second challenge.
                if(id==generation&&!Thread.currentThread().isInterrupted()&&(prior!=null||("PASSWORD_VERIFIER".equals(next.challenge)&&!answer.isEmpty())))
                    next=client.confirm(next,"PASSWORD_VERIFIER".equals(next.challenge)?answer:answer.trim());
                HommynClient.Auth result=next;
                reply(id,()->authenticated(result));
            }catch(HommynClient.Problem problem){fail(id,problem);}
            catch(RuntimeException problem){fail(id,new HommynClient.Problem(prior==null?HommynClient.Step.START:HommynClient.Step.VERIFY,0,"CLIENT"));}
        });
    }
    private void authenticated(HommynClient.Auth result){
        model.challenge=result.challenge;
        if(!result.token.isEmpty()){
            challenge=null;model.password=false;model.loggedIn=true;model.login="";token=result.token;
            try{vault.session(token);}
            catch(Exception failed){owner.toast("Не удалось сохранить вход. Сессия действует до закрытия приложения.");}
            connection();refresh();
        }else{
            challenge=result;
            model.status="PASSWORD_VERIFIER".equals(model.challenge)?"Введите пароль Hommyn.":
                "SMS_CODE".equals(model.challenge)?"Введите код из СМС.":"Введите код из письма Hommyn.";
            owner.redrawAccount();
        }
    }
    void refresh(){refresh(false);}
    void refresh(boolean only){
        if(closed||model.busy||!model.loggedIn)return;
        final List<Unit> rooms=only?Collections.emptyList():owner.rooms();
        final String access=token;
        int id=busy();
        worker.execute(()->{
            if(id!=generation)return;
            try{
                List<Unit> incoming=only?new ArrayList<>():null;
                List<HommynClient.Device> devices=client.list(access,rooms,incoming);
                reply(id,()->{
                    if(!only&&!rooms.equals(owner.rooms())){refresh();return;}
                    model.serverOnly=only;
                    serverRooms=only?RoomOrder.arrange(incoming):Collections.emptyList();
                    model.eligible=serverRooms.size();
                    setDevices(devices);
                    report="AirDial cloud v1 / "+BuildConfig.VERSION_NAME+" / LIST OK / total "+devices.size()+
                        " / matched "+model.matched+" / local "+rooms.size()+" / serverOnly "+only+" / eligible "+model.eligible;
                    owner.redrawAccount();
                });
            }catch(HommynClient.Problem problem){fail(id,problem);}
            catch(RuntimeException problem){fail(id,new HommynClient.Problem(HommynClient.Step.LIST,0,"CLIENT"));}
        });
    }
}
