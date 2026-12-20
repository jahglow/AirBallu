package io.airdial.remote;

import java.util.ArrayDeque;
import java.util.concurrent.TimeUnit;

/** Only event IDs and bounded numeric metadata. No exception messages, user strings or packets. */
final class Trace {
    enum Event {
        START_ROOMS, WIFI_MISSING, VPN_ACTIVE, WIFI_LOST, WIFI_READY, SERVICE_ERROR, STOP, PAUSE, RETRY,
        WAKE, ALARM_ERROR, WAKE_ERROR, SAMPLE, LATE_SAMPLE, HISTORY_WRITE_ERROR, HISTORY_READ_ERROR,
        SCAN, MULTICAST_DENIED, NSD_START, NSD_FOUND, NSD_START_FAIL, NSD_STOP_FAIL, NSD_RESOLVE_FAIL,
        NSD_NO_IPV4, NSD_RESOLVE_TIMEOUT, NSD_RESOLVED, MDNS_LISTEN, MDNS_QUERY, MDNS_RESPONSE,
        MDNS_NO_INTERFACE, MDNS_OPEN_ERROR, MDNS_PORT_ERROR, MDNS_BIND_ERROR, MDNS_INTERFACE_ERROR,
        MDNS_GROUP_ERROR, MDNS_ERROR, MDNS_TRAFFIC, MDNS_SERVICE, SCAN_END,
        NO_MAC, MAC_UNMATCHED, NAME_FALLBACK, MATCH_PROFILE, WRONG_TYPE, WRONG_VENDOR, UNSUPPORTED_CRYPTO,
        ROUTE_SYSTEM, ROUTE_WIFI, SOCKET_OPEN_ERROR, NETWORK_BIND_ERROR, UDP_CONNECT_ERROR, TIMEOUT_CONFIG_ERROR,
        CRYPTO_ERROR, UDP_ERROR, ACCESS_TRY, HELLO_SEND_ERROR, HELLO_SENT, INVALID_FRAME, ACCESS_DENIED, BEFORE_HELLO,
        HELLO_FW, STATE_RECEIVED, STATE_TIMEOUT, NO_REPLY, CONNECTION_LOST, DIAG_QUERY, COMMAND_RESULT,
        LINK_INVALID, SAVED, RESTORED, DIAL_OPEN, DIAL_ERROR, FILTER_REPORT, AC_BLOCK, AC_VOLUME, READ_AGAIN, ROOM_MOVED, KEY_CHANGED,
        CLOUD_ROUTE, CLOUD_CONNECT, CLOUD_READY, CLOUD_LOST, CLOUD_STATE, CLOUD_OFFLINE, CLOUD_DENIED, CLOUD_CONFIG,
        MELODY_REQUEST, MELODY_REPORT
    }
    private static long base=System.nanoTime();
    private static final ArrayDeque<String> records=new ArrayDeque<>();
    private Trace() {}
    static synchronized void clear() { records.clear(); base=System.nanoTime(); }
    static void error(Event stage,int room,Exception error) {
        int kind=error instanceof SecurityException?1:error instanceof java.net.SocketException?2:
            error instanceof java.security.GeneralSecurityException?3:4;
        add(stage,room,kind,errno(error));
    }
    static int errno(Throwable cause) {
        for(int i=0;i<8 && cause!=null;i++,cause=cause.getCause()) {
            if(cause instanceof android.system.ErrnoException)return ((android.system.ErrnoException)cause).errno;
        }
        return 0;
    }
    static synchronized void add(Event event,int... values) {
        StringBuilder s=new StringBuilder("+").append(TimeUnit.NANOSECONDS.toMillis(System.nanoTime()-base))
            .append("ms ").append(event.name());
        for(int v:values) s.append(' ').append(v);
        if(records.size()>=256) records.removeFirst();
        records.addLast(s.toString());
    }
    static synchronized String report(int sdk,int version,int rooms) {
        StringBuilder s=new StringBuilder("AirBallu diagnostics v4\nBuild ").append(version)
            .append(" / Android API ").append(sdk).append(" / saved ").append(rooms)
            .append("\nRoom numbers follow list order. MATCH_PROFILE = room, type, protocol, curve, public-key chars.\n")
            .append("SCAN_END = NSD services, resolved, mDNS services, matches.\n")
            .append("ROUTE_SYSTEM = VPN flag. Socket/mDNS errors = room (0 for discovery), kind, errno (0 if unknown).\n")
            .append("CLOUD_LOST = stage 1 client, 2 connect, 3 subscribe, 4 link, then MQTT code, cause, errno, network. CLOUD_STATE = room.\n")
            .append("Cause 0 other, 1 TCP:8883, 2 DNS, 3 timeout, 4 TLS, 5 login, 6 route. Network mask 1 Wi-Fi, 2 cellular, 4 VPN. CLOUD_ROUTE = previous, current. Kinds 1 security, 2 socket, 3 crypto, 4 other.\n");
        for(String e:records) s.append(e).append('\n');
        return s.toString();
    }
}
