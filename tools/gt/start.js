console.info('AB21 start module');
var pending;
export default {
    data: { caption:'Connect', hint:'Phone connection' },
    onInit: function() { console.info('AB21 start init'); },
    onReady: function() { console.info('AB21 start ready'); },
    onShow: function() {
        console.info('AB21 start show');
        try {
            var ru = this.$t('strings.lang') !== 'en';
            this.caption = ru ? 'Подключить' : 'Connect';
            this.hint = ru ? 'Связь с телефоном' : 'Phone connection';
        } catch (ignore) {
            this.caption = 'Подключить';
            this.hint = 'Связь с телефоном';
        }
        console.info('AB21 locale ready');
    },
    connect: function() {
        if (pending) return;
        console.info('AB21 tap');
        this.caption = 'Wear Engine…';
        var self = this;
        pending = setTimeout(function() {
            pending = null;
            try {
                var router = require('@system.router');
                if (!router || !router.replace) throw Error('router');
                console.info('AB21 router ready');
                router.replace({uri:'pages/rooms/rooms'});
            } catch (err) { self.caption = 'E01 · Retry'; console.error('AB21 E01'); }
        },250);
    },
    onHide: function() {
        if (pending) clearTimeout(pending);
        pending = null;
    }
};
