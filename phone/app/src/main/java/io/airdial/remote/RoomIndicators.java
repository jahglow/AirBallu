package io.airdial.remote;

import android.graphics.drawable.Drawable;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.InsetDrawable;
import android.os.Build;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ImageSpan;
import android.widget.TextView;
import org.json.JSONArray;

/** One non-interactive line with spoken labels for TalkBack. */
final class RoomIndicators {
    private static final int[] MODES={0,R.drawable.autoonly,R.drawable.snow,R.drawable.dry,R.drawable.sun,R.drawable.fan};
    private static final int[] SWING={0,R.drawable.swingh,R.drawable.swingv,R.drawable.swingboth};
    private static final String[] AXES_RU={"","Влево-вправо","Вверх-вниз","Обе оси"};
    private static final String[] AXES_EN={"","Left/right","Up/down","Both axes"};
    private static final int[] AC={R.drawable.leaf,R.drawable.shield,R.drawable.quiet,R.drawable.wind,R.drawable.turbo,R.drawable.moon};
    private static final String[] FEATURES_RU={"Экономия","Защита от грибка","Тихий режим","Ионизация","Турбо","Ночной"};
    private static final String[] FEATURES_EN={"Eco","Anti-mildew","Quiet","Ionizer","Turbo","Night"};
    private final TextView view;
    private final SpannableStringBuilder line=new SpannableStringBuilder();
    private final int side;
    private boolean firstFeature;
    private RoomIndicators(TextView view){
        this.view=view;
        side=FanSpeedSpan.iconSize(view.getTextSize());
    }

    static void bind(TextView view,JSONArray row,boolean ac,int flags){
        int mode=row.optInt(2,-1),speed=!ac&&mode==4?9:row.optInt(3,-1);
        if(mode<=0){view.setText(mode==0?Ui.off():Ui.t("Нет связи","Offline"));return;}
        RoomIndicators out=new RoomIndicators(view);
        if(speed>=(ac?0:1) && speed<=(ac?3:mode==4?9:8)){
            String digit=speed==0?Ui.autoLetter():Integer.toString(speed);
            out.line.append(digit,new FanSpeedSpan(view.getContext().getDrawable(R.drawable.fan),digit,ac),Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        }else out.line.append("–");
        if(ac)out.split(mode,flags);
        else out.breezer(mode,row);
        view.setText(out.line);
    }
    private void breezer(int mode,JSONArray row){
        int damper=row.optInt(7,-1);
        String path=damper==0?Ui.t("с улицы","outdoor air"):Ui.t("рециркуляция","recirculation");
        int direction=damper==0?R.drawable.wind:R.drawable.recirc;
        if(mode<=2){
            int icon=mode==1?(damper<0?R.drawable.manual:direction)
                :damper<0?R.drawable.autoonly:damper==0?R.drawable.autowind:R.drawable.auto;
            icon(icon,State.modeName(mode)+(damper<0?"":" · "+path),side);
        }else{
            icon(mode==3?R.drawable.moon:R.drawable.turbo,State.modeName(mode),side);
            if(damper>=0)icon(direction,path,side);
        }
        firstFeature=true;
        if(row.optInt(9)==1)icon(R.drawable.sun,Ui.t("УФ","UV"),side);
        if(row.optInt(8)==1)icon(R.drawable.wind,Ui.ionizer(),side);
        if(row.optInt(11,-1)>1)icon(R.drawable.music,Ui.t("Мелодия","Melody"),side);
    }
    private void split(int mode,int flags){
        icon(MODES[mode],AcState.modeName(mode),side);
        firstFeature=true;
        int axes=flags&3;
        int count=Integer.bitCount(flags>>2)+(axes==0?0:1);
        int size=count<=4?side:Math.round(side*4f/count);
        if(axes!=0)icon(SWING[axes],(Ui.english()?AXES_EN:AXES_RU)[axes],size);
        for(int i=0;i<AC.length;i++)if((flags&(4<<i))!=0)icon(AC[i],(Ui.english()?FEATURES_EN:FEATURES_RU)[i],size);
    }
    private void icon(int resource,String description,int size){
        Drawable image=view.getContext().getDrawable(resource);
        image.setBounds(0,0,size,size);
        ImageSpan span=new ImageSpan(image,Build.VERSION.SDK_INT>=29?ImageSpan.ALIGN_CENTER:ImageSpan.ALIGN_BOTTOM);
        if(Build.VERSION.SDK_INT>=30)span.setContentDescription(description);
        if(firstFeature){
            // Intake and ionization share the wind glyph. Separate their groups.
            int pad=Math.round(side*.23f);
            Drawable rule=new InsetDrawable(new ColorDrawable(0xff526377),pad,0,pad,0);
            rule.setBounds(0,0,2*pad+Math.max(1,Math.round(side/22f)),Math.round(side*.64f));
            line.append("\u00a0",new ImageSpan(rule,span.getVerticalAlignment()),Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            firstFeature=false;
        }else line.append('\u00a0');
        line.append(description,span,Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
    }
}
