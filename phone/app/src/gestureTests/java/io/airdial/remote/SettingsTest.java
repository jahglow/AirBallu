package io.airdial.remote;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.os.Looper;
import android.view.View;
import android.widget.LinearLayout;
import java.io.*;
import java.util.*;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.*;
import org.robolectric.util.ReflectionHelpers;
import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=36,qualifiers="ru-rRU-w412dp-h900dp-xxhdpi",shadows=SettingsTest.MemoryKey.class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
public class SettingsTest {
    ActivityController<MainActivity> controller;
    MainActivity owner;
    LinearLayout page;
    @Implements(value=Vault.class,isInAndroidSdk=false)
    public static class MemoryKey {
        // Only the Android hardware provider is replaced. AES/GCM and preferences are real.
        @Implementation protected javax.crypto.SecretKey key(){
            return new javax.crypto.spec.SecretKeySpec(new byte[32],"AES");
        }
    }
    Vault vault;
    @Before public void setup()throws Exception{
        List<Unit> rooms=new ArrayList<>();
        for(int t:new int[]{59,20})for(String name:new String[]{"Кабинет","Большая детская","Малая детская","Спальня"}){
            String key="0000000"+rooms.size();
            rooms.add(new Unit(key,name,"cafe"+key,new byte[16],t));
        }
        vault=new Vault(RuntimeEnvironment.getApplication());
        vault.save(rooms);
        Bridge.running=null;
        controller=Robolectric.buildActivity(MainActivity.class).setup();
        owner=controller.get();
        page=ReflectionHelpers.getField(owner,"page");
        shadowOf(Looper.getMainLooper()).idle();
    }
    @After public void close(){
        if(controller!=null)controller.pause().stop().destroy();
        Bridge.running=null;
    }
    void capture(String name,int width) throws Exception {
        int w=owner.dp(width),h=owner.dp(890);
        page.measure(View.MeasureSpec.makeMeasureSpec(w,View.MeasureSpec.EXACTLY),
                     View.MeasureSpec.makeMeasureSpec(0,View.MeasureSpec.UNSPECIFIED));
        page.layout(0,0,w,page.getMeasuredHeight());
        Bitmap bm=Bitmap.createBitmap(w,Math.max(page.getHeight(),h),Bitmap.Config.ARGB_8888);
        Canvas canvas=new Canvas(bm);
        canvas.drawColor(0xff080e16);
        page.draw(canvas);
        File file=new File("build/screens/"+name+".png");
        file.getParentFile().mkdirs();
        try(FileOutputStream dst=new FileOutputStream(file)){assertTrue(bm.compress(Bitmap.CompressFormat.PNG,100,dst));}
        bm.recycle();
    }
    @Test @Config(qualifiers="en-rUS-w412dp-h900dp-xxhdpi")
    public void englishScreenKeepsOriginalRoomNames()throws Exception{
        ReflectionHelpers.<Dial>getField(owner,"dial").close();
        owner.openSettings();
        assertNotNull(find(page,"Devices and rooms"));
        assertNotNull(find(page,"Get code"));
        capture("english",412);
        View entry=find(page,"App updates");
        while(!entry.isClickable())entry=(View)entry.getParent();
        assertTrue(entry.performClick());
        android.app.AlertDialog update=org.robolectric.shadows.ShadowAlertDialog.getLatestAlertDialog();
        assertTrue(update.isShowing());
        assertFalse(update.getListView().isItemChecked(0));
        update.cancel();
        owner.action("rooms");
        assertNotNull(find(page,"Кабинет"));
        assertNotNull(find(page,"ACs"));
    }
    private android.content.pm.PackageInfo installed(long code,int signer){
        android.content.pm.PackageInfo p=new android.content.pm.PackageInfo();
        p.packageName=BuildConfig.APPLICATION_ID;p.versionName="1.0.0";p.setLongVersionCode(code);
        p.signingInfo=new android.content.pm.SigningInfo();
        shadowOf(p.signingInfo).setSignatures(new android.content.pm.Signature[]{
            new android.content.pm.Signature(new byte[]{(byte)signer})});
        return p;
    }
    @Test public void updatesRequireTheExactSigningKeyPackageAndVersion(){
        android.content.pm.PackageInfo now=installed(24,1),update=installed(25,1);
        assertTrue(AppUpdates.matches(update,now,"1.0.0"));
        assertFalse(AppUpdates.matches(installed(25,2),now,"1.0.0"));
        assertFalse(AppUpdates.matches(installed(24,1),now,"1.0.0"));
        assertFalse(AppUpdates.matches(update,now,"1.0.1"));
        update.packageName="org.example.other";
        assertFalse(AppUpdates.matches(update,now,"1.0.0"));
    }
    @Test public void pairedUpdatesRequireTheSameHuaweiAppAndWatchKey(){
        android.content.pm.PackageInfo update=installed(26,1);
        String required="paired-v1-test";
        assertTrue(AppUpdates.compatiblePairing(update,"phone"));
        assertFalse(AppUpdates.compatiblePairing(update,required));
        update.applicationInfo=new android.content.pm.ApplicationInfo();
        update.applicationInfo.metaData=new android.os.Bundle();
        assertFalse(AppUpdates.compatiblePairing(update,required));
        for(String id:new String[]{"phone","paired-v1-other","paired-v1-test"}){
            update.applicationInfo.metaData.putString("io.airdial.remote.PAIRING_ID",id);
            assertEquals(id.equals(required),AppUpdates.compatiblePairing(update,required));
            assertTrue(AppUpdates.compatiblePairing(update,"phone"));
        }
    }
    @Test public void primarySystemLocaleWinsOverJavaDefault(){
        Locale previous=Locale.getDefault();
        try{
            Locale.setDefault(Locale.US);
            ((AirBalluApp)owner.getApplication()).syncLanguage();
            assertFalse(Ui.english());
            assertEquals("dial.html",Dial.asset(false));
            assertEquals("demo.html",Dial.asset(true));
            assertEquals("Ночь",State.modeName(3));
            assertEquals("Холод",AcState.modeName(2));
            Ui.useSystemLanguage(Locale.FRANCE);
            assertEquals("dial-en.html",Dial.asset(false));
            assertEquals("demo-en.html",Dial.asset(true));
            assertEquals("Night",State.modeName(3));
            assertEquals("Cool",AcState.modeName(2));
            Ui.useSystemLanguage(Locale.forLanguageTag("ru-KZ"));
            assertEquals("Ночь",State.modeName(3));
        }finally{
            Locale.setDefault(previous);
            ((AirBalluApp)owner.getApplication()).syncLanguage();
        }
    }
    @Test @Config(qualifiers="fr-rFR-w412dp-h900dp-xxhdpi")
    public void nonRussianSystemUsesEnglish(){
        ReflectionHelpers.<Dial>getField(owner,"dial").close();
        owner.openSettings();
        assertNotNull(find(page,"Devices and rooms"));
        assertEquals("dial-en.html",Dial.asset(false));
        owner.action("outdoor");
        assertNotNull(find(page,"Outdoor PM2.5 and PM10"));
    }
    @Test public void frozenCopySurvivesEditsLogoutAndRelaunch()throws Exception{
        List<Unit> rooms=vault.read();
        assertEquals(8,vault.checkpoint().size());
        String original=owner.getSharedPreferences("precloud_v1",0).getString("units","");
        assertEquals(original,owner.getSharedPreferences("private",0).getString("units",""));
        assertFalse(original.contains("Кабинет"));
        vault.session("session-test");
        assertEquals("session-test",vault.session());
        assertFalse(owner.getSharedPreferences("hommyn_v1",0).getString("access","").contains("session-test"));
        vault.save(rooms.subList(1,rooms.size()));
        controller.recreate();
        owner=controller.get();
        vault.session("");
        assertEquals("",vault.session());
        assertEquals(7,owner.rooms().size());assertEquals(8,vault.checkpoint().size());
        assertEquals(original,owner.getSharedPreferences("precloud_v1",0).getString("units",""));
        owner.restore(vault.checkpoint());assertEquals(8,vault.read().size());
        owner.restore(vault.checkpoint());assertEquals(8,vault.read().size());
        owner.getSharedPreferences("hommyn_v1",0).edit().putString("access",original).apply();
        assertThrows(Exception.class,()->vault.session());
        assertEquals(8,vault.read().size());
    }
    @Test public void damagedLiveCopyCanBeRecoveredOnlyAfterConfirmation()throws Exception{
        owner.getSharedPreferences("private",0).edit().putString("units","damaged").commit();
        controller.recreate();
        android.app.AlertDialog prompt=org.robolectric.shadows.ShadowAlertDialog.getLatestAlertDialog();
        assertTrue(prompt.isShowing());
        assertThrows(Exception.class,()->vault.read());
        assertEquals(8,vault.checkpoint().size());
        assertTrue(prompt.getButton(android.app.AlertDialog.BUTTON_POSITIVE).performClick());
        shadowOf(Looper.getMainLooper()).idle();
        assertEquals(8,vault.read().size());
    }
    @Test public void connectedHomeKeepsItsOwnWindow()throws Exception{
        Dial initial=ReflectionHelpers.getField(owner,"dial");
        assertNotNull(initial);assertTrue(initial.showing());
        assertEquals(View.INVISIBLE,((View)page.getParent()).getVisibility());
        Bridge.running=new Bridge();
        Bridge.running.hub=new Hub(owner.rooms());
        Bridge.running.hub.enable(true);
        shadowOf(Looper.getMainLooper()).idleFor(java.time.Duration.ofMillis(900));
        assertSame(initial,ReflectionHelpers.getField(owner,"dial"));
        assertSame(Bridge.running,ReflectionHelpers.getField(initial,"service"));
        assertTrue(initial.showing());
        assertEquals(View.INVISIBLE,((View)page.getParent()).getVisibility());
        controller.pause().stop();
        assertTrue(ReflectionHelpers.<Boolean>getField(initial,"paused"));
        controller.restart().start().resume();shadowOf(Looper.getMainLooper()).idle();
        assertFalse(ReflectionHelpers.<Boolean>getField(initial,"paused"));
        assertSame(initial,ReflectionHelpers.getField(owner,"dial"));
    }
    private void waitForResult(SettingsView.Model m)throws Exception{
        for(int i=0;i<180&&m.busy;i++){
            Thread.sleep(8);shadowOf(Looper.getMainLooper()).idle();
        }
        assertFalse(m.busy);
    }
    @Test public void namesPreviewNeedsExplicitSelectionAndApply()throws Exception{
        ReflectionHelpers.<Dial>getField(owner,"dial").close();
        owner.openSettings();
        SettingsView.Model m=ReflectionHelpers.getField(owner,"model");
        m.loggedIn=m.loaded=true;m.matched=1;
        m.devices=Collections.singletonList(new HommynClient.Device("Ballu","Дом","Другая",59,true,owner.rooms().get(0)));
        owner.redrawAccount();
        assertTrue(find(page,"Названия в Hommyn").performClick());
        android.app.AlertDialog dialog=org.robolectric.shadows.ShadowAlertDialog.getLatestAlertDialog();
        assertTrue(dialog.isShowing());
        View root=dialog.getWindow().getDecorView();
        android.widget.CheckBox room=(android.widget.CheckBox)find(root,"Комнаты");
        android.widget.CheckBox names=(android.widget.CheckBox)find(root,"Названия приборов");
        assertTrue(room.isChecked());assertFalse(names.isChecked());
        room.performClick();
        assertFalse(dialog.getButton(android.app.AlertDialog.BUTTON_POSITIVE).isEnabled());
        names.performClick();
        assertTrue(dialog.getButton(android.app.AlertDialog.BUTTON_POSITIVE).isEnabled());
        dialog.cancel();assertFalse(m.busy);
    }
    @Test public void acceptsPasswordOnlyOnPasswordChallengeAndPreservesSavedRooms()throws Exception{
        Dial dial=ReflectionHelpers.getField(owner,"dial");
        dial.close();
        owner.openSettings();
        SettingsView.Model m=ReflectionHelpers.getField(owner,"model");
        SettingsView view=ReflectionHelpers.getField(owner,"settings");
        assertEquals(8,m.backup);
        String saved=owner.getSharedPreferences("private",0).getString("units","");
        List<String> submissions=new ArrayList<>();
        HommynClient fake=new HommynClient((step,body,bearer)->{
            switch(step){
                case START:return new HommynClient.Reply(200,"{\"session\":\"a\",\"challenge\":\"SMS_CODE\"}");
                case VERIFY:submissions.add(body.optString("response"));return new HommynClient.Reply(200,"{\"access_token\":\"fake-session\"}");
                default:return new HommynClient.Reply(200,"{\"cafe00000000\":{\"type\":59,\"place\":{\"room\":\"Кабинет\"}}}");
            }
        },new org.json.JSONObject());
        ReflectionHelpers.<CloudAccount>getField(owner,"cloud").close();
        CloudAccount account=new CloudAccount(owner,vault,m,fake);
        ReflectionHelpers.setField(owner,"cloud",account);
        assertTrue(find(page,"Войти с паролем").performClick());
        android.widget.EditText contact=ReflectionHelpers.getField(view,"login");
        android.widget.EditText secret=ReflectionHelpers.getField(view,"secret");
        assertFalse(secret.isSaveEnabled());
        contact.setText("test@example.com");secret.setText("fake-password");
        shadowOf(Looper.getMainLooper()).idleFor(java.time.Duration.ofSeconds(2));
        assertEquals("fake-password",view.secret());
        assertTrue(find(page,"Войти").performClick());waitForResult(m);
        assertEquals("SMS_CODE",m.challenge);assertTrue(submissions.isEmpty());assertEquals("",view.secret());
        ReflectionHelpers.<android.widget.EditText>getField(view,"secret").setText("0012");
        assertTrue(find(page,"Подтвердить").performClick());waitForResult(m);
        assertEquals(Collections.singletonList("0012"),submissions);
        assertEquals(1,m.matched);assertTrue(m.loggedIn&&m.loaded);assertEquals("fake-session",vault.session());
        assertFalse(account.report().contains("Кабинет"));
        assertEquals(saved,owner.getSharedPreferences("private",0).getString("units",""));
        assertTrue(find(page,"Выйти").performClick());assertEquals("",vault.session());
        assertEquals(8,vault.read().size());assertNotNull(find(page,"Получить код"));
    }
    @Test public void nestedBackAndTwoStepExit()throws Exception{
        ReflectionHelpers.<Dial>getField(owner,"dial").close();
        owner.openSettings();
        owner.action("backups");
        owner.onBackPressed();
        assertNotNull(find(page,"Получить код"));
        owner.action("byPassword");assertNotNull(find(page,"Войти"));
        owner.onBackPressed();assertNotNull(find(page,"Получить код"));
        owner.onBackPressed();
        assertTrue(ReflectionHelpers.<Dial>getField(owner,"dial").showing());
        owner.exitHome();
        assertFalse(owner.isFinishing());
        assertTrue(org.robolectric.shadows.ShadowToast.getTextOfLatestToast().toString().contains("повторите жест"));
        shadowOf(Looper.getMainLooper()).idleFor(java.time.Duration.ofSeconds(3));
        owner.exitHome();assertFalse(owner.isFinishing());
        owner.exitHome();assertTrue(owner.isFinishing());
    }
    @Test public void newInstallBackAndProfileSteps()throws Exception{
        vault.save(Collections.emptyList());controller.recreate();
        owner=controller.get();page=ReflectionHelpers.getField(owner,"page");
        SettingsView.Model m=ReflectionHelpers.getField(owner,"model");
        SettingsView view=ReflectionHelpers.getField(owner,"settings");
        HommynClient fake=new HommynClient((step,body,bearer)->{
            switch(step){
                case START:return new HommynClient.Reply(200,"{\"session\":\"r\",\"challenge\":\"EMAIL_CODE\"}");
                case VERIFY:return new HommynClient.Reply(200,"{\"access_token\":\"user-test\"}");
                case PROFILE:return new HommynClient.Reply(200,"{\"email\":\"test@example.org\"}");
                case LINK:return new HommynClient.Reply(200,"{\"session\":\"l\",\"challenge\":\"SMS_CODE\"}");
                default:return new HommynClient.Reply(200,"{}");
            }
        },new org.json.JSONObject());
        ReflectionHelpers.<CloudAccount>getField(owner,"cloud").close();
        CloudAccount account=new CloudAccount(owner,vault,m,fake);
        ReflectionHelpers.setField(owner,"cloud",account);
        ReflectionHelpers.<android.widget.EditText>getField(view,"login").setText("test@example.org");
        assertTrue(find(page,"Получить код").performClick());waitForResult(m);
        assertEquals("EMAIL_CODE",m.challenge);
        owner.onBackPressed();assertNotNull(find(page,"Получить код"));
        assertTrue(find(page,"Получить код").performClick());waitForResult(m);
        ReflectionHelpers.<android.widget.EditText>getField(view,"secret").setText("0123");
        assertTrue(find(page,"Подтвердить").performClick());waitForResult(m);
        assertTrue(m.loggedIn);
        owner.action("methods");waitForResult(m);
        assertNotNull(find(page,"Способы входа"));assertTrue(m.profile.phone.isEmpty());
        owner.action("phone");
        ReflectionHelpers.<android.widget.EditText>getField(view,"login").setText("+70000000000");
        assertTrue(find(page,"Получить код").performClick());waitForResult(m);
        assertNotNull(find(page,"Подтвердить привязку"));
        owner.onBackPressed();assertNotNull(find(page,"Получить код"));
        owner.onBackPressed();assertNotNull(find(page,"Способы входа"));
        owner.onBackPressed();assertNotNull(find(page,"Выйти"));
        owner.onBackPressed();assertFalse(owner.isFinishing());
        owner.onBackPressed();assertTrue(owner.isFinishing());
    }
    @Test public void screens() throws Exception {
        ReflectionHelpers.<Dial>getField(owner,"dial").close();
        owner.openSettings();owner.action("rooms");capture("rooms",412);capture("compact",320);owner.selectPage(false);capture("types",412);
        SettingsView view=new SettingsView(owner,page,k->{});
        SettingsView.Model m=new SettingsView.Model();
        m.area="Адрес не задан";m.route="Wi-Fi";
        view.draw(m);capture("welcome",412);
        m.saved=m.backup=8;
        view.draw(m);capture("login",412);capture("narrow",320);
        m.password=true;view.draw(m);capture("password",412);m.password=false;
        m.running=m.wifi=m.enabled=m.loggedIn=m.loaded=true;
        m.connected=m.matched=8;
        m.devices=new ArrayList<>();
        for(Unit u:owner.rooms())m.devices.add(new HommynClient.Device(u.ac()?"Ballu Olympio Legend":"Ballu ASP-200S","Мой дом",u.name,u.type,true));
        view.draw(m);capture("account",412);
        View label=find(page,"Устройства в Hommyn");
        assertNotNull(label);
        ((View)label.getParent()).performClick();capture("cloud",412);
        m.serverOnly=true;m.eligible=8;view.draw(m);capture("server",412);
        m.serverOnly=false;
        m.methods=true;
        m.profile=new HommynClient.Profile(new org.json.JSONObject().put("email","test@example.com")
            .put("identities",new org.json.JSONObject().put("accounts.google.com","present")));
        view.draw(m);capture("methods",412);
        m.linking="phone";view.draw(m);capture("link",412);
    }
    private static View find(View view,String text){
        if(view instanceof android.widget.TextView&&text.contentEquals(((android.widget.TextView)view).getText()))return view;
        if(view instanceof android.view.ViewGroup){
            android.view.ViewGroup parent=(android.view.ViewGroup)view;
            for(int i=0;i<parent.getChildCount();i++){
                View found=find(parent.getChildAt(i),text);if(found!=null)return found;
            }
        }
        return null;
    }
}
