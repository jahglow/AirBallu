# stack — наложение слоёв

Прямые дети размещаются в одной области. Следующий элемент рисуется поверх предыдущего. Общие атрибуты контейнера — `id`, `class`, `style`, `ref`. Для обычного последовательного расположения используйте [div](div.md).

```html
<stack style="width: 240px; height: 240px;" on:click="openDetails">
  <image src="{{dialImage}}" style="width: 240px; height: 240px;" />
  <text style="left: 20px; top: 96px; width: 200px; height: 48px; text-align: center; color: #ffffff;">{{value}}</text>
</stack>
```

## Координаты и касания

Задавайте размеры контейнера и детей явно. Для смещения от левого верхнего угла задайте дочернему элементу `left` и `top` в пикселях. Проценты для этих координат и `margin` у прямых детей не поддерживаются. Для внутренних отступов группы вложите [div](div.md).

Доступны `click`, `longpress` и `swipe`. Для общей кнопки ставьте обработчик на контейнер и проверяйте нажатие в зоне перекрытия. Если верхний слой интерактивен, проверьте отдельно, какой из обработчиков фактически вызван. Избегайте нескольких полноэкранных [изображений](image.md) на старте.

## Источники

[Huawei Lite — stack](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-lite-components-container-stack/) · [OpenHarmony Lite — stack](https://github.com/openharmony/docs/blob/master/en/application-dev/reference/apis-arkui/arkui-js-lite/js-lite-components-container-stack.md)

Локальная сверка для JS FA и Lite Wearable в DevEco Studio 6.1.1 — `sdk/default/openharmony/js/build-tools/ace-loader/lib/templater/lite_component_map.js`.
