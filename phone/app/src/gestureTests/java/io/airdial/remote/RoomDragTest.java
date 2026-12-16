package io.airdial.remote;

import android.content.ClipData;
import android.os.Looper;
import android.text.Spanned;
import android.view.DragEvent;
import android.view.View;
import android.view.ViewGroup;
import android.widget.TextView;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.*;
import org.robolectric.shadows.ShadowView;
import org.robolectric.util.ReflectionHelpers;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=36,qualifiers="ru-rRU",shadows={RoomDragTest.LocalDrag.class, RoomDragTest.MemoryVault.class})
public class RoomDragTest {
    // Replace the system drag window only. Activity, card listeners and view dispatch are real.
    @Implements(View.class)
    public static class LocalDrag extends ShadowView {
        static Object state;
        @Implementation protected static boolean startDragAndDrop(ClipData data, View.DragShadowBuilder shadow,
                                                            Object localState, int flags) {
            state=localState;
            return true;
        }
    }

    @Implements(value=Vault.class,isInAndroidSdk=false)
    public static class MemoryVault {
        static List<Unit> saved;
        @Implementation protected List<Unit> read(){return new ArrayList<>(saved);}
        @Implementation protected void save(List<Unit> rooms){saved=new ArrayList<>(rooms);}
    }

    private ActivityController<MainActivity> controller;
    private MainActivity activity;
    private ViewGroup page;

    @Before public void setup(){
        MemoryVault.saved=Arrays.asList(unit("A",59),unit("B",59),unit("C",59),unit("D",20),unit("E",20));
        Bridge.running=new Bridge();
        Bridge.running.hub=new Hub(MemoryVault.saved);
        controller=Robolectric.buildActivity(MainActivity.class).setup();
        activity=controller.get();
        page=ReflectionHelpers.getField(activity,"page");
        idle();
        activity.action("rooms");activity.selectPage(false);idle();
    }

    @After public void close(){
        if(controller!=null)controller.pause().stop().destroy();
        Bridge.running=null;
        LocalDrag.state=null;
    }

    private static Unit unit(String name,int type){return new Unit(name,name,"",new byte[16],type);}
    private static void idle(){shadowOf(Looper.getMainLooper()).idle();}
    private View find(View view,String text){
        if(view instanceof TextView && text.contentEquals(((TextView)view).getText()))return view;
        if(view instanceof ViewGroup){
            ViewGroup group=(ViewGroup)view;
            for(int i=0;i<group.getChildCount();i++){
                View found=find(group.getChildAt(i),text);
                if(found!=null)return found;
            }
        }
        return null;
    }
    private View card(String name){
        View label=find(page,name);
        assertNotNull("Missing card "+name,label);
        return (View)label.getParent().getParent();
    }
    private void order(String expected){
        StringBuilder saved=new StringBuilder(),live=new StringBuilder();
        for(Unit u:MemoryVault.saved)saved.append(u.name);
        for(Channel c:Bridge.running.hub.units)live.append(c.unit.name);
        assertEquals(expected,saved.toString());
        assertEquals(expected,live.toString());
    }
    private boolean event(int action,View row,Object state){
        DragEvent event=ReflectionHelpers.callStaticMethod(DragEvent.class,"obtain");
        ReflectionHelpers.setField(event,"mAction",action);
        ReflectionHelpers.setField(event,"mLocalState",state);
        ReflectionHelpers.setField(event,"mX",row.getX()+row.getWidth()/2f);
        ReflectionHelpers.setField(event,"mY",row.getY()+row.getHeight()/2f);
        return page.dispatchDragEvent(event);
    }
    private void start(String from,String to){
        View source=card(from),target=card(to);
        assertTrue("Long press "+from,source.performLongClick());
        assertNotNull(LocalDrag.state);
        assertTrue(event(DragEvent.ACTION_DRAG_STARTED,source,LocalDrag.state));
        assertTrue(event(DragEvent.ACTION_DRAG_LOCATION,target,LocalDrag.state));
    }
    private void move(String from,String to){
        start(from,to);
        assertTrue(event(DragEvent.ACTION_DROP,card(to),LocalDrag.state));
        // Let the posted redraw replace all cards before the system delivers the end.
        idle();
        event(DragEvent.ACTION_DRAG_ENDED,card(to),null);
        idle();
    }
    @Test public void delayedEndDoesNotBlockAnotherMoveOrButtons(){
        move("A","C");order("BCADE");
        move("B","A");order("CABDE");
        assertTrue(find(page,"Сплиты").performClick());idle();
        move("E","D");order("CABED");
        assertTrue(find(page,"Бризеры").performClick());idle();
        assertTrue(card("C").performClick());idle();
        Dial dial=ReflectionHelpers.getField(activity,"dial");
        assertNotNull(dial);assertTrue(dial.showing());
    }
    @Test public void co2RulesSaveIndependentlyAndDoNotUnlockManualControl(){
        activity.openSettings();
        assertNotNull(find(page,"Автоматика по CO₂"));
        activity.action("rules");idle();
        android.app.AlertDialog dialog=org.robolectric.shadows.ShadowAlertDialog.getLatestAlertDialog();
        android.widget.Switch toggle=(android.widget.Switch)find(dialog.getWindow().getDecorView(),"Ручной приток → «Авто»");
        assertFalse(toggle.isChecked());toggle.performClick();assertTrue(toggle.isChecked());
        dialog.getButton(android.app.AlertDialog.BUTTON_POSITIVE).performClick();idle();
        assertEquals(Co2Rule.INTAKE.bit,Bridge.co2Mask(activity));
        assertFalse(Bridge.running.hub.enabled());
        controller.recreate();idle();
        activity=controller.get();page=ReflectionHelpers.getField(activity,"page");
        activity.openSettings();
        assertNotNull(find(page,"Правил включено 1 из 3 · на паузе"));
        activity.action("rooms");
        assertNull(find(page,"Автоматика по CO₂"));
    }
    @Test public void buttonsWorkEvenBeforeEndArrives(){
        start("A","B");
        assertTrue(event(DragEvent.ACTION_DROP,card("B"),LocalDrag.state));
        idle();order("BACDE");
        assertTrue(find(page,"Сплиты").performClick());idle();
        assertNotNull(card("D"));
        event(DragEvent.ACTION_DRAG_ENDED,page,LocalDrag.state);
        move("D","E");order("BACED");
    }
    @Test public void cancelledDragRestoresAppearanceAndInput(){
        View source=card("A"),target=card("C");
        float alpha=source.getAlpha();
        start("A","C");
        assertTrue(source.getAlpha()<alpha);
        event(DragEvent.ACTION_DRAG_ENDED,target,null);
        assertEquals(alpha,source.getAlpha(),0.001f);
        order("ABCDE");
        move("C","A");order("CABDE");
    }
    @Test public void sameCardAndNormalEndBeforeRedrawAreSafe(){
        move("A","A");order("ABCDE");
        start("A","B");
        assertTrue(event(DragEvent.ACTION_DROP,card("B"),LocalDrag.state));
        event(DragEvent.ACTION_DRAG_ENDED,card("B"),LocalDrag.state);
        idle();order("BACDE");
        move("B","A");order("ABCDE");
    }
    @Test public void interruptedDragDoesNotSurvivePause(){
        start("B","C");
        controller.pause().resume();
        idle();order("ABCDE");
        move("B","C");order("ACBDE");
    }
    @Test public void savedListAlsoAllowsRepeatedMovesBeforeConnection(){
        Bridge.running=null;activity.draw();idle();
        move("A","B");move("C","A");
        assertEquals("C",MemoryVault.saved.get(1).name);
        assertTrue(find(page,"Сплиты").performClick());idle();
        move("D","E");
        assertEquals("E",MemoryVault.saved.get(3).name);
        assertTrue(find(page,"Изменить ссылку или комнату").performClick());
        assertTrue(org.robolectric.shadows.ShadowAlertDialog.getLatestAlertDialog().isShowing());
    }
    @Test public void statusOrderMatchesTheWatchAndPhone() throws Exception {
        byte[] raw=java.nio.file.Files.readAllBytes(new java.io.File("../../tests/indicators.json").toPath());
        org.json.JSONArray fixtures=new org.json.JSONArray(new String(raw,java.nio.charset.StandardCharsets.UTF_8));
        TextView line=new TextView(activity);
        for(int i=0;i<fixtures.length();i++){
            org.json.JSONObject example=fixtures.getJSONObject(i);
            org.json.JSONArray row=example.getJSONArray("row");
            boolean ac=example.getBoolean("ac");
            RoomIndicators.bind(line,row,ac,ac?row.optInt(7):0);
            assertEquals(example.getString("spoken"),line.getText().toString().replace('\u00a0',' ').replaceAll(" +"," "));
        }
    }
    @Test public void fanShowsReportedSpeedInAutoAndSurvivesReorder(){
        Channel unit=Bridge.running.hub.units.get(0);
        ReflectionHelpers.setField(unit,"ready",true);
        ReflectionHelpers.setField(unit,"lastSeen",ReflectionHelpers.<Long>callStaticMethod(Channel.class,"now"));
        State state=ReflectionHelpers.getField(unit,"state");
        state.mode=2;state.speed=8;state.auto=1;state.recirc=0;state.uvInstalled=1;state.uv=1;state.ion=1;state.music=0;
        activity.draw();idle();
        ViewGroup details=(ViewGroup)((ViewGroup)card("A")).getChildAt(1);
        CharSequence value=((TextView)details.getChildAt(2)).getText();
        assertEquals("8 Авто · с улицы УФ Ионизация",value.toString().replace('\u00a0',' '));
        Spanned line=(Spanned)value;
        android.text.style.ImageSpan[] icons=line.getSpans(0,line.length(),android.text.style.ImageSpan.class);
        assertEquals(4,icons.length);
        int side=FanSpeedSpan.iconSize(((TextView)details.getChildAt(2)).getTextSize());
        for(int i:new int[]{0,2,3}){
            assertEquals(side,icons[i].getDrawable().getBounds().width());
            assertEquals(side,icons[i].getDrawable().getBounds().height());
        }
        assertTrue(icons[1].getDrawable().getBounds().width()<side);
        FanSpeedSpan[] spans=line.getSpans(0,line.length(),FanSpeedSpan.class);
        assertEquals(1,spans.length);
        assertEquals(0,line.getSpanStart(spans[0]));
        assertEquals("Скорость вентилятора 8 из 9",spans[0].getContentDescription());
        move("A","B");order("BACDE");
        state.mode=0;activity.draw();idle();
        details=(ViewGroup)((ViewGroup)card("A")).getChildAt(1);
        value=((TextView)details.getChildAt(2)).getText();
        assertTrue(value.toString().startsWith("Выключен"));
        assertFalse(value.toString().contains("8"));
    }
    @Test public void splitSpeedAndOnlyActiveFeaturesAreShown(){
        Channel unit=Bridge.running.hub.units.get(3);
        ReflectionHelpers.setField(unit,"ready",true);
        ReflectionHelpers.setField(unit,"lastSeen",ReflectionHelpers.<Long>callStaticMethod(Channel.class,"now"));
        State state=ReflectionHelpers.getField(unit,"state");
        for(String frame:new String[]{"0102","0f00","420001010000","42010000","1801","1c01","0901"})
            state.report(Unit.hex(frame));
        activity.selectPage(true);idle();
        assertEquals("А Холод Обе оси Ионизация",status("D"));
        state.report(Unit.hex("1800"));state.report(Unit.hex("0f03"));activity.draw();idle();
        assertEquals("3 Холод Обе оси",status("D"));
        state.report(Unit.hex("0100"));activity.draw();idle();
        assertEquals("Выключен",status("D"));
    }
    private String status(String name){
        ViewGroup details=(ViewGroup)((ViewGroup)card(name)).getChildAt(1);
        return ((TextView)details.getChildAt(2)).getText().toString().replace('\u00a0',' ');
    }
}
