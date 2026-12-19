# switch — двоичный переключатель

Передайте логическое значение в `checked`, по умолчанию `false`. На событии `change` прочитайте `e.checked`. Используйте логическое поле в данных, чтобы строка `"false"` не стала истинным значением в JS.

```html
<div style="width: 320px; height: 80px; align-items: center;">
  <text style="width: 206px; height: 46px;">Подсветка</text>
  <switch checked="{{enabled}}" on:change="changed" style="width: 96px; height: 56px;" />
</div>
```

```js
export default {
  data: { enabled: false },
  changed: function (e) {
    if (this.enabled !== e.checked) this.enabled = e.checked
  }
}
```

## События и ограничения

Общие атрибуты — `id`, `class`, `style`, `ref`. Подпись размещайте рядом через [text](text.md) и [div](div.md). Внутри `switch` детей нет. Задайте размеры и проверьте оба положения на часах.

Поддерживаются `click`, `longpress` и `swipe`. Одновременная инверсия состояния в `click` и `change` может отменить действие. Для удалённой настройки показывайте отдельно последнее подтверждённое состояние и ожидание ответа. В примере меняются только данные страницы.

## Источники

[Huawei Lite — switch](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-lite-components-basic-switch/) · [OpenHarmony Lite — switch](https://github.com/openharmony/docs/blob/master/en/application-dev/reference/apis-arkui/arkui-js-lite/js-lite-components-basic-switch.md)

Локальная сверка для JS FA и Lite Wearable в DevEco Studio 6.1.1 — `sdk/default/openharmony/js/build-tools/ace-loader/lib/templater/lite_component_map.js`.
