package io.airdial.remote;

import java.io.*;
import java.net.*;
import java.util.*;
import static io.airdial.remote.Trace.Event.*;

/** Short direct mDNS search. Only the private IPv4 sender of a matching response is considered. */
final class LocalSearch implements AutoCloseable {
    interface Sink { void accept(String name,InetAddress host,int port,Map<String,String> txt); }
    private volatile boolean closed;
    private volatile MulticastSocket socket;
    LocalSearch(Channel.Binder route,String iface,Sink sink) {
        new Thread(()->run(route,iface,sink),"AirBallu-mDNS").start();
    }
    private void run(Channel.Binder route,String iface,Sink sink) {
        Trace.Event stage=MDNS_INTERFACE_ERROR;
        try {
            NetworkInterface nic=iface==null?null:NetworkInterface.getByName(iface);
            if(nic==null){Trace.add(MDNS_NO_INTERFACE);return;}
            InetSocketAddress group=new InetSocketAddress(InetAddress.getByName("224.0.0.251"),5353);
            Map<InetAddress,Map<String,Mdns.Record>> peers=new HashMap<>();
            Set<String> requested=new HashSet<>();
            stage=MDNS_OPEN_ERROR;
            try(MulticastSocket udp=new MulticastSocket(null)) {
                socket=udp;if(closed)return;
                udp.setReuseAddress(true);
                stage=MDNS_PORT_ERROR;
                try { udp.bind(new InetSocketAddress(5353)); }
                catch(BindException inUse) { udp.bind(new InetSocketAddress(0)); }
                stage=MDNS_BIND_ERROR;
                route.bind(udp);
                stage=MDNS_INTERFACE_ERROR;
                udp.setNetworkInterface(nic);udp.setTimeToLive(255);
                udp.setSoTimeout(350);
                stage=MDNS_GROUP_ERROR;
                if(udp.getLocalPort()==5353)udp.joinGroup(group,nic);
                stage=MDNS_ERROR;
                Trace.add(MDNS_LISTEN,udp.getLocalPort()==5353?1:0);
                long start=System.nanoTime();int sent=0,answers=0;boolean traffic=false;
                byte[] buffer=new byte[8192];
                DatagramPacket packet=new DatagramPacket(buffer,buffer.length);
                while(!closed && System.nanoTime()-start<8500000000L) {
                    if(sent<3 && System.nanoTime()-start>=sent*2300000000L) {
                        send(udp,group,Mdns.SERVICE);sent++;Trace.add(MDNS_QUERY,sent);
                    }
                    packet.setLength(buffer.length);
                    try {udp.receive(packet);}catch(SocketTimeoutException timeout){continue;}
                    InetAddress host=packet.getAddress();
                    if(!(host instanceof Inet4Address)||!host.isSiteLocalAddress()||packet.getPort()!=5353)continue;
                    if(!traffic&&packet.getLength()>=12&&(buffer[2]&128)!=0){traffic=true;Trace.add(MDNS_TRAFFIC);}
                    Collection<Mdns.Record> records;
                    try {records=Mdns.parse(Arrays.copyOf(buffer,packet.getLength()));}
                    catch(IOException malformed){continue;}
                    if(records.isEmpty()||closed)continue;
                    if(++answers==1)Trace.add(MDNS_RESPONSE);
                    if(peers.size()>=32&&!peers.containsKey(host))continue;
                    Map<String,Mdns.Record> cache=peers.computeIfAbsent(host,k->new HashMap<>());
                    for(Mdns.Record part:records) {
                        if(cache.size()>=12&&!cache.containsKey(part.instance))continue;
                        Mdns.Record full=cache.computeIfAbsent(part.instance,Mdns.Record::new);
                        if(part.txt!=null)full.txt=part.txt;
                        if(part.port!=0)full.port=part.port;
                        if(full.txt!=null&&full.port>0) {
                            if(!closed)sink.accept(full.instance,host,full.port,full.txt);
                        } else if(requested.size()<16 && requested.add(part.instance))
                            send(udp,group,part.instance);
                    }
                }
            }
        } catch(Exception e) {if(!closed)Trace.error(stage,0,e);}
    }
    private static void send(DatagramSocket udp,InetSocketAddress group,String name) throws IOException {
        byte[] bytes=Mdns.query(name); udp.send(new DatagramPacket(bytes,bytes.length,group));
    }
    @Override public void close() {closed=true;MulticastSocket s=socket;if(s!=null)s.close();}
}
