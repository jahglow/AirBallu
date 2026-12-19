# text — подписи и значения

Текст записывается между тегами как литерал или выражение. Дочерние компоненты не поддерживаются. Используйте `id`, `class`, `style`, `ref`, а для действий — `click`, `longpress` и `swipe`.

```html
<text class="room">{{room}}</text>
```

```css
.room { width: 252px; height: 48px; font-size: 30px; color: #ffffff; text-align: left; text-overflow: ellipsis; letter-spacing: 0px; }
```

## Если на часах пропала надпись

1. Установите явные `width` и `height` и проверьте размер родителя. Значения по умолчанию в справочнике равны нулю. Выведите статический текст «Детская 21 °C» на контрастном фоне, затем верните привязку.
2. Начните со штатного шрифта. В OpenHarmony Lite для `font-family` указан только `SourceHanSansSC-Regular`. Для GT 6 Pro проверьте на устройстве кириллицу, знак градуса, минус и многоточие. Не рассчитывайте на браузерные подстановки гарнитуры.
3. Проверьте `font-size` (обычно 30 px), `letter-spacing` (по умолчанию 2 px) и высоту. С API 10 можно указать `line-height` в пикселях. Без явного значения высота строки подбирается автоматически.
4. У `text-align` варианты `left`, `center`, `right`. У `text-overflow` доступны `clip` и `ellipsis`. Проверьте самую длинную строку в верхней и нижней частях круглого экрана. Для прокручиваемой подписи существует [marquee](marquee.md).

Валидатор знает атрибуты `type` и `value`, но для переносимого интерфейса Lite используйте обычное текстовое содержимое.

## Источники

[Huawei Lite — text](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-lite-components-basic-text/) · [OpenHarmony Lite — text](https://github.com/openharmony/docs/blob/master/en/application-dev/reference/apis-arkui/arkui-js-lite/js-lite-components-basic-text.md)

Локальная сверка для JS FA и Lite Wearable в DevEco Studio 6.1.1 — `sdk/default/openharmony/js/build-tools/ace-loader/lib/templater/lite_component_map.js`.
