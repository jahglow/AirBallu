# Жесты и коронка на WATCH GT 6 Pro

JS FA Lite, DevEco Studio 6.1.1. Начните с событий, перечисленных в документации конкретного компонента. Например, [div](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-lite-components-container-div/), [list](list.md), [list-item](list-item.md) и [swiper](swiper.md) поддерживают нажатие, удержание и быстрый свайп. Доступность низкоуровневых касаний нужно проверять отдельно.

## Привязка

| HML | Назначение |
| --- | --- |
| `on:click="open"` | Короткое нажатие со всплытием к родителю. |
| `grab:click="confirm"` | Обработать нажатие на кнопке и остановить всплытие этого события. |
| `on:longpress="details"` | Удержание. Предусмотрите видимый путь к важной функции. |
| `on:swipe="swipe"` | Быстрый жест с API 5. Обработчик получает объект события. |
| `on:change="changed"` | У `swiper` и других компонентов значение зависит от компонента. Для слайда смотрите `e.index`. |

С API 5 `on:click` эквивалентен `on:click.bubble`, а `grab:click` эквивалентен `grab:click.bubble`. [Руководство Huawei по HML Lite](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-lite-framework-syntax-hml/) предупреждает, что после пересборки старый `onclick` может начать всплывать. Для вложенных действий задайте поведение явно. Остановка всплытия нажатия относится только к этому событию.

## Направление и конфликт действий

В обычном контейнере можно привязать горизонтальные жесты к двум действиям страницы. Пример предполагает, что методы `next` и `back` определены на странице.

```js
swipe: function (e) {
  if (!e || this.leaving) return
  if (e.direction === 'left') this.next()
  else if (e.direction === 'right') this.back()
}
```

- Значения `left`, `right`, `up`, `down` описывают движение пальца. [OpenHarmony EventUtil](https://github.com/openharmony/arkui_ace_engine_lite/blob/36d348404f8a331d05043e8fc2b27e5758e7c74c/frameworks/src/core/base/event_util.cpp#L63-L118) формирует `direction`, а также `globalX`, `globalY`, `target`, `currentTarget` и `timestamp`. Это ориентир для проверки прошивки, доступность всех полей на часах не гарантирована.
- Оставьте вертикаль прокручиваемому списку. Внутри горизонтального `swiper` меняйте индикатор через `change`. Если родитель также вызывает [router](router.md) для того же свайпа, получится двойной переход.
- На [QR](../../../../tools/gt/welcome.hml) оставьте `on:swipe="exitApp"`. При свайпе вправо [обработчик](../../../../tools/gt/welcome.js) закрывает сеанс и вызывает `app.terminate()` один раз. В рабочем списке результат тот же, включая старт из кэша. В демо вернитесь к QR. Дочерний экран закрывается на одну ступень без дублирующей кнопки. Проверяйте жест от левого края, отмену и повтор при активном запросе.
- Обновляйте состояние по завершении жеста. Не запускайте запросы к телефону на каждом движении пальца. У действий с последствиями оставьте отдельное подтверждение.

## Что требует проверки на часах

В JS SDK 6.1.1.125 общий список событий в `build-tools/ace-loader/lib/templater/lite_component_map.js` содержит `touchstart`, `touchmove`, `touchend`, `touchcancel` и `key`. В `api/config/hml/container/div.json`, `list.json`, `list-item.json` и `swiper.json` события касания помечены Full. Успешная компиляция не подтверждает доставку. Если для шкалы используется обработка координат, сохраните резервные кнопки и проверьте обработку отмены. В [открытом движке](https://github.com/openharmony/arkui_ace_engine_lite/blob/36d348404f8a331d05043e8fc2b27e5758e7c74c/frameworks/src/core/components/event_listener.cpp#L101-L154) один конец перетаскивания может вызвать и `swipe`, и `touchend`. Действие должно выполняться один раз.

Согласно [руководству Huawei по Lite Wearable](https://developer.huawei.com/consumer/en/doc/lite-wearable-guides/lite-wearable-bpta-guide/), фокус коронки поддерживают `list`, `slider`, `swiper`. В `onShow` передайте видимому компоненту `this.$refs.control.rotation({ focus: true })`. При скрытии отпустите фокус через `false`. Событие угла вращения `on:rotation` в профиле Full не заменяет этот метод. Для проверки на GT 6 Pro сравните медленное перетаскивание и быстрый свайп, диагональ, жест у края, касание внутри строки и вращение в обе стороны после возврата на страницу.
