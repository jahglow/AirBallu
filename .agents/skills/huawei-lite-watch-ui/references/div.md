# div — строка или колонка

Контейнер с дочерними компонентами. Подходит для корня страницы JS FA, строк списка и составных [кнопок](button.md). Строку текста оберните в [text](text.md). Общие атрибуты — `id`, `class`, `style`, `ref`.

```html
<div class="tile" on:click="openRoom">
  <text class="room">{{room}}</text>
  <text class="room">{{status}}</text>
</div>
```

```css
.tile { width: 320px; height: 104px; flex-direction: column; justify-content: center; align-items: center; }
.room { width: 292px; height: 44px; font-size: 28px; color: #ffffff; text-align: center; }
```

## Раскладка и события

- `flex-direction` выбирает основную ось. По умолчанию `row`, вертикальная колонка — `column`.
- `flex-wrap` по умолчанию `nowrap`. Для переноса задайте `wrap` при создании.
- `justify-content` вдоль основной оси принимает `flex-start`, `center`, `flex-end`, `space-between` и `space-around`.
- `align-items` по второй оси принимает `flex-start`, `center`, `flex-end` и с API 5 `stretch`.
- Задайте `width` и `height`. Учитывайте `padding`, `margin` и рамку при расчёте места. Для наложения используйте [stack](stack.md).
- События `click`, `longpress`, `swipe` назначайте контейнеру для общей области ввода. Проверяйте, не конфликтует ли свайп с [перелистыванием](swiper.md) или [прокруткой](list.md).

## Источники

[Huawei Lite — div](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-lite-components-container-div/) · [OpenHarmony Lite — div](https://github.com/openharmony/docs/blob/master/en/application-dev/reference/apis-arkui/arkui-js-lite/js-lite-components-container-div.md)

Локальная сверка для JS FA и Lite Wearable в DevEco Studio 6.1.1 — `sdk/default/openharmony/js/build-tools/ace-loader/lib/templater/lite_component_map.js`.
