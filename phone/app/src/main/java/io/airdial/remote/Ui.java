package io.airdial.remote;

import java.util.Locale;

/** Localize display strings only. Names, device identifiers and stored records are never translated. */
final class Ui {
    private Ui(){}
    private static final Locale RUSSIAN=Locale.forLanguageTag("ru");
    private static volatile Locale display=RUSSIAN;
    static void useSystemLanguage(Locale primary){
        display=primary!=null&&"ru".equals(primary.getLanguage())?RUSSIAN:Locale.ENGLISH;
    }
    static Locale locale(){return display;}
    static boolean english(){return display==Locale.ENGLISH;}
    static String t(String ru,String en){return english()?en:ru;}

    static String allOnline(){return t("Все устройства передают данные","All devices are sending data");}
    static String off(){return t("Выключен","Off");}
    static String automatic(){return t("Авто","Auto");}
    static String turbo(){return t("Турбо","Turbo");}
    static String cannotOpenHommyn(){return t("Не удалось открыть Hommyn","Could not open Hommyn");}
    static String close(){return t("Закрыть","Close");}
    static String dailyHistory(){return t("История за сутки","24-hour history");}
    static String delete(){return t("Удалить","Remove");}
    static String cancel(){return t("Отмена","Cancel");}
    static String overnight(){return t("Ночные замеры","Overnight readings");}
    static String co2Rules(){return t("Автоматика по CO₂","CO₂ automation");}
    static String save(){return t("Сохранить","Save");}
    static String restore(){return t("Восстановить","Restore");}
    static String back(){return t("Назад","Back");}
    static String ac(){return t("Сплит","AC");}
    static String breezer(){return t("Бризер","Breezer");}
    static String devices(){return t("Устройства и комнаты","Devices and rooms");}
    static String rooms(){return t("Комнаты","Rooms");}
    static String backup(){return t("Резервная копия","Backup");}
    static String restoreFile(){return t("Восстановить из файла","Restore from file");}
    static String diagnostics(){return t("Диагностика","Diagnostics");}
    static String loginReport(){return t("Отчёт о входе","Sign-in report");}
    static String outdoor(){return t("Воздух на улице","Outdoor air");}
    static String add(){return t("Добавить","Add");}
    static String connection(){return t("Связь с устройствами","Device connection");}
    static String searchWifi(){return t("Поиск в Wi-Fi","Searching Wi-Fi");}
    static String cloud(){return t("Облако","Cloud");}
    static String hommynNames(){return t("Названия в Hommyn","Names in Hommyn");}
    static String linked(){return t("Подключён","Linked");}
    static String of(){return t(" из "," of ");}
    static String watchReady(){return t("Часы подключены","Watch connected");}
    static String ofThree(){return t(" из 3"," of 3");}
    static String home(){return t("Мой дом","My home");}
    static String devicesPlural(){return t("устройств","devices");}
    static String smsCode(){return t("Код из СМС","SMS code");}
    static String emailCode(){return t("Код из письма","Email code");}
    static String checking(){return t("Проверяем…","Checking…");}
    static String getCode(){return t("Получить код","Get code");}
    static String methods(){return t("Способы входа","Sign-in methods");}
    static String email(){return t("Почта","Email");}
    static String showPassword(){return t("Показать пароль","Show password");}
    static String installFiles(){return t("Установите приложение Файлы","Install a file manager");}
    static String ionizer(){return t("Ионизация","Ionizer");}
    static String autoLetter(){return t("А","A");}
    static String search(){return t("Поиск","Searching");}
}
