package io.airdial.remote;

import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.net.*;
import android.os.*;
import android.text.InputType;
import android.text.TextWatcher;
import android.text.Editable;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.view.*;
import android.widget.*;
import com.huawei.wearengine.HiWear;
import com.huawei.wearengine.auth.*;
import java.util.*;
import org.json.JSONArray;

public final class MainActivity extends Activity {
    private static final int LIGHT=0xfff3f6ff, MUTED=0xffa0b0c5, MINT=0xff64e7d1,
        DARK=0xff080e16, PANEL=0xff141e2b, SOFT=0xff233143, GOLD=0xffffb567;
    private static final int GOOD=0xff00b377, AMBER=0xffeb933d, RED=0xffe64548;
    private volatile List<Unit> config;
    private LinearLayout page;
    private Vault vault;
    private BackgroundLog background;
    private final SettingsView.Model model=new SettingsView.Model();
    private SettingsView settings;
    private CloudAccount cloud;
    private Firmware pendingFirmware;
    boolean isDialVisible(){return dial!=null&&dial.showing();}
    void openHommyn(){
        try{
            Intent intent=getPackageManager().getLaunchIntentForPackage("com.hommyn.app");
            if(intent!=null)startActivity(intent);
            else toast(Ui.t("Hommyn не установлен","Hommyn is not installed"));
        }catch(RuntimeException e){toast(Ui.cannotOpenHommyn());}
    }
    void exportFirmware(Firmware release){
        pendingFirmware=release;
        try{
            startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/zip").putExtra(Intent.EXTRA_TITLE,"ASP-200S-"+release.version+".zip"),Firmware.EXPORT);
        }catch(RuntimeException e){pendingFirmware=null;toast(Ui.t("Не удалось открыть папку","Could not open folder"));}
    }
    private String screen="settings";
    private Bridge previous;
    private String previousState="";
    private ScrollView scroll;
    private final Transfer transfer=new Transfer(this);
    private Dial dial;
    private int openAfterStart=-1,resumeAt=-2;
    private long exitUntil;
    private Toast exitNotice;
    private boolean starting,acPage,tracking,homeRequested;
    private boolean byRooms=true,resumeService;
    private Runnable pendingEdit;
    private void updateAfterPause(Runnable edit){
        Bridge b=Bridge.running;
        if(b==null&&!starting){edit.run();return;}
        if(pendingEdit!=null){toast(Ui.t("Изменения уже сохраняются","Already saving changes"));return;}
        pendingEdit=edit;
        if(b!=null)b.stopByUser();
    }
    void locationChanged(){
        if(Bridge.running!=null||starting)updateAfterPause(this::draw);
        draw();
    }
    private RoomDrag drag;
    private float downX,downY;
    private String screenKey="";
    private final Handler timer=new Handler(Looper.getMainLooper());
    private final Runnable tick=new Runnable() {
        public void run() {
            Bridge b=Bridge.running;
            timer.postDelayed(this,800);
            if(drag!=null)return;
            if(pendingEdit!=null){
                if(b!=null){starting=false;b.stopByUser();return;}
                if(!starting){
                    Runnable edit=pendingEdit;pendingEdit=null;
                    edit.run();resumeService=true;
                }
            }
            if(b==null&&!starting&&resumeService){
                resumeService=false;
                if(!config.isEmpty())start(false);
            }
            boolean changed=previous!=b;
            previous=b;
            if(changed&&b!=null){
                starting=false;b.visible(true);
                if(openAfterStart>=0&&openAfterStart<b.hub.units.size()){
                    showDial(b,openAfterStart);homeRequested=false;
                }
                openAfterStart=-1;
            }
            if(starting&&b==null&&!Bridge.problem.isEmpty())startFailed();
            if(homeRequested&&!starting&&!config.isEmpty()){
                homeRequested=false;showDial(b,resumeAt);
            }
            if(dial!=null&&dial.showing()){
                dial.bind(b);
                return;
            }
            if(screen.equals("settings")){
                if(!changed&&!starting&&b==null&&!model.running&&!model.starting)return;
                network(b);
                settings.updateNetwork(model);
                return;
            }
            String s=Bridge.problem;
            if(b!=null&&((screen.equals("rooms")&&!byRooms)||screen.equals("diagnostics"))){
                StringBuilder buf=new StringBuilder(b.status).append(b.searchStatus());
                for(Channel c:b.hub.units)buf.append('|').append(c.route().listState(c.unit.ac()==acPage));
                s=buf.toString();
            }
            if(changed||!previousState.equals(s)){previousState=s;draw();}
        }
    };
    private AppUpdates appUpdates;
    public void onCreate(Bundle saved) {
        super.onCreate(saved);
        ((AirBalluApp)getApplication()).syncLanguage();
        appUpdates=new AppUpdates(this);
        if(Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
            android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,this::navigateBack);
        scroll=new ScrollView(this);
        scroll.setBackgroundColor(0xff0b0f16);
        scroll.setOnApplyWindowInsetsListener((v,insets) -> {
            v.setPadding(0,insets.getSystemWindowInsetTop(),0,insets.getSystemWindowInsetBottom());
            return insets;
        });
        page=box(scroll,false);
        page.setPadding(dp(20),dp(26),dp(20),dp(30));
        setContentView(scroll);
        vault=new Vault(this);
        background=new BackgroundLog(this);
        try { config=vault.read(); }
        catch(Exception ex) {
            recoverRooms();return;
        }
        settings=new SettingsView(this,page,this::action);
        checkpoint();
        cloud=new CloudAccount(this,vault,model,CloudAccount.client(this));
        homeRequested=!config.isEmpty()&&!Intent.ACTION_VIEW.equals(getIntent().getAction());
        if(homeRequested)scroll.setVisibility(View.INVISIBLE);
        else openSettings();
        if(saved==null)incoming(getIntent());
    }
    @Override protected void onNewIntent(Intent request){
        super.onNewIntent(request);
        if(config!=null&&Intent.ACTION_VIEW.equals(request.getAction())){
            homeRequested=false;openSettings();if(dial!=null)dial.close();
            incoming(request);
        }
    }
    private void incoming(Intent request){
        if(config!=null&&Intent.ACTION_VIEW.equals(request.getAction()))transfer.receive(request.getDataString());
    }
    private boolean bothPages(){
        return config!=null && Unit.count(config,Unit.BREEZER)>0 && Unit.count(config,Unit.AC)>0;
    }
    void selectPage(boolean ac){
        if((!byRooms&&acPage==ac)||drag!=null||Unit.count(config,ac?Unit.AC:Unit.BREEZER)==0)return;
        byRooms=false;acPage=ac;
        draw();
    }
    @Override public boolean dispatchTouchEvent(MotionEvent event) {
        int action=event.getActionMasked();
        if(action==MotionEvent.ACTION_DOWN){
            // A new touch stream also recovers from an interrupted system drag.
            finishDrag();
            downX=event.getX();downY=event.getY();tracking=screen.equals("rooms")&&!config.isEmpty();
        }else if(event.getPointerCount()>1||drag!=null||action==MotionEvent.ACTION_CANCEL){
            tracking=false;
        }else if(tracking){
            float dx=event.getX()-downX,dy=Math.abs(event.getY()-downY);
            if(dy>dp(18)&&dy>Math.abs(dx))tracking=false;
            if(action==MotionEvent.ACTION_UP && tracking && Math.abs(dx)>Math.max(dp(56),dy*1.6f)){
                tracking=false;
                MotionEvent cancel=MotionEvent.obtain(event);
                cancel.setAction(MotionEvent.ACTION_CANCEL);
                super.dispatchTouchEvent(cancel);cancel.recycle();
                if(byRooms){if(dx<0)selectPage(Unit.count(config,Unit.BREEZER)==0);}
                else if(dx>0&&(!acPage||!bothPages())){byRooms=true;draw();}
                else if(bothPages())selectPage(dx<0);
                return true;
            }
        }
        return super.dispatchTouchEvent(event);
    }
    protected void onResume() {
        super.onResume();previousState="";
        if(config!=null)appUpdates.resume();
        if(config!=null)timer.post(tick);
        if(dial!=null&&dial.showing()){
            dial.bind(Bridge.running);dial.resume();
            if(Bridge.running==null&&resumeAt!=-1)connectHome();
        }
    }
    protected void onPause() {
        appUpdates.pause();
        resetExit();
        tracking=false;
        finishDrag();
        timer.removeCallbacks(tick);
        if(dial!=null)dial.pause();
        if(Bridge.running!=null) Bridge.running.visible(false);
        previous=null;
        super.onPause();
    }
    @Override protected void onStop(){
        if(settings!=null)settings.clearSecret();
        super.onStop();
    }
    @Override protected void onDestroy(){
        appUpdates.close();
        if(dial!=null){dial.close();dial=null;}
        if(cloud!=null)cloud.close();
        timer.removeCallbacksAndMessages(null);
        super.onDestroy();
    }
    int dp(int value) { return Math.round(value*getResources().getDisplayMetrics().density); }
    GradientDrawable bg(int color,int radius) {
        GradientDrawable d=new GradientDrawable(); d.setCornerRadius(dp(radius)); d.setColor(color); return d;
    }
    LinearLayout box(ViewGroup parent,boolean horizontal) {
        LinearLayout l=new LinearLayout(this);
        l.setOrientation(horizontal?LinearLayout.HORIZONTAL:LinearLayout.VERTICAL);
        l.setGravity(Gravity.CENTER_VERTICAL);
        if(parent!=null) parent.addView(l,-1,-2);
        return l;
    }
    LinearLayout card() {
        LinearLayout l=box(page,false); l.setBackground(bg(PANEL,22));
        l.setPadding(dp(18),dp(15),dp(18),dp(15));
        ((LinearLayout.LayoutParams)l.getLayoutParams()).topMargin=dp(12); return l;
    }
    TextView text(LinearLayout parent,String value,int size,int color) {
        TextView t=new TextView(this);
        t.setText(value); t.setTextSize(size); t.setTextColor(color); t.setPadding(0,dp(3),0,dp(3));
        if(size>=20) t.setTypeface(Typeface.create("sans-serif-medium",Typeface.NORMAL));
        parent.addView(t,-1,-2);
        if(parent.getOrientation()==LinearLayout.HORIZONTAL) t.setLayoutParams(new LinearLayout.LayoutParams(0,-2,1));
        return t;
    }
    void button(LinearLayout parent,String label,int color,Runnable click) {
        Button b=new Button(this);
        b.setAllCaps(false); b.setText(label); b.setTextSize(16); b.setTextColor(color==SOFT?LIGHT:DARK);
        b.setBackground(bg(color,19)); b.setMinimumWidth(0); b.setMinWidth(0);
        b.setPadding(dp(6),dp(6),dp(6),dp(6)); b.setOnClickListener(v -> click.run());
        boolean row=parent.getOrientation()==LinearLayout.HORIZONTAL;
        LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(row?0:-1,-2,row?1:0);
        p.topMargin=dp(8); if(row) p.setMargins(dp(2),dp(6),dp(2),0);
        parent.addView(b,p);
    }
    void toast(String value) { Toast.makeText(this,value,Toast.LENGTH_LONG).show(); }
    List<Unit> rooms(){return new ArrayList<>(config);}
    @Override protected void onActivityResult(int requestCode,int resultCode,Intent data){
        super.onActivityResult(requestCode,resultCode,data);
        if(requestCode==Firmware.EXPORT){
            Firmware release=pendingFirmware;pendingFirmware=null;
            if(resultCode==RESULT_OK&&data!=null&&data.getData()!=null){
                if(release==null)toast(Ui.t("Повторите сохранение прошивки","Save firmware again"));
                else release.download(this,data.getData());
            }
        }else transfer.result(requestCode,resultCode,data);
    }
    void restore(List<Unit> imported){
        if(starting){toast(Ui.t("Идёт подключение. Повторите через несколько секунд.","Connecting. Try again in a few seconds."));return;}
        try{
            List<Unit> merged=Backup.merge(config,imported);
            int added=merged.size()-config.size();
            if(added==0){toast(Ui.t("Все устройства уже добавлены","All devices already added"));return;}
            if(Bridge.running!=null){
                List<Unit> copy=new ArrayList<>(imported);updateAfterPause(()->restore(copy));return;
            }
            merged=RoomOrder.arrange(merged);vault.save(merged);config=merged;cloud.roomsChanged();Trace.add(Trace.Event.RESTORED,added);draw();
            toast(Ui.t("Добавлено устройств · ","Devices added · ")+added);
        }catch(Exception e){toast(Ui.t("Проверьте названия комнат и лимит в 4 устройства каждого типа","Check room names and the limit of four devices per type"));}
    }
    void connectHome(){if(!isDestroyed()&&!isFinishing()&&dial!=null&&dial.showing())start(false);}
    private void resetExit(){
        exitUntil=0;
        if(exitNotice!=null){exitNotice.cancel();exitNotice=null;}
    }
    void backStep(){resetExit();}
    void exitHome(){
        long now=SystemClock.elapsedRealtime();
        if(now<exitUntil){resetExit();finish();return;}
        exitUntil=now+2400;
        exitNotice=Toast.makeText(this,Ui.t("Для выхода повторите жест или ещё раз нажмите «Назад»","Swipe back or press Back again to exit"),Toast.LENGTH_SHORT);
        exitNotice.show();
    }
    void backToRooms(){
        resetExit();screen="rooms";homeRequested=false;
        scroll.setVisibility(View.VISIBLE);draw();
    }
    private void google(){
        new AlertDialog.Builder(this).setTitle(Ui.t("Google и Hommyn","Google and Hommyn"))
            .setMessage(Ui.t("Привязка Google доступна в официальном Hommyn. Если вы входили через Google, откройте тот же профиль в Hommyn и привяжите к нему телефон или почту. Вернитесь в AirBallu и получите код на этот контакт. Для нового контакта без привязки может создаться отдельный пустой аккаунт.","Link Google in the official Hommyn app. If you signed in with Google, open that profile in Hommyn and add a phone number or email. Return here and request a code using that contact. An unlinked contact may create a new empty account."))
            .setPositiveButton(Ui.t("Открыть Hommyn","Open Hommyn"),(d,i)->{
                try{
                    Intent intent=getPackageManager().getLaunchIntentForPackage("com.hommyn.app");
                    if(intent==null)toast(Ui.t("Установите Hommyn на телефоне","Install Hommyn on your phone"));
                    else startActivity(intent);
                }catch(RuntimeException problem){toast(Ui.cannotOpenHommyn());}
            }).setNegativeButton(Ui.close(),null).show();
    }
    private void showDial(Bridge service,int pos){
        resetExit();resumeAt=pos;
        if(dial!=null)dial.close();
        settings.clearSecret();
        if(pos!=-1){
            scroll.setVisibility(View.INVISIBLE);
            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
        }
        dial=new Dial(this,service,pos);dial.show();
        if(!dial.showing())openSettings();
    }
    private void cardFor(int pos,Bridge b){
        Unit u=config.get(pos);
        Channel c=b==null?null:b.hub.units.get(pos).route();
        boolean online=c!=null && c.connected();
        LinearLayout row=box(page,true);
        row.setBackground(bg(PANEL,25));row.setPadding(dp(13),dp(13),dp(16),dp(13));
        ((LinearLayout.LayoutParams)row.getLayoutParams()).topMargin=dp(10);
        ImageView icon=new ImageView(this);icon.setImageResource(u.ac()?R.drawable.conditioner:R.drawable.breezer);
        row.addView(icon,dp(51),dp(51));
        LinearLayout details=box(row,false);
        details.setLayoutParams(new LinearLayout.LayoutParams(0,-2,1));
        details.setPadding(dp(9),0,dp(5),0);
        text(details,u.name,19,LIGHT);
        text(details,c==null?Ui.t("Сохранён · нажмите для проверки","Saved · tap to check"):c.summary(),14,online?MINT:c==null?MUTED:GOLD);
        if(online){
            JSONArray a=c.row();int mode=a.optInt(2,-1);
            if(mode==0)row.setAlpha(.90f);
            if(mode>=0){
                TextView status=text(details,"",14,MUTED);
                RoomIndicators.bind(status,a,u.ac(),c.activeFeatures());
                if(!u.ac()){
                    SpannableStringBuilder metrics=new SpannableStringBuilder();
                    appendReading(metrics,"CO₂",a.optInt(5,-1),true);
                    appendReading(metrics,"PM2.5",a.optInt(6,-1),false);
                    TextView values=text(details,"",13,MUTED);
                    values.setPadding(0,0,0,0);
                    values.setText(metrics);
                }
            }
            int intake=u.ac()?(a.optInt(4,-1)>0?a.optInt(4)*10:-1000):a.optInt(15,-1000);
            if(intake!=-1000){
                TextView t=new TextView(this);t.setTextColor(GOLD);t.setTextSize(20);
                t.setText(String.format(Ui.locale(),"%d°",Math.round(intake/10.0)));row.addView(t,-2,-2);
            }
        }
        TextView more=new TextView(this);more.setText("  ›");more.setTextSize(28);more.setTextColor(MUTED);
        row.addView(more,-2,-2);
        row.setOnClickListener(v->openUnit(u,b));
        if(Unit.count(config,u.type)>1 && !starting)installDrag(row,u);
    }
    private static final class RoomDrag {
        final View source;
        final float alpha;
        final String id;
        final int type;
        View target;
        RoomDrag(View row,Unit room){
            source=row;alpha=row.getAlpha();id=room.id;type=room.type;
        }
    }
    private void finishDrag(){
        RoomDrag active=drag;
        drag=null;
        if(active==null)return;
        active.source.setAlpha(active.alpha);
        if(active.target!=null)active.target.setBackground(bg(PANEL,25));
    }
    private void installDrag(View row, Unit room){
        row.setOnLongClickListener(v->{
            if(starting||drag!=null||!v.isAttachedToWindow())return false;
            tracking=false;
            drag=new RoomDrag(v,room);
            // Keep the session local. No room data is copied into ClipData.
            if(!v.startDragAndDrop(ClipData.newPlainText("AirBallu",""),new View.DragShadowBuilder(v),
                drag,View.DRAG_FLAG_OPAQUE)){finishDrag();return false;}
            v.setAlpha(.38f);
            return true;
        });
        row.setOnDragListener((v,event)->{
            RoomDrag active=drag;
            if(active==null)return false;
            Object state=event.getLocalState();
            // A cancellation can arrive with no local state. Ignore other sessions.
            if(event.getAction()==DragEvent.ACTION_DRAG_ENDED){
                if(state==null||state==active)finishDrag();
                return true;
            }
            if(state!=active||(!byRooms&&room.type!=active.type))return false;
            switch(event.getAction()){
                case DragEvent.ACTION_DRAG_ENTERED:
                    if(v!=active.source){
                        active.target=v;
                        GradientDrawable target=bg(SOFT,25);target.setStroke(dp(2),MINT);v.setBackground(target);
                    }
                    break;
                case DragEvent.ACTION_DRAG_EXITED:
                    if(active.target==v){active.target=null;v.setBackground(bg(PANEL,25));}
                    break;
                case DragEvent.ACTION_DROP:
                    // draw() replaces the cards, so the old listeners may never see ENDED.
                    String from=active.id;
                    finishDrag();
                    if(!room.id.equals(from))page.post(()->moveRoom(from,room.id));
                    break;
            }
            return true;
        });
    }
    void moveRoom(String from,String to){
        if(isDestroyed()||starting)return;
        List<Unit> ordered=new ArrayList<>(config);
        int src=-1,dst=-1;
        for(int i=0;i<ordered.size();i++){
            if(ordered.get(i).id.equals(from))src=i;
            if(ordered.get(i).id.equals(to))dst=i;
        }
        if(src<0||dst<0||src==dst)return;
        ordered=RoomOrder.move(ordered,from,to);
        if(ordered.equals(config))return;
        try {
            vault.save(ordered);
            config=ordered;
            Bridge b=Bridge.running;
            if(b!=null)b.hub.reorder(ordered);
            Trace.add(Trace.Event.ROOM_MOVED,src+1,dst+1);
            draw();
        }catch(Exception e){toast(Ui.t("Не удалось сохранить порядок комнат","Could not save room order"));}
    }
    static int readingColor(int value,boolean co2) {
        if(value<0 || (co2 && value==0))return MUTED;
        return value<(co2?Co2Rule.AMBER:10)?GOOD:value<(co2?1200:36)?AMBER:RED;
    }
    private static void appendReading(SpannableStringBuilder line,String label,int value,boolean co2){
        if(line.length()>0)line.append("  ·  ");
        line.append(label).append(" ");
        if(value<0 || (co2 && value==0)){line.append("—");return;}
        int color=readingColor(value,co2);
        line.append(String.valueOf(value),new ForegroundColorSpan(color),Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
    }
    private void explainAir(){
        ScrollView scroll=new ScrollView(this);
        LinearLayout guide=box(scroll,false);
        guide.setPadding(dp(22),dp(10),dp(22),dp(8));
        guide.setBackgroundColor(DARK);
        text(guide,Ui.t("Цвет цифры показывает уровень последнего замера. Серое тире означает, что данных нет.","The number color reflects the latest reading. A gray dash indicates missing data."),15,LIGHT);
        text(guide,"CO₂ · ppm",19,LIGHT);
        bands(guide,Ui.t("до 799","up to 799"),"800–1199",Ui.t("от 1200","1200+"));
        text(guide,Ui.t("PM2.5 · мкг/м³","PM2.5 · µg/m³"),19,LIGHT);
        bands(guide,Ui.t("до 9","up to 9"),"10–35",Ui.t("от 36","36+"));
        text(guide,Ui.t("PM10 · мкг/м³","PM10 · µg/m³"),19,LIGHT);
        bands(guide,Ui.t("до 54","up to 54"),"55–154",Ui.t("от 155","155+"));
        text(guide,Ui.t("Для CO₂ выбраны ориентиры вентиляции. При 800 ppm цифра становится оранжевой, с 1200 ppm — красной.","CO₂ levels are ventilation guides. Amber starts at 800 ppm and red at 1200 ppm."),14,MUTED);
        text(guide,Ui.t("Для частиц цвет служит ориентиром. Границы EPA рассчитаны для средних за сутки. AirBallu показывает отдельные замеры без расчёта индекса AQI.","Particle colors are indicative. EPA thresholds use daily averages. AirBallu displays individual readings without calculating AQI."),14,MUTED);
        text(guide,Ui.t("На графиках показаны средние по часам. Цвет линии соответствует метке над числом. На графике частиц «Станция» означает уличный датчик, «Модель» — оценку Open-Meteo / CAMS по выбранным координатам.","Charts show hourly averages. Line colors match the labels. In the particle chart, Station is an outdoor sensor and Model is an Open-Meteo / CAMS estimate at your location."),14,MUTED);
        new AlertDialog.Builder(this).setTitle(Ui.t("Цвета показателей","Reading colors")).setView(scroll)
            .setPositiveButton(Ui.t("Понятно","Got it"),null).show();
    }
    private void bands(LinearLayout guide,String low,String middle,String high){
        LinearLayout row=box(guide,true);
        text(row,low,15,GOOD);text(row,middle,15,AMBER);text(row,high,15,RED);
    }
    private void acHistory(Bridge service) {
        List<Unit> rooms=new ArrayList<>();
        for(Unit u:config)if(u.ac())rooms.add(u);
        String[] names=new String[rooms.size()];
        for(int i=0;i<rooms.size();i++)names[i]=rooms.get(i).name;
        if(rooms.size()==1)showLog(service,rooms.get(0));
        else new AlertDialog.Builder(this).setTitle(Ui.dailyHistory()).setItems(names,
            (d,i)->showLog(service,rooms.get(i))).show();
    }
    private void showLog(Bridge service,Unit u){
        if(service!=Bridge.running)return;
        long now=Recorder.tick();
        List<int[]> log=service.recentAc(u.id,now);
        java.text.SimpleDateFormat clock=new java.text.SimpleDateFormat("HH:mm",Ui.locale());
        String[] lines=new String[log.size()];
        for(int i=0;i<log.size();i++){
            int[] r=log.get(i);
            String fan=r[2]<0?"—":r[2]==0?Ui.automatic():Integer.toString(r[2]);
            String measured=r[3]==Timeline.EMPTY?"—":String.format(Ui.locale(),"%.1f°",r[3]/10.0);
            String set=r[4]>0?r[4]+"°":"—";
            lines[i]=clock.format(new Date((now-r[0])*Timeline.INTERVAL))+"   ·   "+AcState.modeName(r[1])+
                Ui.t("   ·   Датчик ","   ·   Sensor ")+measured+(r[1]==0?"":Ui.t("\nЦель ","\nTarget ")+set+Ui.t("   ·   Обдув ","   ·   Fan ")+fan);
        }
        AlertDialog.Builder dialog=new AlertDialog.Builder(this).setTitle(u.name+Ui.t(" · 24 ч"," · 24 h"));
        if(log.isEmpty())dialog.setMessage(Ui.t("Пока нет замеров. Они сохраняются примерно раз в 5 минут.","No readings yet. Readings are saved about every five minutes."));
        else dialog.setItems(lines,null);
        dialog.setPositiveButton(Ui.close(),null).show();
    }
    private void manage(){
        String[] names=new String[config.size()];
        for(int i=0;i<names.length;i++)names[i]=(config.get(i).ac()?Ui.t("Кондиционер · ","AC · "):Ui.t("Бризер · ","Breezer · "))+config.get(i).name;
        new AlertDialog.Builder(this).setTitle(Ui.t("Изменить комнату","Edit room")).setItems(names,(d,i)->{
            Unit u=config.get(i);
            new AlertDialog.Builder(this).setTitle(names[i])
                .setItems(new String[]{Ui.t("Обновить ссылку или имя","Edit link or name"),Ui.t("Удалить из приложения","Remove from app")},(dialog,choice)->{
                    if(choice==0)add(u);
                    else new AlertDialog.Builder(this).setMessage(Ui.t("Удалить устройство «","Remove device “")+names[i]+Ui.t("»?","”?"))
                        .setPositiveButton(Ui.delete(),(confirm,which)->save(u,false)).setNegativeButton(Ui.cancel(),null).show();
                }).show();
        }).show();
    }
    private void backgroundSettings(){
        boolean restricted=getSystemService(ActivityManager.class).isBackgroundRestricted();
        boolean exempt=getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName());
        String state=restricted?Ui.t("Android ограничивает фоновую работу.","Android restricts background activity."):
            exempt?Ui.t("AirBallu исключён из оптимизации батареи Android.","Android battery optimization is off for AirBallu."):Ui.t("Оптимизация батареи Android включена.","Android battery optimization is on.");
        AlertDialog.Builder dialogBuilder=new AlertDialog.Builder(this).setTitle(Ui.overnight())
            .setMessage(state+Ui.t("\n\nНа realme откройте «Расход заряда батареи» и выберите «Разрешить работу в фоновом режиме». Проверьте этот пункт отдельно от настроек Android.","\n\nOn realme, open Battery usage and choose Allow background activity. Check this separately from Android settings.")+
                Ui.t("\n\nДля сбора через мобильную сеть войдите в Hommyn и оставьте фоновый сбор включённым.","\n\nFor mobile data, sign in to Hommyn and keep collection on.")+
                (exempt?"":Ui.t("\n\nВо время сна Android может ограничить сеть. В настройках оптимизации выберите «Все приложения» → AirBallu → «Не оптимизировать».","\n\nAndroid may restrict network access during sleep. Under battery optimization choose All apps → AirBallu → Don't optimize."))+
                Ui.t("\n\nВо сне резервный опрос запрашивается раз в 15 минут. Android может его задержать. После принудительной остановки или перезагрузки запустите проверку снова.","\n\nDuring sleep a fallback check is requested every 15 minutes. Android may delay it. After a force stop or restart, open the app again."))
            .setPositiveButton(Ui.t("О приложении","About"),(dialog,which)->{
                try{startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:"+getPackageName())));}
                catch(ActivityNotFoundException e){toast(Ui.t("Откройте настройки AirBallu на телефоне","Open AirBallu settings on your phone"));}
            }).setNegativeButton(Ui.close(),null);
        if(!exempt)dialogBuilder.setNeutralButton(Ui.t("Оптимизация","Optimization"),(dialog,which)->{
            try{startActivity(new Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));}
            catch(ActivityNotFoundException|SecurityException e){toast(Ui.t("Откройте настройки батареи Android","Open Android battery settings"));}
        });
        dialogBuilder.show();
    }
    private Switch co2Switch(LinearLayout form,int mask,Co2Rule rule,String title,String description){
        Switch toggle=new Switch(this);
        toggle.setText(title);toggle.setTextSize(17);toggle.setTextColor(LIGHT);
        toggle.setChecked((mask&rule.bit)!=0);
        toggle.setMinHeight(dp(52));toggle.setSwitchPadding(dp(8));
        form.addView(toggle,-1,-2);
        text(form,description,14,MUTED);
        return toggle;
    }
    private void co2Settings(){
        int mask=Bridge.co2Mask(this);
        ScrollView scroll=new ScrollView(this);
        LinearLayout form=box(scroll,false);
        form.setBackgroundColor(PANEL);form.setPadding(dp(20),dp(12),dp(20),dp(16));
        text(form,Ui.t("Раз в 5 минут при свежих показаниях. Выберите правила только на одном телефоне.","Every five minutes with fresh readings. Enable rules on just one phone."),15,MINT);
        Switch reset=co2Switch(form,mask,Co2Rule.RESET,Ui.t("Сброс скорости в «Авто»","Reset Auto fan speed"),
            Ui.t("Ниже 800 ppm, приток с улицы, скорость 7–8. Установить вручную 1 и через 0,7 с вернуть «Авто».","Below 800 ppm with outdoor intake at speed 7–8, set manual speed 1 and return to Auto after 0.7 s."));
        Switch street=co2Switch(form,mask,Co2Rule.INTAKE,Ui.t("Ручной приток → «Авто»","Manual intake → Auto"),
            Ui.t("От 800 ppm при притоке с улицы на скорости 1–5.","At 800 ppm or higher with outdoor intake at speed 1–5."));
        Switch recirc=co2Switch(form,mask,Co2Rule.RECIRC,Ui.t("Рециркуляция → «Авто»","Recirculation → Auto"),
            Ui.t("От 800 ppm при ручной рециркуляции на любой скорости.","At 800 ppm or higher with manual recirculation at any speed."));
        text(form,Ui.t("Выключенные устройства, «Ночь» и «Турбо» не меняются.","Off, Night and Turbo modes are left unchanged."),14,MUTED);
        new AlertDialog.Builder(this).setTitle(Ui.co2Rules()).setView(scroll)
            .setNegativeButton(Ui.cancel(),null).setPositiveButton(Ui.save(),(d,i)->{
                int bits=(reset.isChecked()?Co2Rule.RESET.bit:0)|(street.isChecked()?Co2Rule.INTAKE.bit:0)|
                    (recirc.isChecked()?Co2Rule.RECIRC.bit:0);
                getSharedPreferences("automation",0).edit().putInt("co2Mask",bits).apply();
                draw();
            }).show();
    }
    private void startFailed(){
        starting=false;openAfterStart=-1;
        toast(Bridge.problem);
        if(dial==null||!dial.showing())draw();
    }
    private void recoverRooms(){
        AlertDialog.Builder prompt=new AlertDialog.Builder(this)
            .setMessage(Ui.t("Не удалось открыть хранилище. Проверьте блокировку устройства.","Could not open storage. Check your screen lock."))
            .setNegativeButton(Ui.close(),(d,w)->finish()).setCancelable(false);
        try{
            List<Unit> backup=vault.checkpoint();
            if(!backup.isEmpty()&&Bridge.running==null){
                prompt.setMessage(Ui.t("Не удалось прочитать текущие комнаты. Заменить их проверенной копией? Устройств в копии — ","Cannot read current rooms. Replace them with the verified backup? Devices in backup · ")+backup.size()+".")
                    .setPositiveButton(Ui.restore(),(d,w)->{
                        try{vault.save(backup);recreate();}
                        catch(Exception failed){toast(Ui.t("Не удалось записать копию","Could not write backup"));finish();}
                    });
            }
        }catch(Exception ignored){}
        prompt.show();
    }
    private void checkpoint(){
        try{model.backup=vault.ensureCheckpoint(config.size());}
        catch(Exception e){model.backup=-1;}
    }
    private void network(Bridge b){
        model.saved=config.size();model.running=b!=null;model.wifi=b!=null&&b.hasWifi();
        model.enabled=b!=null&&b.hub.enabled();model.starting=starting;
        model.connected=0;model.rules=Integer.bitCount(Bridge.co2Mask(this));
        if(b!=null)for(Channel c:b.hub.units)if(c.route().connected())model.connected++;
        model.route=b==null?"":b.hub.link();
    }
    void openSettings(){
        if(!screen.equals("settings")&&!config.isEmpty()&&Bridge.running==null)resumeService=true;
        resetExit();openAfterStart=-1;
        homeRequested=false;screen="settings";
        scroll.setVisibility(View.VISIBLE);
        draw();cloud.opened();
    }
    void redrawAccount(){
        if(screen.equals("settings")&&scroll.getVisibility()==View.VISIBLE)draw();
    }
    private void restoreCheckpoint(){
        new AlertDialog.Builder(this).setTitle(Ui.t("Вернуть недостающие устройства?","Restore missing devices?"))
            .setMessage(Ui.t("Сохранённые сейчас комнаты и их ключи останутся без изменений.","Current rooms and their keys will stay unchanged."))
            .setPositiveButton(Ui.t("Вернуть","Restore"),(d,i)->{
                try{restore(vault.checkpoint());}
                catch(Exception e){toast(Ui.t("Не удалось открыть копию","Could not open backup"));}
            }).setNegativeButton(Ui.cancel(),null).show();
    }
    private void hideKeyboard(){
        getSystemService(android.view.inputmethod.InputMethodManager.class)
            .hideSoftInputFromWindow(page.getWindowToken(),0);
    }
    void action(String id){
        hideKeyboard();
        resetExit();
        if(!"login".equals(id)&&!"link".equals(id))settings.clearSecret();
        switch(id){
            case "home": if(!config.isEmpty())showDial(Bridge.running,-2);break;
            case "login": cloud.login(settings.login(),settings.secret());break;
            case "updates":appUpdates.settings();break;
            case "resetLogin":cloud.reset();break;
            case "accountBack":navigateBack();break;
            case "byCode":case "byPassword":cloud.password("byPassword".equals(id),settings.login());break;
            case "google":google();break;
            case "methods":cloud.methods();break;
            case "email":case "phone":cloud.prepare(id);break;
            case "link":cloud.link(settings.login(),settings.secret());break;
            case "linked":toast(Ui.t("Этот контакт уже привязан. Изменить его можно в Hommyn.","This contact is already linked. Change it in Hommyn."));break;
            case "server":cloud.refresh(true);break;
            case "importDevices":cloud.importDevices();break;
            case "names":cloud.names();break;
            case "refresh":cloud.refresh();break;
            case "logout":cloud.logout();break;
            case "reportCloud":transfer.report(cloud.report());break;
            case "rooms":case "backups":case "outdoor":case "diagnostics":
                if(id.equals("rooms"))byRooms=true;
                settings.clearSecret();screen=id;draw();break;
            case "rules":co2Settings();break;
            case "background":backgroundSettings();break;
            case "watch":authorize();break;
        }
    }
    @SuppressWarnings("deprecation")
    @Override public void onBackPressed(){navigateBack();}
    private void navigateBack(){
        if(config==null){finish();return;}
        if(dial!=null&&dial.showing()){dial.back();return;}
        if(!screen.equals("settings")){openSettings();return;}
        if(cloud.back()){resetExit();return;}
        if(settings.collapse()){resetExit();draw();return;}
        if(!config.isEmpty())action("home");
        else exitHome();
    }
    private void subHeader(String title){
        LinearLayout row=box(page,true);
        ImageView back=new ImageView(this);
        back.setImageResource(R.drawable.settings_back);back.setColorFilter(LIGHT);
        back.setBackground(bg(0x13ffffff,24));back.setPadding(dp(12),dp(12),dp(12),dp(12));
        back.setContentDescription(Ui.back());back.setOnClickListener(v->openSettings());
        row.addView(back,dp(48),dp(48));
        text(row,title,25,LIGHT).setPadding(dp(12),0,0,0);
        row.setPadding(0,0,0,dp(12));
    }
    private void roomTab(LinearLayout tabs,String label,boolean selected,Runnable callback){
        TextView t=text(tabs,label,15,selected?DARK:LIGHT);
        t.setGravity(Gravity.CENTER);t.setMinHeight(dp(48));t.setSelected(selected);
        t.setPadding(dp(2),dp(8),dp(2),dp(8));t.setBackground(bg(selected?MINT:Color.TRANSPARENT,24));
        t.setLayoutParams(new LinearLayout.LayoutParams(0,-1,1));
        t.setOnClickListener(v->{if(!starting&&drag==null)callback.run();});
    }
    private void roomRow(List<Unit> units,Bridge service,boolean draggable){
        Unit first=units.get(0);
        LinearLayout row=box(page,true);
        row.setBackground(bg(PANEL,25));row.setPadding(dp(16),dp(15),dp(14),dp(15));
        ((LinearLayout.LayoutParams)row.getLayoutParams()).topMargin=dp(10);
        ImageView handle=new ImageView(this);
        handle.setImageResource(R.drawable.settings_grip);handle.setColorFilter(MUTED);
        handle.setContentDescription(Ui.t("Переместить комнату","Move room"));
        row.addView(handle,dp(22),dp(26));handle.setVisibility(draggable?View.VISIBLE:View.GONE);
        LinearLayout title=box(row,false);
        title.setLayoutParams(new LinearLayout.LayoutParams(0,-2,1));
        title.setPadding(dp(12),0,dp(5),0);
        text(title,first.name,18,LIGHT);
        text(title,units.size()>1?Ui.t("Бризер и сплит","Breezer and AC"):first.ac()?Ui.ac():Ui.breezer(),14,MUTED);
        for(Unit u:units){
            ImageView image=new ImageView(this);
            image.setImageResource(u.ac()?R.drawable.conditioner:R.drawable.breezer);
            row.addView(image,dp(37),dp(37));
        }
        row.setOnClickListener(v->{
            if(starting||service!=Bridge.running)return;
            if(units.size()==1){openUnit(first,service);return;}
            String[] names=new String[units.size()];
            for(int i=0;i<names.length;i++)names[i]=units.get(i).ac()?Ui.ac():Ui.breezer();
            new AlertDialog.Builder(this).setTitle(first.name).setItems(names,(d,i)->openUnit(units.get(i),service)).show();
        });
        if(draggable&&!starting)installDrag(row,first);
    }
    private void openUnit(Unit u,Bridge service){
        int pos=config.indexOf(u);
        if(pos<0||starting||service!=Bridge.running)return;
        if(service==null){openAfterStart=pos;start(false);}
        else showDial(service,pos);
    }
    private void roomPage(Bridge b){
        subHeader(Ui.devices());
        if(!config.isEmpty()){
            LinearLayout tabs=box(page,true);
            tabs.setBackground(bg(0xff192431,28));tabs.setPadding(dp(4),dp(4),dp(4),dp(4));
            tabs.setMinimumHeight(dp(56));tabs.setBaselineAligned(false);
            roomTab(tabs,Ui.rooms(),byRooms,()->{byRooms=true;draw();});
            if(Unit.count(config,Unit.BREEZER)>0)roomTab(tabs,Ui.t("Бризеры","Breezers"),!byRooms&&!acPage,()->selectPage(false));
            if(Unit.count(config,Unit.AC)>0)roomTab(tabs,Ui.t("Сплиты","ACs"),!byRooms&&acPage,()->selectPage(true));
        }
        int count=Unit.count(config,acPage?Unit.AC:Unit.BREEZER);
        if(byRooms){
            List<List<Unit>> rooms=RoomOrder.groups(config);
            for(List<Unit> room:rooms)roomRow(room,b,rooms.size()>1);
            count=rooms.size();
        }else for(int i=0;i<config.size();i++)if(config.get(i).ac()==acPage)cardFor(i,b);
        if(count>1){
            TextView tip=text(page,Ui.t("Удерживайте и перетаскивайте. Порядок комнат общий для всех устройств.","Hold and drag to reorder. All device types share the same room order."),14,MUTED);
            tip.setPadding(dp(6),dp(13),dp(6),dp(9));
        }
        if(b!=null&&!byRooms&&acPage&&count>0)button(page,Ui.dailyHistory(),SOFT,()->acHistory(b));
        if(config.isEmpty())text(page,Ui.t("В Hommyn откройте нужное устройство и выберите «Настройки» → «Управление доступом» → «Поделиться».","In Hommyn, open your device and choose Settings → Access control → Share."),15,MUTED);
        if(config.size()<8)button(page,Ui.t("Добавить устройство","Add device"),MINT,()->add(null));
        if(!config.isEmpty())button(page,Ui.t("Изменить ссылку или комнату","Edit link or room"),SOFT,this::manage);
        button(page,Ui.t("Получить устройства по ссылке","Receive devices by link"),SOFT,transfer::paste);
        if(!config.isEmpty())button(page,Ui.t("Передать устройства ссылкой","Share devices by link"),SOFT,transfer::share);
    }
    private void backupPage(Bridge b){
        subHeader(Ui.backup());
        if(model.backup!=0){
            LinearLayout local=card();
            text(local,Ui.t("На этом телефоне","On this phone"),20,LIGHT);
            text(local,model.backup<0?Ui.t("Не удалось проверить копию. Сохраните комнаты в файл.","Could not check the backup. Save your rooms to a file."):
                Ui.t("В копии до входа в облако сохранено устройств — ","Devices backed up before sign-in · ")+model.backup+Ui.t(". При удалении AirBallu эта копия тоже удалится.",". Uninstalling AirBallu also deletes this copy."),15,MUTED);
            if(model.backup>0)button(local,Ui.t("Вернуть недостающие устройства","Restore missing devices"),SOFT,this::restoreCheckpoint);
            if(model.backup<0)button(local,Ui.t("Проверить ещё раз","Check again"),SOFT,()->{checkpoint();draw();});
        }
        LinearLayout file=card();
        text(file,Ui.t("Файл с паролем","Password-protected file"),20,LIGHT);
        text(file,Ui.t("В файл войдут текущие комнаты и ключи устройств. История, правила и вход Hommyn останутся на этом телефоне.","The file includes room names and device keys. History, rules and your Hommyn session stay on this phone."),15,MUTED);
        if(!config.isEmpty())button(file,Ui.t("Сохранить комнаты","Save rooms"),MINT,()->transfer.password(null));
        button(file,Ui.restoreFile(),SOFT,transfer::restore);
    }
    private void diagnostics(Bridge b){
        subHeader(Ui.diagnostics());
        LinearLayout info=card();
        text(info,"AirBallu  "+BuildConfig.VERSION_NAME,20,LIGHT);
        if(b!=null){
            text(info,b.status+" · "+b.searchStatus(),15,MUTED);
            if(model.connected<config.size()&&b.canSample())button(info,b.hasWifi()?Ui.t("Повторить поиск","Search again")
                :Ui.t("Повторить подключение","Reconnect"),SOFT,b::retry);
        }else if(!Bridge.problem.isEmpty())text(info,Bridge.problem,15,GOLD);
        text(info,Ui.t("Бризеры · ","Breezers · ")+background.latest(false),14,MUTED);
        text(info,background.cloudReading(),14,MUTED);
        text(info,Ui.t("Сплиты · ","ACs · ")+background.latest(true),14,MUTED);
        button(info,Ui.loginReport(),SOFT,()->action("reportCloud"));
        button(info,Ui.t("Отчёт о работе устройств","Device report"),SOFT,transfer::report);
        if(b==null)button(page,Ui.t("Демо · 8 устройств","Demo · 8 devices"),SOFT,()->showDial(null,-1));
    }
    void draw(){
        if(config==null||isDestroyed())return;
        Bridge b=Bridge.running;
        network(b);
        if(!bothPages())acPage=Unit.count(config,Unit.AC)>0;
        String key=screen+(screen.equals("rooms")?(byRooms?"-rooms":acPage?"-ac":"-br"):"")+
            (screen.equals("settings")&&model.methods?"-methods"+model.linking:"");
        int offset=key.equals(screenKey)?scroll.getScrollY():0;screenKey=key;
        SharedPreferences readings=getSharedPreferences("readings",0);
        if(screen.equals("settings")&&(!model.loggedIn||model.methods)&&scroll.getVisibility()==View.VISIBLE)
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
        if(screen.equals("settings")){
            if(model.backup==0&&model.saved>0)checkpoint();
            model.canWatch=!BuildConfig.WATCH_PEER.isEmpty();
            model.area=!Outdoor.configured(readings)?Ui.t("Адрес не задан","No address set"):
                readings.getBoolean("outdoor",false)?Ui.t("По выбранному адресу","Selected location"):Ui.t("Сбор выключен","Collection off");
            settings.draw(model);
        }else{
            page.removeAllViews();
            switch(screen){
                case "rooms":roomPage(b);break;
                case "diagnostics":diagnostics(b);break;
                case "backups":backupPage(b);break;
                case "outdoor":outdoor(b,readings);break;
            }
        }
        scroll.post(()->scroll.scrollTo(0,offset));
    }
    private void outdoor(Bridge b,SharedPreferences readings){
        subHeader(Ui.outdoor());
        android.content.res.Configuration config=new android.content.res.Configuration();
        config.setLocale(Ui.locale());
        Context labels=createConfigurationContext(config);
        button(page,Ui.t("Как читать цвета","Reading colors"),SOFT,this::explainAir);
        LinearLayout cityCard=card();
        CheckBox city=new CheckBox(this);
        city.setText(labels.getString(R.string.outdoor));city.setTextColor(LIGHT);
        boolean placed=Outdoor.configured(readings);
        city.setEnabled(placed);city.setChecked(placed&&readings.getBoolean("outdoor",false));
        city.setOnCheckedChangeListener((box,on)->{readings.edit().putBoolean("outdoor",on).apply();locationChanged();});
        cityCard.addView(city,-1,-2);
        button(cityCard,Ui.t("Указать адрес или координаты","Set address or coordinates"),SOFT,()->Place.edit(this,readings));
        text(cityCard,placed?new Outdoor(readings).area:Ui.t("Адрес не задан. Уличные данные не запрашиваются.","Set an address to request outdoor readings."),14,MINT);
        if(placed)button(cityCard,Ui.t("Сбросить адрес","Clear address"),SOFT,()->{Outdoor.reset(readings);locationChanged();});
        text(cityCard,Ui.t("Раз в час ищем уличный датчик в 30 км. Sensor.Community получает границы района. Open-Meteo получает округлённые координаты, если нет измерений.","Once an hour we look for a sensor within 30 km. Sensor.Community receives the area bounds. If readings are missing and model data is enabled, Open-Meteo receives rounded coordinates."),13,MUTED);
        CheckBox model=new CheckBox(this);
        model.setText(labels.getString(R.string.model));model.setTextColor(LIGHT);
        model.setChecked(readings.getBoolean("model",true));
        model.setOnCheckedChangeListener((box,on)->{readings.edit().putBoolean("model",on).remove("attempt").remove("sensor").remove("source").apply();locationChanged();});
        cityCard.addView(model,-1,-2);
        if(placed)text(cityCard,readings.getString("source",Ui.t("Источник определится при сборе","Source pending")),14,MUTED);
        button(cityCard,Ui.t("Очистить историю","Clear history"),SOFT,()->new AlertDialog.Builder(this).setMessage(Ui.t("Удалить все сохранённые замеры?","Delete all saved readings?"))
            .setPositiveButton(Ui.delete(),(dialog,i)->updateAfterPause(()->{readings.edit().remove("day").remove("attempt").remove("source").remove("sensor").apply();background.clear();draw();toast(Ui.t("История очищена","History cleared"));}))
            .setNegativeButton(Ui.cancel(),null).show());
    }
    private void save(Unit u,boolean add) {
        if(starting||Bridge.running!=null){updateAfterPause(()->save(u,add));return;}
        try {
            List<Unit> copy=new ArrayList<>(config);
            if(add){
                int pos=-1;
                for(int i=0;i<copy.size();i++)if(copy.get(i).id.equals(u.id))pos=i;
                if(pos>=0)copy.set(pos,u);else if(Unit.count(copy,u.type)<4)copy.add(u);else return;
                copy=RoomOrder.arrange(copy);
            }else copy.remove(u);
            vault.save(copy);config=copy;cloud.roomsChanged();if(add)acPage=u.ac();Trace.add(Trace.Event.SAVED,config.size());draw();
        } catch(Exception e) { toast(Ui.t("Ошибка хранилища","Storage error")); }
    }
    private void add(Unit original) {
        LinearLayout form=box(null,false); form.setPadding(dp(24),dp(10),dp(24),0);
        EditText room=new EditText(this), link=new EditText(this);
        link.setHint(original==null?Ui.t("Ссылка Hommyn","Hommyn link"):Ui.t("Новая ссылка, если нужна","New link if needed")); link.setSingleLine(true);
        link.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        link.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        link.setSaveEnabled(false); form.addView(link,-1,-2);
        String initial=original==null?"":original.name;
        room.setHint(Ui.t("Комната, до 32 знаков","Room, up to 32 characters"));room.setSingleLine(true);room.setText(initial);form.addView(room,-1,-2);
        link.addTextChangedListener(new TextWatcher(){
            String last=initial;
            public void beforeTextChanged(CharSequence s,int start,int count,int after){}
            public void onTextChanged(CharSequence s,int start,int before,int count){}
            public void afterTextChanged(Editable s){
                String current=room.getText().toString().trim();
                if(!current.isEmpty()&&!current.equals(last))return;
                String value=Unit.roomFromLink(s.toString());
                last=value.isEmpty()?initial:value;
                if(!last.equals(current)){room.setText(last);room.setSelection(last.length());}
            }
        });
        text(form,Ui.t("Бризер или кондиционер определится по ссылке. Для показа притока названия комнат должны совпадать.","The link identifies the device type. Use matching room names to share intake readings."),14,MINT);
        text(form,Ui.t("Вставьте ссылку целиком. Она даёт доступ к устройству. Очистите буфер после вставки.","Paste the full link. It gives access to the device. Clear the clipboard after pasting."),14,MUTED);
        AlertDialog dialog=new AlertDialog.Builder(this).setTitle(original==null?Ui.t("Новое устройство","New device"):Ui.t("Изменить устройство","Edit device")).setView(form)
            .setPositiveButton(original==null?Ui.add():Ui.save(),null).setNegativeButton(Ui.cancel(),null).create();
        dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        dialog.show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            try {
                Unit u=Unit.edit(original,room.getText().toString(),link.getText().toString());
                for(Unit known:config) if(known!=original){
                    if(known.mac.equals(u.mac))throw new IllegalArgumentException(Ui.t("Устройство уже добавлено. Выберите «Изменить ссылку или комнату».","Already added. Select Edit link or room."));
                    if(known.conflicts(u))throw new IllegalArgumentException(Ui.t("Такая комната уже есть. Укажите другое название.","Room already exists. Choose another name."));
                }
                if(original==null && Unit.count(config,u.type)>=4)
                    throw new IllegalArgumentException(u.ac()?Ui.t("Уже добавлены 4 кондиционера","Already added four ACs"):Ui.t("Уже добавлены 4 бризера","Already added four breezers"));
                link.setText(""); save(u,true); dialog.dismiss();
            } catch(IllegalArgumentException ex) {Trace.add(Trace.Event.LINK_INVALID);toast(ex.getMessage());}
        });
    }
    private void authorize() {
        AuthClient auth=HiWear.getAuthClient(this);
        auth.checkPermission(Permission.DEVICE_MANAGER).addOnSuccessListener(ok -> {
            if(Boolean.TRUE.equals(ok)) { start(true); return; }
            auth.requestPermission(new AuthCallback(){
                public void onOk(Permission[] granted) {
                    auth.checkPermission(Permission.DEVICE_MANAGER).addOnSuccessListener(allowed -> {
                        if(Boolean.TRUE.equals(allowed)) start(true); else toast(Ui.t("Нет разрешения Wear Engine","Wear Engine permission missing"));
                    }).addOnFailureListener(e -> toast(Ui.t("Проверьте Huawei Health","Check Huawei Health")));
                }
                public void onCancel() { runOnUiThread(()->toast(Ui.t("Доступ не предоставлен","Access not granted"))); }
            },Permission.DEVICE_MANAGER).addOnFailureListener(e -> toast(Ui.t("Проверьте доступ Wear Engine","Check Wear Engine permissions")));
        }).addOnFailureListener(e -> toast(Ui.t("Проверьте Huawei Health и регистрацию Wear Engine","Check Huawei Health and Wear Engine registration")));
    }
    private void start(boolean watch) {
        if(starting||config.isEmpty()||Bridge.running!=null)return;
        Trace.clear(); Bridge.problem="";
        try{
            starting=true;if(dial==null||!dial.showing())draw();
            startForegroundService(new Intent(this,Bridge.class).putExtra("watch",watch||getSharedPreferences("session",0).getBoolean("watch",false)));
            timer.postDelayed(()->{
                if(starting&&Bridge.running==null){
                    starting=false;openAfterStart=-1;
                    if(Bridge.problem.isEmpty())Bridge.problem=Ui.t("Служба не запустилась","Service did not start");
                    Trace.add(Trace.Event.SERVICE_ERROR,0);startFailed();
                }
            },5500);
        }catch(RuntimeException e){
            starting=false;Trace.add(Trace.Event.SERVICE_ERROR,3);
            openAfterStart=-1;Bridge.problem=Ui.t("Не удалось запустить службу","Could not start service");startFailed();return;
        }
        if(Build.VERSION.SDK_INT>=33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},7);
    }
}
