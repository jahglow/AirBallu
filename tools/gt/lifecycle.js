var active = false, opening, session, connecting, generation = 0;
function logStage(stage) { console.info('AB25 ' + pageName + ' ' + stage); }
function russian(page) {
    try { return page.$t('strings.lang') !== 'en'; } catch (ignore) { return true; }
}
function shutdown() {
    if (!active) return;
    active = false;
    generation++;
    if (opening) clearTimeout(opening);
    opening = null;
    clearTimeout(limit); clearTimeout(poll); clearTimeout(noteTimer);
    clearTimeout(turboTimer); clearTimeout(tempTimer); clearTimeout(choiceTimer);
    tempTimer = null; pendingChoice = null; draft = null; drag = null;
    writable = false; writing = false; ticket = ''; online = false;
    loadingHistory = false; cached = null; extras = []; reset = null; menuKey = '';
    if (connecting) link.stop();
    connecting = false;
}
function go(name) {
    if (!active || writing || draft || pendingChoice) return;
    logStage('to ' + name);
    shutdown();
    router.replace({uri:'pages/' + name + '/' + name});
}
function beginPage(view) {
    if (active) return;
    active = true;
    var run = ++generation;
    logStage('show');
    session = getApp().data;
    view.flat = !!session.flat;
    view.navShape = view.flat?'f':'r';
    if (typeof session.flat !== 'boolean') {
        try {
            device.getInfo({success:function(info) {
                if (!active || run!==generation || !info) return;
                var shape=info.screenShape, w=info.windowWidth, h=info.windowHeight;
                if (shape==='rect' || shape==='circle') session.flat = shape==='rect';
                else if (typeof w==='number' && typeof h==='number' && w>0 && h>0 && isFinite(w) && isFinite(h)) session.flat = w!==h;
                else return;
                view.flat = session.flat;
                view.navShape = view.flat?'f':'r';
            }});
        } catch (ignore) {}
    }
    view.screen = pageIndex;
    view.category(!!session.ac);
    if (pageIndex) {
        if (!session.row) { go('rooms'); return; }
        current = JSON.parse(session.row);
        selected = current[0]; rows = [current];
        metric = session.metric;
        deadlines = session.turbo ? JSON.parse(session.turbo) : {};
        view.room = current[1]; view.roomSize = roomFont(view.room,true);
        view.status = ru ? 'Подключение…' : 'Connecting…';
        if (pageIndex===2) view.chartSource = view.status;
    } else {
        view.revision=0;
        view.retry='';
        view.help='';
        view.heading=ru?'Устройства':'Devices';
        view.info=ru?'Запрашиваю список…':'Loading devices…';
        view.rooms=[];
        view.both=false;
        rows=[]; other=[];
    }
    opening = setTimeout(function() {
        opening = null;
        if (!active || run!==generation) return;
        logStage('engine');
        connecting = true;
        limit = setTimeout(function() {
            if (active && run===generation) view.fail(ru ? 'Нет связи' : 'Offline');
        },5000);
        link.start(function(raw) {
            if (active && run===generation) view.receive(raw);
        },function() {
            if (!active || online || run!==generation) return;
            logStage('registered');
            online = true;
            var query = {op:'get',j:1};
            if (pageIndex===1 || pageIndex===2) query.h = view.ac ? 0 : 1;
            view.ask(query);
        },function(msg) {
            if (active && run===generation) view.fail(msg);
        },ru,session);
    },180);
}
