# router — смена страницы JS FA

Для HUAWEI WATCH GT 6 Pro с HarmonyOS 6.1 API 23. Локальная сверка проведена с DevEco Studio 6.1.1 и JS SDK 6.1.1.125 API 24. Проверяйте отметку `SystemCapability.ArkUI.ArkUI.Lite` у конкретного метода. У отдельных методов одного модуля могут быть разные требования.

## Стартовый маршрут

[Описание module в Huawei Lite Wearable](https://developer.huawei.com/consumer/en/doc/lite-wearable-guides/module-structure) определяет первый путь в `module.js[0].pages` как домашнюю страницу. Пути считаются относительно `module.abilities[].srcPath`. В AirBallu `watch-gt/entry/src/main/config.json` задаёт `MainAbility`, поэтому файлам `js/MainAbility/pages/rooms/rooms.{js,hml,css}` соответствует `pages/rooms/rooms`. Соблюдайте регистр и не добавляйте расширение в маршрут.

Для проекта сохраняйте первым `pages/index/index` и те же имена на диске. Открытый движок имеет [путь по умолчанию](https://github.com/openharmony/arkui_ace_engine_lite/blob/36d348404f8a331d05043e8fc2b27e5758e7c74c/frameworks/src/core/base/js_fwk_common.h#L334-L345) и [обработку пути /](https://github.com/openharmony/arkui_ace_engine_lite/blob/36d348404f8a331d05043e8fc2b27e5758e7c74c/frameworks/src/core/router/js_page_state_machine.cpp#L106-L132) с возможностью переопределения при сборке. Это практическая мера совместимости. Если в журнале есть только запуск приложения, проверьте соответствие манифеста, каталога и файла стартовой страницы в HAP до диагностики жестов.

## Замена страницы

AirBallu использует [@system.router](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-apis-system-router/). В `sdk/default/openharmony/js/api/@system.router.d.ts` модуль помечен устаревшим с API 8. Метод `replace` имеет профиль Lite, принимает `uri`, необязательные `params` и возвращает `void`. Вызов выполняйте из обработчика после отображения страницы.

```js
import router from '@system.router'

export default {
  data: { leaving: false, status: '' },
  openRooms: function () {
    if (this.leaving) return
    this.leaving = true
    try {
      router.replace({ uri: 'pages/rooms/rooms' })
    } catch (error) {
      this.leaving = false
      this.status = 'Не удалось открыть список'
    }
  }
}
```

[Справочник @ohos.router](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-apis-router/) описывает `replaceUrl` с API 9. Устаревание с API 18 имеет исключение для Lite Wearable. В примере JS и [руководстве по Lite](https://developer.huawei.com/consumer/en/doc/lite-wearable-guides/lite-wearable-bpta-guide/) используется `router.replaceUrl({ uri: 'pages/rooms/rooms' })`. Общая декларация `RouterOptions` в `api/@ohos.router.d.ts` указывает `url`. При миграции отдельно проверьте импорт, ключ маршрута и обработку отказа на реальных часах. Не вызывайте оба метода подряд.

## Возврат, состояние и анимация

- Huawei разрешает маршрутизацию после завершения рендера. Не вызывайте её в `onInit` и `onReady`. На первом экране показывайте короткую локальную разметку и оставьте пользователю явный переход.
- По [описанию жизненного цикла Lite](https://developer.huawei.com/consumer/en/doc/lite-wearable-guides/lite-wearable-bpta-guide/) при смене страницы движок уничтожает A через `onDestroy`, затем вызывает `onInit`, `onReady`, `onShow` страницы B. Снимайте таймеры и подписки, проверяйте запоздалые ответы. Для возврата явно заменяйте страницу на нужную. `push`, `back` и `getParams` из `@system.router` требуют Full.
- Перед заменой сохраните идентификатор комнаты, выбранную вкладку и позицию списка. Для короткоживущего состояния используйте [getApp().data](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-lite-framework-js-file/) с проверкой `typeof getApp === 'function'`. Не удерживайте там страницу или её `$refs`. При уходе приложения на главный экран Lite уничтожает процесс.
- Настраивать эффект перехода через `replaceUrl` нельзя. Для интерактивного перелистывания небольших панелей одной страницы используйте [swiper](swiper.md). Событие [swipe](gestures.md) позволяет выбрать маршрут по завершении жеста, но не предоставляет прогресс анимации замены страницы.
