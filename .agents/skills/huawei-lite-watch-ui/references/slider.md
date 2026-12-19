# slider — регулировка числового значения

У ползунка три числовых атрибута. По умолчанию `min=0`, `max=100`, `value=0`. Укажите начальное значение в пределах диапазона, задайте размеры и контраст между полосой `color` и заполненной частью `selected-color`. Дочерних элементов нет.

```html
<slider ref="level" min="1" max="6" value="{{level}}" on:change="adjust" style="width: 300px; height: 60px; color: #384544; selected-color: #58edd1;" />
```

```js
export default {
  data: { level: 2 },
  adjust: function (e) {
    var value = Math.round(e.value)
    if (value >= 1 && value <= 6 && value !== this.level) this.level = value
  }
}
```

## События и ограничения

С API 5 у `change` есть числовое `e.value`. Старое строковое поле `progress` устарело. События `click`, `longpress` и `swipe` доступны отдельно. Поле `step` в карте Lite отсутствует. Для ступенчатого выбора проверьте диапазон и округление в JS или используйте [picker-view](picker-view.md).

При перемещении ползунка обновляйте местное значение. Не отправляйте серию команд на прибор при каждом изменении. Отдельная [кнопка](button.md) позволяет подтвердить итог.

В справочнике OpenHarmony есть метод `rotation({ focus: true })` через `ref`. Для GT 6 Pro проверьте доступность метода и поведение коронки на физическом устройстве. После потери видимости страницы освобождайте запрошенный фокус через `rotation({ focus: false })`.

## Источники

[Huawei Lite — slider](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-lite-components-basic-slider/) · [OpenHarmony Lite — slider](https://github.com/openharmony/docs/blob/master/en/application-dev/reference/apis-arkui/arkui-js-lite/js-lite-components-basic-slider.md)

Локальная сверка для JS FA и Lite Wearable в DevEco Studio 6.1.1 — `sdk/default/openharmony/js/build-tools/ace-loader/lib/templater/lite_component_map.js`.
