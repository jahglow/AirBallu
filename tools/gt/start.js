console.info('AB25 start module');
var pending;
function cancel() {
    if (pending) clearTimeout(pending);
    pending = null;
}
export default {
    data: { hint:'Loading devices…' },
    onInit: function() { console.info('AB25 start init'); },
    onReady: function() { console.info('AB25 start ready'); },
    onShow: function() {
        console.info('AB25 start show');
        this.connect();
    },
    connect: function() {
        if (pending) return;
        var self=this, ru=true;
        try { ru=this.$t('strings.lang') !== 'en'; } catch (ignore) {}
        this.hint=ru?'Загрузка устройств…':'Loading devices…';
        pending = setTimeout(function() {
            pending = null;
            try {
                var router = require('@system.router');
                if (!router || !router.replace) throw Error('router');
                console.info('AB25 router ready');
                router.replace({uri:'pages/rooms/rooms'});
            } catch (err) {
                self.hint=ru?'Нажмите для повтора':'Tap to retry';
                console.error('AB25 E01');
            }
        },120);
    },
    onHide: cancel,
    onDestroy: cancel
};
