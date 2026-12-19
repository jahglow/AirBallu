# Среда приложений WATCH GT 6 Pro

Для AirBallu на HarmonyOS 6.1.0, API 23, в DevEco Studio 6.1.1 используйте **Lite Wearable, JS FA, HML и CSS**. В [руководстве Huawei](https://developer.huawei.com/consumer/en/doc/lite-wearable-guides/lite-wearable-bpta-guide/) этому соответствует шаблон `[Lite]Empty Ability`. В `watch-gt/entry/src/main/config.json` проверьте `deviceType` со значением `liteWearable` и `srcLanguage` со значением `js`.

## Где проходит граница

В [матрице моделей Huawei](https://developer.huawei.com/consumer/cn/doc/harmonyos-releases/support-device/) для 6.1.0(23) WATCH GT 6 и GT 6 Pro вместе с FIT 4 и FIT 4 Pro относятся к Lite Wearable. WATCH 5 и WATCH Ultimate 2 относятся к Wearable. Для 26.0.0 WATCH GT 7 и GT 7 Pro также указаны в Lite Wearable.

- [Huawei разделяет языки интерфейса](https://developer.huawei.com/consumer/en/doc/doccenter-multi-device/bpta-smartwatch/). На Lite поддерживается JS, на Wearable доступны также приложения ArkTS. Проверяйте профиль конкретного API даже при совпадении версии ОС.
- В [DevEco Studio 26.0.1](https://developer.huawei.com/consumer/en/doc/harmonyos-releases/deveco-studio-new-features-2601) появился [шаблон `[Lite]Native C++`](https://developer.huawei.com/consumer/en/doc/doccenter-deveco-studio/ide-template) для библиотек `.so`, добавлены ABI `armv8m` и `riscv32`. Huawei не подтверждает в этих материалах загрузку таких библиотек на GT 6 Pro с API 23 или на конкретной прошивке GT 7 Pro. Поддержка сборки библиотек сама по себе не даёт доступа к системному рендереру.
- [Quick App](https://developer.huawei.com/consumer/en/quickApp/) использует отдельный [пакет RPK](https://developer.huawei.com/consumer/en/doc/tools-guides/ide-rpk-0000001183309176/). Для стороннего приложения GT Huawei описывает подписанный HAP. Публичного пути запуска RPK на этих моделях не найдено.

## Как приблизиться к системной плавности

Публичного API для подключения AirBallu к внутреннему рендереру штатных приложений GT в проверенных материалах нет. Для доступных эффектов используйте [компоненты Lite](registry.md).

1. Для перелистывания небольших панелей выберите [swiper](swiper.md). Для длинного меню используйте [list](list.md). [Замена страницы](router.md) уничтожает предыдущую страницу и не позволяет настраивать анимацию перехода.
2. По [справочнику анимаций Lite](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-lite-components-common-animation/) в `@keyframes` доступны `translateX`, `translateY`, изменение фона и размеров. Укажите ненулевую `animation-duration`. Поворот `rotate` разрешён только в ключевых кадрах для изображения исходного размера. Нельзя привязать угол к данным. Для собственных шкал используйте [canvas](canvas.md), для коротких последовательностей кадров — [image-animator](image-animator.md).
3. Сначала покажите локальный экран, затем обновите его данными телефона. Для тяжёлых скрытых блоков применяйте [`if`](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-lite-framework-syntax-hml/). При `show=false` узел остаётся в виртуальном дереве. Обновляйте изменившиеся поля и освобождайте таймеры при уходе со страницы.
4. Сравните холодный старт и серию свайпов на самих часах. Рекомендация Huawei уменьшить одну JS-страницу до 48 КБ относится к [ошибке установки 34](https://developer.huawei.com/consumer/en/doc/lite-wearable-guides/lite-wearable-bpta-guide/). Она не определяет размер кучи, частоту кадров или предел HAP.
