package io.airdial.remote;

import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.text.InputFilter;
import android.text.InputType;
import android.text.method.PasswordTransformationMethod;
import android.view.Gravity;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.Collections;
import java.util.List;
import java.util.function.Consumer;

/** Settings stay native. Account fields never enter the dashboard WebView. */
final class SettingsView {
    static final class Model {
        boolean methods, password, verifyingLink;
        String linking="",destination="";
        HommynClient.Profile profile;
        boolean serverOnly;
        int eligible;
        String route="";
        int saved, connected, backup, rules, matched;
        boolean running, starting, wifi, enabled, loggedIn, busy, loaded, canWatch;
        String login="", challenge="", error="", status="", area="";
        List<HommynClient.Device> devices=Collections.emptyList();
    }

    private static final int LIGHT=0xfff5f8ff, MUTED=0xffaab9ca, MINT=0xff62ded2,
        BLUE=0xff79b8ff, GREEN=0xff63daa8, PEACH=0xffffb36b, LILAC=0xffb6a0ff,
        BG=0xff0b0f16, PANEL=0xff19212d, FIELD=0xff0f1b26, HAIR=0x16ffffff;
    private static final int FULL=-1, WRAP=-2;
    private final MainActivity owner;
    private final LinearLayout page;
    private final Consumer<String> action;
    private EditText login, secret;
    private boolean expanded,showingServer;
    boolean collapse(){
        if(!expanded)return false;
        expanded=false;return true;
    }
    private static final class Cell {
        LinearLayout row;
        TextView title, info;
        String action;
    }
    private Cell network, rules, background;
    private LinearLayout watch;
    private int saved;

    SettingsView(MainActivity owner,LinearLayout page,Consumer<String> action){
        this.owner=owner;this.page=page;this.action=action;
    }
    String login(){return login==null?"":login.getText().toString().trim();}
    String secret(){return secret==null?"":secret.getText().toString();}
    void clearSecret(){if(secret!=null)secret.getText().clear();}

    private int dp(int d){return owner.dp(d);}
    private void pad(View v,int x,int y){v.setPadding(dp(x),dp(y),dp(x),dp(y));}
    private void gap(LinearLayout p,int n){
        boolean row=p.getOrientation()==LinearLayout.HORIZONTAL;
        p.addView(new android.widget.Space(owner),row?dp(n):1,row?1:dp(n));
    }
    private void grow(View v){v.setLayoutParams(new LinearLayout.LayoutParams(0,WRAP,1));}
    private TextView label(LinearLayout p,String text,int size,int color,boolean bold){
        TextView t=new TextView(owner);
        t.setText(text);t.setTextColor(color);t.setTextSize(size);t.setIncludeFontPadding(false);
        if(bold)t.setTypeface(Typeface.create("sans-serif-medium",Typeface.NORMAL));
        p.addView(t,p.getOrientation()==LinearLayout.HORIZONTAL?WRAP:FULL,WRAP);
        return t;
    }
    private void click(View v,int radius,Runnable handler){
        v.setForeground(new RippleDrawable(ColorStateList.valueOf(0x24ffffff),null,owner.bg(-1,radius)));
        v.setFocusable(true);v.setOnClickListener(t->handler.run());
    }
    private ImageView icon(LinearLayout p,int resource,int tint,int size,int glyph){
        ImageView v=new ImageView(owner);v.setImageResource(resource);v.setColorFilter(tint);
        v.setScaleType(ImageView.ScaleType.FIT_CENTER);
        pad(v,(size-glyph)/2,(size-glyph)/2);
        p.addView(v,dp(size),dp(size));return v;
    }
    private void disk(LinearLayout p,int res,int tint,int size){
        ImageView v=icon(p,res,tint,size,size>40?28:22);
        v.setBackground(owner.bg((tint&0xffffff)|0x1d000000,size/2));
    }
    private void line(LinearLayout parent,int inset){
        View rule=new View(owner);rule.setBackgroundColor(HAIR);
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(FULL,Math.max(1,dp(1)/2));
        lp.setMargins(dp(inset),0,inset==0?0:dp(16),0);parent.addView(rule,lp);
    }
    private TextView button(LinearLayout p,String title,String id,boolean strong,boolean disabled){
        TextView t=label(p,title,16,strong?BG:MINT,true);
        t.setGravity(Gravity.CENTER);t.setMinHeight(dp(48));pad(t,8,10);
        if(strong)t.setBackground(owner.bg(MINT,28));
        if(disabled){t.setEnabled(false);t.setAlpha(.65f);}
        else click(t,28,()->action.accept(id));
        return t;
    }
    private void description(LinearLayout p,String value,int color){
        if(value.isEmpty())return;
        gap(p,8);
        TextView t=label(p,value,14,color,false);
        t.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
    }
    private LinearLayout group(String name){
        gap(page,24);
        if(!name.isEmpty()){
            TextView title=label(page,name,19,LIGHT,true);
            title.setAccessibilityHeading(true);title.setPadding(dp(4),0,0,dp(12));
        }
        LinearLayout panel=owner.box(page,false);
        panel.setBackground(owner.bg(PANEL,23));return panel;
    }
    private Cell row(LinearLayout group,int icon,int color,String title,String info,String id){
        Cell cell=new Cell();
        cell.action=id;
        if(group.getChildCount()>0||group==watch)line(group,64);
        LinearLayout row=owner.box(group,true);pad(row,14,13);row.setMinimumHeight(dp(62));
        disk(row,icon,color,38);gap(row,12);
        LinearLayout body=owner.box(row,false);grow(body);
        cell.row=row;
        cell.title=label(body,title,16,LIGHT,true);
        if(info==null||!info.isEmpty()){gap(body,4);cell.info=label(body,info,13,MUTED,false);}
        gap(row,6);
        icon(row,R.drawable.settings_next,MUTED,20,18);
        click(row,20,()->action.accept(cell.action));
        return cell;
    }
    private void change(TextView label,String text){
        if(!text.contentEquals(label.getText()))label.setText(text);
    }
    // A LAN update must not detach the IME, discard a password or collapse the account list.
    void updateNetwork(Model m){
        if(network==null||network.row.getParent()==null)return;
        change(network.title,"Связь с устройствами");
        change(network.info,!m.running?"Автоматически · Wi-Fi и облако":m.route+" · на связи "+m.connected+" из "+saved);
        if(watch!=null)watch.setVisibility(m.running||m.starting?View.GONE:View.VISIBLE);
        change(rules.info,m.rules==0?"Выключена":"Правил включено "+m.rules+" из 3"+
            (m.running&&m.enabled?"":" · на паузе"));
        change(background.info,m.running&&(m.wifi||m.loggedIn)?"Фоновый сбор включён":"Фоновый сбор приостановлен");
    }

    void draw(Model m){
        clearSecret();login=null;secret=null;
        page.removeAllViews();
        page.setFocusableInTouchMode(true);page.requestFocus();
        page.setPadding(dp(20),dp(22),dp(20),dp(30));
        GradientDrawable shade=new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,new int[]{0xff1d3441,BG});
        shade.setGradientType(GradientDrawable.RADIAL_GRADIENT);shade.setGradientCenter(.85f,0);
        shade.setGradientRadius(dp(410));page.setBackground(shade);
        if(m.methods){methods(m);return;}
        LinearLayout header=owner.box(page,true);
        if(m.saved>0){
            ImageView back=icon(header,R.drawable.settings_back,LIGHT,48,24);
            back.setContentDescription("Мой дом");back.setBackground(owner.bg(0x11ffffff,24));
            click(back,24,()->action.accept("accountBack"));gap(header,14);
        }
        TextView heading=label(header,m.saved>0?"Настройки":"AirBallu",32,LIGHT,true);
        heading.setTypeface(Typeface.DEFAULT_BOLD);heading.setLetterSpacing(-.022f);
        heading.setAccessibilityHeading(true);grow(heading);
        gap(page,22);
        LinearLayout account=owner.box(page,false);pad(account,18,18);
        GradientDrawable card=new GradientDrawable(GradientDrawable.Orientation.TL_BR,new int[]{0xff203847,0xff17212e});
        card.setCornerRadius(dp(25));card.setStroke(1,HAIR);account.setBackground(card);
        LinearLayout top=owner.box(account,true);
        disk(top,R.drawable.settings_cloud,MINT,48);gap(top,12);
        LinearLayout body=owner.box(top,false);grow(body);
        label(body,"Hommyn",22,LIGHT,true);gap(body,3);
        label(body,m.loggedIn?"Аккаунт подключён":"Вход или регистрация",14,m.loggedIn?MINT:MUTED,false);
        if(m.loggedIn)profile(account,m);
        else{expanded=false;signIn(account,m);}
        if(!m.error.isEmpty()){
            description(account,m.error,PEACH);
            button(account,"Отчёт о входе","reportCloud",false,false);
        }
        if(!m.status.isEmpty())description(account,m.status,MUTED);

        network=rules=background=null;watch=null;saved=m.saved;
        LinearLayout home=group("Мой дом");
        row(home,R.drawable.settings_rooms,BLUE,"Устройства и комнаты",
            m.saved==0?"Добавить по ссылке":"Настроить или передать", "rooms");
        if(m.saved>0){
            network=row(home,R.drawable.settings_wifi,MINT,"",null,"diagnostics");
            if(m.canWatch){
                watch=owner.box(home,false);
                row(watch,R.drawable.settings_watch,LILAC,"Подключить часы","Huawei Health","watch");
            }
        }
        row(home,R.drawable.settings_backup,GREEN,"Резервная копия",
            m.backup<0?"Не удалось проверить копию":m.backup>0?"На телефоне · "+count(m.backup):"Восстановить из файла","backups");
        LinearLayout climate=group("Воздух");
        if(m.saved>0){
            rules=row(climate,R.drawable.settings_air,MINT,"Автоматика по CO₂",null,"rules");
            background=row(climate,R.drawable.settings_moon,LILAC,"Ночные замеры",null,"background");
            updateNetwork(m);
        }
        row(climate,R.drawable.settings_area,PEACH,"Воздух на улице",m.area,"outdoor");
        row(group(""),R.drawable.settings_diag,MUTED,"Диагностика","","diagnostics");
        gap(page,18);
        label(page,"AirBallu  "+BuildConfig.VERSION_NAME,13,MUTED,false).setGravity(Gravity.CENTER);
    }
    private static String count(int n){
        int one=n%10, last=n%100;
        return n+" "+(last>=11&&last<=14?"устройств":one==1?"устройство":one>=2&&one<=4?"устройства":"устройств");
    }

    private void signIn(LinearLayout card,Model m){
        boolean second=!m.challenge.isEmpty(), code=second&&!"PASSWORD_VERIFIER".equals(m.challenge);
        boolean disabled=m.busy||m.saved>0&&m.backup<0;
        gap(card,16);
        login=field(card,"Телефон или почта",R.drawable.settings_user,
            InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS,!second&&!disabled);
        login.setText(m.login);
        if(second||m.password){
            gap(card,10);
            String prompt=code?("SMS_CODE".equals(m.challenge)?"Код из СМС":"Код из письма"):"Пароль";
            secret=field(card,prompt,"SMS_CODE".equals(m.challenge)?R.drawable.settings_phone:
                code?R.drawable.settings_code:R.drawable.settings_lock,
                code?InputType.TYPE_CLASS_NUMBER|InputType.TYPE_NUMBER_VARIATION_PASSWORD:
                InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD,!disabled);
            login.setImeOptions(EditorInfo.IME_ACTION_NEXT|EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING);
            login.setOnEditorActionListener((v,id,key)->secret!=null&&secret.requestFocus());
        }else description(card,"Укажите контакт из Hommyn. Для нового контакта сервис может создать аккаунт.",MUTED);
        done(secret==null?login:secret,"login",disabled);
        gap(card,14);
        button(card,m.busy?"Проверяем…":code?"Подтвердить":secret==null?"Получить код":"Войти","login",true,disabled);
        if(second)button(card,"Изменить логин","resetLogin",false,m.busy);
        else{
            gap(card,4);
            LinearLayout options=owner.box(card,true);
            TextView alternative=button(options,m.password?"Войти по коду":"Войти с паролем",m.password?"byCode":"byPassword",false,m.busy);
            grow(alternative);alternative.setTextSize(15);
            TextView google=button(options,"Как войти через Google","google",false,m.busy);grow(google);google.setTextSize(14);
        }
        if(m.saved>0&&m.backup<0)description(card,"Сначала проверьте резервную копию устройств.",PEACH);
    }
    private void done(EditText field,String target,boolean disabled){
        field.setImeOptions(EditorInfo.IME_ACTION_DONE|EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING);
        field.setOnEditorActionListener((v,id,key)->{
            if(id!=EditorInfo.IME_ACTION_DONE||disabled)return false;
            action.accept(target);return true;
        });
    }
    private void methods(Model m){
        network=null;expanded=false;
        LinearLayout header=owner.box(page,true);
        ImageView back=icon(header,R.drawable.settings_back,LIGHT,48,24);
        back.setContentDescription("Назад");back.setBackground(owner.bg(0x11ffffff,24));
        click(back,24,()->action.accept("accountBack"));gap(header,12);
        boolean edit=!m.linking.isEmpty(), mail=m.linking.equals("email");
        grow(label(header,edit?(mail?"Добавить почту":"Добавить телефон"):"Способы входа",25,LIGHT,true));
        if(edit){
            LinearLayout card=group("Hommyn");
            pad(card,18,18);
            label(card,m.verifyingLink?(mail?"Код из письма":"Код из СМС"):
                "После подтверждения по этому контакту можно будет входить в текущий аккаунт. Укажите только свой контакт.",15,LIGHT,false);
            gap(card,14);
            login=field(card,mail?"Почта":"+7 000 000-00-00",mail?R.drawable.settings_code:R.drawable.settings_phone,
                mail?InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS:InputType.TYPE_CLASS_PHONE,!m.verifyingLink&&!m.busy);
            login.setText(m.destination);
            if(m.verifyingLink){
                gap(card,10);
                secret=field(card,"Код подтверждения",mail?R.drawable.settings_code:R.drawable.settings_phone,
                    InputType.TYPE_CLASS_NUMBER|InputType.TYPE_NUMBER_VARIATION_PASSWORD,!m.busy);
            }
            done(secret==null?login:secret,"link",m.busy);
            gap(card,16);
            button(card,m.busy?"Проверяем…":m.verifyingLink?"Подтвердить привязку":"Получить код","link",true,m.busy);
        }else{
            HommynClient.Profile p=m.profile;
            if(p!=null){
                LinearLayout contacts=group("Аккаунт Hommyn");
                row(contacts,R.drawable.settings_code,BLUE,"Почта",p.email.isEmpty()?"Добавить":p.email,p.email.isEmpty()?"email":"linked");
                row(contacts,R.drawable.settings_phone,MINT,"Телефон",p.phone.isEmpty()?"Добавить":p.phone,p.phone.isEmpty()?"phone":"linked");
                row(contacts,R.drawable.settings_lock,LILAC,"Google",p.google?"Подключён":"Привязать в Hommyn","google");
                description(page,"Изменения хранятся в Hommyn. Обновите список после привязки через официальное приложение.",MUTED);
            }
            gap(page,12);button(page,m.busy?"Загружаем профиль…":"Обновить профиль","methods",false,m.busy);
        }
        if(!m.error.isEmpty()){
            description(page,m.error,PEACH);button(page,"Отчёт о входе","reportCloud",false,false);
        }
    }
    private EditText field(LinearLayout card,String prompt,int res,int type,boolean enabled){
        LinearLayout row=owner.box(card,true);row.setBackground(owner.bg(FIELD,16));
        row.setMinimumHeight(dp(52));row.setPadding(dp(14),0,0,0);
        icon(row,res,MUTED,22,22);gap(row,10);
        EditText text=new EditText(owner);row.addView(text);grow(text);
        text.setInputType(type|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        text.setSaveEnabled(false);text.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        if(android.os.Build.VERSION.SDK_INT>=30)text.setImportantForContentCapture(View.IMPORTANT_FOR_CONTENT_CAPTURE_NO);
        text.setFilters(new InputFilter[]{new InputFilter.LengthFilter(512)});
        text.setBackground(null);text.setTextColor(LIGHT);text.setHintTextColor(MUTED);
        text.setSingleLine(true);text.setTypeface(Typeface.DEFAULT);text.setTextSize(15);
        text.setHint(prompt);text.setEnabled(enabled);text.setMinHeight(dp(50));pad(text,0,10);
        if(res==R.drawable.settings_lock){
            ImageView eye=icon(row,R.drawable.settings_eye,MUTED,48,20);
            eye.setContentDescription("Показать пароль");
            if(enabled)click(eye,24,()->{
                boolean show=text.getTransformationMethod()!=null;
                int at=text.getSelectionEnd();
                text.setTransformationMethod(show?null:PasswordTransformationMethod.getInstance());
                text.setSelection(Math.max(0,at));eye.setImageResource(show?R.drawable.settings_hidden:R.drawable.settings_eye);
                eye.setContentDescription(show?"Скрыть пароль":"Показать пароль");
            });
        }else gap(row,12);
        return text;
    }
    private void stat(LinearLayout parent,String value,String title,int color){
        LinearLayout col=owner.box(parent,false);grow(col);
        label(col,value,27,color,true);gap(col,3);
        label(col,title,13,MUTED,false);
    }
    private void profile(LinearLayout card,Model m){
        if(showingServer!=m.serverOnly){expanded=m.serverOnly;showingServer=m.serverOnly;}
        if(m.loaded){
            gap(card,18);line(card,0);gap(card,15);
            LinearLayout stats=owner.box(card,true);
            stat(stats,Integer.toString(m.devices.size()),"В облаке",LIGHT);
            if(m.serverOnly)stat(stats,String.valueOf(m.eligible),"Можно добавить",MINT);
            else stat(stats,m.saved>0?m.matched+" из "+m.saved:"—","Совпало с AirBallu",MINT);
            if(m.serverOnly){
                description(card,"Только ответ Hommyn. Сохранённые устройства и резервная копия не используются.",MUTED);
            }
            gap(card,14);
            if(!m.devices.isEmpty()){
                LinearLayout toggle=owner.box(card,true);toggle.setMinimumHeight(dp(48));
                grow(label(toggle,"Устройства в Hommyn",16,LIGHT,true));
                ImageView arrow=icon(toggle,R.drawable.settings_next,MUTED,22,18);
                LinearLayout list=owner.box(card,false);
                click(toggle,12,()->{expanded=!expanded;expand(list,arrow,m.devices,m.serverOnly);});
                expand(list,arrow,m.devices,m.serverOnly);
            }else description(card,"В этом аккаунте пока нет устройств.",MUTED);
        }
        if(m.loaded&&!m.serverOnly&&m.matched>0)button(card,"Названия в Hommyn","names",false,m.busy);
        if(m.loaded&&!m.serverOnly)button(card,"Только с сервера","server",false,m.busy);
        if(m.serverOnly&&m.eligible>0)button(card,"Добавить в AirBallu","importDevices",true,m.busy);
        LinearLayout access=owner.box(card,true);access.setMinimumHeight(dp(48));
        grow(label(access,"Способы входа",16,LIGHT,true));
        icon(access,R.drawable.settings_next,MUTED,22,18);
        if(!m.busy)click(access,12,()->action.accept("methods"));
        gap(card,8);
        LinearLayout controls=owner.box(card,true);
        TextView refresh=button(controls,m.busy?"Обновляем…":m.serverOnly?"Сравнить":"Обновить","refresh",true,m.busy);
        refresh.setLayoutParams(new LinearLayout.LayoutParams(0,WRAP,1));
        gap(controls,12);
        TextView exit=button(controls,"Выйти","logout",false,m.busy);
        exit.setTextColor(LIGHT);exit.setLayoutParams(new LinearLayout.LayoutParams(0,WRAP,.65f));
        exit.setBackground(owner.bg(0x12ffffff,28));
    }
    private void expand(LinearLayout list,ImageView arrow,List<HommynClient.Device> devices,boolean only){
        arrow.setRotation(expanded?-90:90);
        arrow.setContentDescription(expanded?"Свернуть":"Развернуть");
        list.setVisibility(expanded?View.VISIBLE:View.GONE);
        if(!expanded||list.getChildCount()>0)return;
        for(HommynClient.Device d:devices){
            line(list,0);
            LinearLayout row=owner.box(list,true);pad(row,0,12);
            boolean br=d.type==Unit.BREEZER, ac=d.type==Unit.AC;
            if(br||ac){
                ImageView product=new ImageView(owner);product.setImageResource(br?R.drawable.breezer:R.drawable.conditioner);
                row.addView(product,dp(38),dp(38));
            }else disk(row,R.drawable.settings_rooms,BLUE,38);
            gap(row,10);
            LinearLayout body=owner.box(row,false);grow(body);
            String kind=br?"Бризер":ac?"Сплит":"Устройство";
            String title=d.room.isEmpty()?(d.name.isEmpty()?kind:d.name):d.room;
            label(body,title,15,LIGHT,true);gap(body,3);
            String info=!d.name.isEmpty()&&!title.equals(d.name)?d.name:kind;
            label(body,d.location.isEmpty()?info:info+" · "+d.location,13,MUTED,false);
            if(d.matched){
                gap(row,6);
                icon(row,R.drawable.settings_check,MINT,22,20).setContentDescription("Есть в AirBallu");
            }else if(!only)label(body,"Только в облаке",13,PEACH,false);
        }
    }
}
