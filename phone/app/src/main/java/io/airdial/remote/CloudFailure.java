package io.airdial.remote;

import java.net.*;
import javax.net.ssl.SSLException;
import org.eclipse.paho.client.mqttv3.MqttException;

enum CloudFailure {
    OTHER(0,"Нет связи с облаком","Cloud offline"),
    TCP(1,"Нет связи · TCP 8883","Cannot connect · TCP 8883"),
    DNS(2,"Нет ответа DNS","DNS unavailable"),
    TIMEOUT(3,"Облако не ответило","Cloud timed out"),
    TLS(4,"Ошибка TLS","TLS failed"),
    ACCESS(5,"Облако отклонило вход","Cloud sign-in rejected"),
    ROUTE(6,"Нет маршрута","No network route");

    final int id;
    private final String ru,en;
    CloudFailure(int id,String ru,String en){this.id=id;this.ru=ru;this.en=en;}
    String label(){return Ui.t(ru,en);}
    static String report(int stage,Throwable failure,int network){
        int reason=failure instanceof MqttException?((MqttException)failure).getReasonCode():0;
        CloudFailure cause=classify(failure,reason);
        Trace.add(Trace.Event.CLOUD_LOST,stage,reason,cause.id,Trace.errno(failure),network);
        return (network&4)!=0&&cause==TCP?cause.label()+Ui.t(" · VPN активен"," · VPN active"):cause.label();
    }
    static CloudFailure classify(Throwable failure,int reason){
        Throwable cause=failure;
        for(int i=0;i<8&&cause!=null;i++,cause=cause.getCause()){
            if(cause instanceof UnknownHostException)return DNS;
            if(cause instanceof NoRouteToHostException)return ROUTE;
            if(cause instanceof SocketTimeoutException)return TIMEOUT;
            if(cause instanceof SSLException)return TLS;
            if(cause instanceof ConnectException)return TCP;
        }
        switch(reason){
            case MqttException.REASON_CODE_SERVER_CONNECT_ERROR:return TCP;
            case MqttException.REASON_CODE_CLIENT_TIMEOUT:return TIMEOUT;
            case MqttException.REASON_CODE_FAILED_AUTHENTICATION:
            case MqttException.REASON_CODE_NOT_AUTHORIZED:return ACCESS;
            default:return OTHER;
        }
    }
}
