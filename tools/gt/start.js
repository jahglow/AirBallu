import router from '@system.router';

var pending;
export default {
    data: { caption:'Подключить', hint:'Связь с телефоном' },
    onInit: function() { console.info('AB18 start init'); },
    onReady: function() { console.info('AB18 start ready'); },
    onShow: function() {
        console.info('AB18 start show');
        try {
            var en = this.$t('strings.lang') === 'en';
            this.caption = en ? 'Connect' : 'Подключить';
            this.hint = en ? 'Phone connection' : 'Связь с телефоном';
        } catch (ignore) {}
    },
    connect: function() {
        if (pending) return;
        console.info('AB18 opening rooms');
        this.caption = 'Wear Engine…';
        var self = this;
        pending = setTimeout(function() {
            pending = null;
            try { router.replace({uri:'pages/rooms/rooms'}); }
            catch (err) { self.caption = 'E01 · Retry'; console.error('AB18 E01'); }
        },250);
    },
    onHide: function() {
        if (pending) clearTimeout(pending);
        pending = null;
    }
};
