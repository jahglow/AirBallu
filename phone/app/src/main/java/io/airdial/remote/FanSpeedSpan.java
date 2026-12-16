package io.airdial.remote;

import android.graphics.*;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.text.style.ReplacementSpan;

/** Place the digit over the left half of the fan without adding a touch target. */
final class FanSpeedSpan extends ReplacementSpan {
    private final Drawable fan;
    private final Paint digit=new Paint(Paint.ANTI_ALIAS_FLAG);
    static int iconSize(float em){return Math.round(1.24f*em);}

    FanSpeedSpan(Drawable icon,String value,boolean ac){
        fan=icon.mutate();
        fan.setAlpha(153);
        digit.setTextAlign(Paint.Align.CENTER);
        digit.setTypeface(Typeface.DEFAULT_BOLD);
        digit.setStrokeJoin(Paint.Join.ROUND);
        if(Build.VERSION.SDK_INT>=30)setContentDescription(Ui.autoLetter().equals(value)?Ui.t("Автоматический обдув","Automatic fan"):
            Ui.t("Скорость вентилятора ","Fan speed ")+value+(ac?Ui.ofThree():Ui.t(" из 9"," of 9")));
    }

    @Override public int getSize(Paint paint,CharSequence text,int start,int end,Paint.FontMetricsInt fm){
        float em=paint.getTextSize();
        if(fm!=null){
            paint.getFontMetricsInt(fm);
            fm.ascent=Math.min(fm.ascent,-Math.round(1.09f*em));
            fm.descent=Math.max(fm.descent,Math.round(.38f*em));
            fm.top=Math.min(fm.top,fm.ascent);
            fm.bottom=Math.max(fm.bottom,fm.descent);
        }
        return Math.round(1.54f*em);
    }

    @Override public void draw(Canvas canvas,CharSequence text,int start,int end,float x,int top,int y,int bottom,Paint paint){
        float em=paint.getTextSize(),mid=y+(paint.ascent()+paint.descent())/2;
        int side=iconSize(em);
        int right=Math.round(x)+getSize(paint,text,start,end,null);
        int edge=Math.round(mid-side/2f);
        fan.setBounds(right-side,edge,right,edge+side);
        fan.draw(canvas);
        digit.setTextSize(1.2f*em);
        float cx=right-.85f*side,baseline=mid-(digit.ascent()+digit.descent())/2;
        digit.setStyle(Paint.Style.STROKE);
        digit.setStrokeWidth(.16f*em);
        digit.setColor(0xff080e16);
        canvas.drawText(text,start,end,cx,baseline,digit);
        digit.setStyle(Paint.Style.FILL);
        digit.setColor(Color.WHITE);
        canvas.drawText(text,start,end,cx,baseline,digit);
    }
}
