package io.airdial.remote;

import android.app.*;
import android.content.*;
import android.os.SystemClock;

/** Backstop for a sleeping phone. Never starts the service or grants control. */
public final class SampleAlarm extends BroadcastReceiver {
    @Override public void onReceive(Context context,Intent intent) {
        Bridge b=Bridge.running;
        if(b!=null)b.onAlarm();
        else new BackgroundLog(context).event(BackgroundLog.Event.NO_SERVICE);
    }

    private PendingIntent pending;
    private AlarmManager manager;
    void arm(Context context) {
        if(pending!=null)return;
        manager=context.getSystemService(AlarmManager.class);
        try{
            PendingIntent intent=PendingIntent.getBroadcast(context,15,new Intent(context,SampleAlarm.class),
                PendingIntent.FLAG_IMMUTABLE);
            manager.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP,
                SystemClock.elapsedRealtime()+Timeline.Schedule.BACKSTOP,intent);
            pending=intent;
        }catch(RuntimeException e){
            Trace.add(Trace.Event.ALARM_ERROR);
            new BackgroundLog(context).event(BackgroundLog.Event.ALARM_ERROR);
        }
    }
    void cancel(){
        if(pending!=null){
            manager.cancel(pending);
            pending=null;
        }
    }
}
