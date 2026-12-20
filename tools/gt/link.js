var engine;
import peer from './peer.js';

var epoch=0, subscribed=false, ready=false;
function stop() {
    epoch++;
    ready=false;
    if (!subscribed) return;
    subscribed=false;
    try { engine.unsubscribeMsg(); } catch (ignore) {}
}
function start(receive,connected,fail,ru) {
    stop();
    var run=epoch;
    function unavailable() {
        if (epoch===run) fail(ru?'Нет Wear Engine':'No Wear Engine');
    }
    function offline() {
        if (epoch===run) fail(ru?'Нет связи':'Offline');
    }
    function incoming(data) {
        if (epoch!==run) return;
        if (!data || data.isRegister) {
            if (!ready) { ready=true; connected(); }
        } else if (ready && !data.isFileType && typeof data.message==='string') {
            receive(data.message);
        }
    }
    function listen() {
        if (epoch!==run || subscribed) return;
        try {
            engine.unsubscribeMsg();
            subscribed=true;
            engine.subscribeMsg({success:incoming,fail:offline});
        } catch (ignore) { offline(); }
    }
    function identify() {
        if (epoch!==run) return;
        try {
            engine.setFingerprint({appName:peer.pkg,appCert:peer.sha,complete:listen,fail:offline});
        } catch (ignore) { offline(); }
    }
    function version(value) {
        if (epoch!==run) return;
        var parts=String(value).split('.');
        if (!(Number(parts[parts.length-1])>=401)) { unavailable(); return; }
        try {
            engine.setPackageName({appName:peer.pkg,complete:identify,fail:offline});
        } catch (ignore) { offline(); }
    }
    if (!peer.pkg || peer.sha.length!==64) { offline(); return; }
    try { engine=require('@system.wearengine'); engine.getWearEngineVersion({sdkVersion:'3',complete:version}); }
    catch (ignore) { unavailable(); }
}
function send(body,fail) {
    var run=epoch;
    if (!ready) { fail(); return; }
    try {
        engine.sendMsg({deviceId:'remote',bundleName:peer.pkg,abilityName:'',message:body,
            success:function(){ if (run===epoch) console.info('AB25 send ok'); },
            fail:function(error,code){
                if (run!==epoch) return;
                console.info('AB25 send fail '+(typeof code==='number'?code:'unknown'));
                fail();
            }});
    } catch (ignore) { if (run===epoch) { console.info('AB25 send exception'); fail(); } }
}
export default {start:start,stop:stop,send:send};
