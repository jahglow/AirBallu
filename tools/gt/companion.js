import router from '@system.router';
var leaving;
export default {
    data:{ label:'Download the app' },
    onShow: function(){
        leaving=false;
        try { this.label=this.$t('strings.lang')==='en'?'Download the app':'Скачать приложение'; } catch (ignore) {}
        console.info('AB25 companion show');
    },
    back: function(e){
        if (leaving || e.direction!=='right') return;
        leaving=true;
        router.replace({uri:'pages/rooms/rooms'});
    }
};
