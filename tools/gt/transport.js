import peer from './peer.js';

var channel,local,state,live,engine,loaded,timer,russian;
function loadEngine(){
    if(!loaded){
        loaded=true;
        try{engine=require('@system.wearengine');}catch(ignore){}
    }
    return engine;
}
function stop(){
    var previous=channel;
    channel=null;
    if(local)clearTimeout(timer);
    else if(previous)previous.stop();
}
function start(receive,connected,fail,ru,session){
    stop();
    var app=getApp();
    state=session;
    local=state.trial===true;
    if(local){
        channel=receive;
        russian=ru;
        connected();
        return;
    }
    if(!live)live=app.makeLink(peer,loadEngine);
    var current=channel=live;
    function valid(){return channel===current&&local===(state.trial===true);}
    current.start(function(raw){if(valid())receive(raw);},function(){if(valid())connected();},function(msg){if(valid())fail(msg);},ru);
}
function send(body,fail){
    if(!channel||local!==(state.trial===true)){fail();return;}
    if(!local){channel.send(body,fail);return;}
    clearTimeout(timer);
    var target=channel,q=JSON.parse(body);
    var saved=q.op==='set'?getApp().demoReply(state,q,russian):null;
    timer=setTimeout(function(){
        if(channel!==target||!state.trial)return;
        var a=saved||getApp().demoReply(state,q,russian);
        if(a)target(q.l?JSON.stringify(a):a);else fail();
    },q.op==='set'&&q.k==='p'&&q.x===1?600:60);
}
export default {start:start,stop:stop,send:send};
