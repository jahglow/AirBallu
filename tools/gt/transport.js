import peer from './peer.js';

var channel,local,state,live,engine,loaded;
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
    if(previous)previous.stop();
}
function start(receive,connected,fail,ru,session){
    stop();
    var app=getApp();
    state=session;
    local=state.trial===true;
    if(!local&&!live)live=app.makeLink(peer,loadEngine);
    var current=channel=local?app.makeDemo(state):live;
    function valid(){return channel===current&&local===(state.trial===true);}
    current.start(function(raw){if(valid())receive(raw);},function(){if(valid())connected();},function(msg){if(valid())fail(msg);},ru);
}
function send(body,fail){
    if(!channel||local!==(state.trial===true)){fail();return;}
    channel.send(body,fail);
}
export default {start:start,stop:stop,send:send};
