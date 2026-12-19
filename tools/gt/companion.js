import router from '@system.router';
var leaving;
export default {
    data:{ label:'Back' },
    onShow: function(){
        leaving=false;
        try { this.label=this.$t('strings.lang')==='en'?'Back':'Назад'; } catch (ignore) {}
        console.info('AB25 companion show');
    },
    back: function(){
        if (leaving) return;
        leaving=true;
        router.replace({uri:'pages/rooms/rooms'});
    }
};
