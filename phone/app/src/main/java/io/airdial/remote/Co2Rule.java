package io.airdial.remote;

/** Rules run only on a fresh background session. Stable bits are stored in phone preferences. */
enum Co2Rule {
    NONE(0), RESET(1), INTAKE(2), RECIRC(4);
    final int bit;
    Co2Rule(int bit){this.bit=bit;}
    static final int ALL=RESET.bit|INTAKE.bit|RECIRC.bit;
    static final int AMBER=800;
    static final long SETTLE_MS=700L;
    enum Result { RESET_OK, AUTO_OK, AUTO_RESTORED, FAILED }

    static Co2Rule decide(int type,State s){
        if(type!=Unit.BREEZER||s.co2<=0||s.co2>=65535||s.speed<1||s.speed>8)return NONE;
        if(s.mode==2 && s.recirc==0 && s.co2<AMBER && s.speed>=7)return RESET;
        if(s.mode==1 && s.co2>=AMBER){
            if(s.recirc==1)return RECIRC;
            if(s.recirc==0 && s.speed<=5)return INTAKE;
        }
        return NONE;
    }
}
