package io.airdial.remote;

import android.annotation.SuppressLint;
import android.app.*;
import android.graphics.Color;
import android.net.Uri;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;
import org.json.*;
import android.content.Intent;
import java.util.List;

/** Isolated local dashboard. No remote WebView content, credentials, or direct network access. */
final class Dial {
    private final MainActivity owner;
    private volatile Bridge service;
    private final int index;
    private final boolean simulated;
    private final List<Unit> rooms;
    private volatile String roomGroups;
    private final ExecutorService worker=new ThreadPoolExecutor(1,1,0,TimeUnit.SECONDS,new ArrayBlockingQueue<>(4));
    private WebView web;
    private Dialog dialog;
    private volatile boolean closed,paused;
    Dial(MainActivity owner,Bridge service,int index){this.owner=owner;this.service=service;this.index=index;
        simulated=service==null && index==-1;
        rooms=owner.rooms();roomGroups=RoomOrder.ids(rooms);
    }
    static String asset(boolean demo){return (demo?"demo":"dial")+(Ui.english()?"-en":"")+".html";}
    @SuppressLint("SetJavaScriptEnabled")
    void show(){
        try{
            String file=asset(simulated);
            ByteArrayOutputStream data=new ByteArrayOutputStream();
            try(InputStream input=owner.getAssets().open(file)){
                byte[] buf=new byte[4096];int n;
                while((n=input.read(buf))!=-1)data.write(buf,0,n);
            }
            dialog=new Dialog(owner,android.R.style.Theme_Material_NoActionBar){
                @Override public void onBackPressed(){back();}
            };
            LinearLayout body=owner.box(null,false);
            int background=Color.rgb(11,15,22);
            body.setBackgroundColor(background);
            body.setOnApplyWindowInsetsListener((v,insets)->{
                v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
                return insets;
            });
            web=new WebView(owner);web.setBackgroundColor(background);
            WebSettings prefs=web.getSettings();
            prefs.setJavaScriptEnabled(true);prefs.setAllowFileAccess(false);prefs.setAllowContentAccess(false);
            prefs.setBlockNetworkLoads(true);prefs.setDomStorageEnabled(false);
            web.setWebViewClient(new WebViewClient(){
                @Override public void onPageFinished(WebView view,String url){
                    if(!closed&&!simulated&&service==null)owner.connectHome();
                }
                @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){return true;}
                @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r){
                    Uri u=r.getUrl();
                    return "data".equals(u.getScheme())?null:new WebResourceResponse("text/plain","utf-8",new ByteArrayInputStream(new byte[0]));
                }
            });
            if(simulated)web.addJavascriptInterface(new DemoApi(),"AirBallu");
            else web.addJavascriptInterface(new LocalApi(),"AirBallu");
            body.addView(web,new LinearLayout.LayoutParams(-1,0,1));
            dialog.setContentView(body);
            dialog.setOnDismissListener(d->release());
            dialog.show();
            if(android.os.Build.VERSION.SDK_INT>=33)dialog.getOnBackInvokedDispatcher()
                .registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,this::back);
            web.loadDataWithBaseURL(null,data.toString("UTF-8"),"text/html","UTF-8",null);
            Trace.add(Trace.Event.DIAL_OPEN,index+1);
        }catch(Exception e){
            close();Trace.add(Trace.Event.DIAL_ERROR);owner.toast(Ui.t("Проверьте Android System WebView","Check Android System WebView"));
        }
    }
    void pause(){
        if(closed||paused||web==null)return;
        paused=true;
        web.evaluateJavascript("window.airPause && window.airPause()",null);
        web.onPause();
    }
    void resume(){
        if(closed||!paused||web==null)return;
        paused=false;web.onResume();
        web.evaluateJavascript("window.airResume && window.airResume()",null);
    }
    void back(){
        if(web==null||closed){close();return;}
        web.evaluateJavascript("typeof airBack==='function' && (airBack(),true)",ok->{
            if(!closed&&!"true".equals(ok)){
                if(simulated)close();
                else if(index>=0){owner.backToRooms();close();}
                else owner.exitHome();
            }
        });
    }
    boolean showing(){return !closed&&dialog!=null&&dialog.isShowing();}
    void close(){if(dialog!=null)dialog.dismiss();release();}
    private void release(){
        if(closed)return;
        closed=true;worker.shutdownNow();
        if(dialog!=null){dialog.setOnDismissListener(null);dialog=null;}
        if(web!=null){
            web.removeJavascriptInterface("AirBallu");
            if(web.getParent() instanceof ViewGroup)((ViewGroup)web.getParent()).removeView(web);
            web.destroy();web=null;
        }
    }
    private final class DemoApi {
        @JavascriptInterface public void navigate(String action){
            if("close".equals(action)||"options".equals(action))owner.runOnUiThread(Dial.this::close);
        }
    }
    void bind(Bridge updated){
        if(simulated||closed||web==null||service==updated)return;
        service=updated;
        web.evaluateJavascript("window.airConnected && window.airConnected("+(updated!=null)+")",null);
    }
    private void refresh(){
        if(web!=null&&!closed)web.evaluateJavascript("window.airRefresh()",null);
    }
    private final class LocalApi {
        @JavascriptInterface public int roomGroup(){return index>=0&&rooms.get(index).ac()?1:0;}
        @JavascriptInterface public boolean grouped(){
            return owner.getSharedPreferences("layout",0).getBoolean("byRoom",false);
        }
        @JavascriptInterface public void setGrouped(boolean value){
            if(!closed)owner.getSharedPreferences("layout",0).edit().putBoolean("byRoom",value).apply();
        }
        @JavascriptInterface public String order(){return roomGroups;}
        @JavascriptInterface public String initial(){
            Bridge active=service;
            try{return Hub.opening(active==null?null:active.hub,rooms).toString();}
            catch(JSONException invalid){return "";}
        }
        @JavascriptInterface public boolean stopped(){return service==null;}
        @JavascriptInterface public int roomIndex(){
            if(index<0)return -1;
            int pos=0,group=roomGroup();
            for(int i=0;i<index;i++)if(rooms.get(i).ac()==(group==1))pos++;
            return pos;
        }
        @JavascriptInterface public void reorder(String src,String dst){
            owner.runOnUiThread(()->{
                if(!closed&&service==Bridge.running){owner.moveRoom(src,dst);roomGroups=RoomOrder.ids(owner.rooms());refresh();}
            });
        }
        @JavascriptInterface public void navigate(String action){
            owner.runOnUiThread(()->{
                if(closed||action==null)return;
                switch(action){
                    case "options": owner.openSettings();close();break;
                    case "close":
                        if(index>=0){owner.backToRooms();close();}
                        else owner.exitHome();
                        break;
                    case "stepBack":owner.backStep();break;
                    case "refresh": if(!paused&&service!=null)service.refreshMissing();break;
                    case "connect": if(service==null)owner.connectHome();break;
                    case "hommyn":owner.openHommyn();break;
                    default:
                        if(action.startsWith("firmware/")&&service!=null&&service==Bridge.running){
                            for(Channel c:service.hub.units)if(!c.unit.ac()&&c.unit.id.equals(action.substring(9))){
                                Firmware.show(owner,c);break;
                            }
                        }
                }
            });
        }
        // Native device schedules stay on the phone side of the watch bridge.
        private Channel device(Bridge active,String id){
            if(closed||paused||active==null||active!=Bridge.running||service!=active)return null;
            for(Channel c:active.hub.units)if(c.unit.id.equals(id))return c;
            return null;
        }
        @JavascriptInterface public String timers(String id){
            Channel c=device(service,id);
            try{return c==null?"offline":c.route().timerList();}
            catch(JSONException invalid){return "unsupported";}
        }
        @JavascriptInterface public boolean editTimer(String id,String body,int serial){
            Bridge active=service;
            if(device(active,id)==null||body==null||body.length()>2048)return false;
            try{
                worker.execute(()->{
                    Channel c=device(active,id);
                    String result;
                    try{
                        result=c==null?"offline":c.inUse()?"busy":c.route().editTimer(new JSONObject(body));
                    }catch(JSONException invalid){result="unsupported";}
                    String response=JSONObject.quote(result);
                    owner.runOnUiThread(()->{
                        if(!closed&&web!=null)web.evaluateJavascript("window.timerResult("+serial+","+response+")",null);
                    });
                });
                return true;
            }catch(RejectedExecutionException busy){return false;}
        }
        private String stoppedList(String body){
            try{
                JSONObject q=new JSONObject(body);
                if(!"get".equals(q.optString("op"))||q.optInt("l")!=1)return null;
                return Hub.opening(null,rooms).put("id",q.getString("id")).toString();
            }catch(JSONException bad){return null;}
        }
        @JavascriptInterface public void request(String body){
            if(closed||paused||body==null||body.length()>256)return;
            try{
                Bridge active=service;
                worker.execute(()->{
                    if(closed||active!=Bridge.running||service!=active)return;
                    String response=active==null?stoppedList(body):active.hub.phone(body);
                    if(response==null||closed)return;
                    owner.runOnUiThread(()->{
                        if(!closed&&web!=null&&active==service&&active==Bridge.running)
                            web.evaluateJavascript("window.onAirReply("+JSONObject.quote(response)+")",null);
                    });
                });
            }catch(RejectedExecutionException ignored){}
        }
    }
}
