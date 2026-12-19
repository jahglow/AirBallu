# picker-view — выбор варианта или времени

Выберите `type` при создании. Менять его на лету нельзя. У компонента нет дочерних элементов. В Lite для выбора документировано событие `change`.

| Тип | Вход | Результат |
| --- | --- | --- |
| `text` по умолчанию | Привяжите массив строк к `range`. `selected` задаёт индекс строкой, начиная с `"0"`. | `e.newValue` и `e.newSelected` |
| `time` | `selected` в формате `HH:mm`, изначально `00:00`. | `e.hour` и `e.minute` |

```html
<picker-view class="picker" ref="selector" type="text" range="{{options}}" selected="{{position}}" on:change="choose" />
```

```css
.picker { width: 300px; height: 192px; color: #a0a0a0; font-size: 26px; selected-color: #ffffff; selected-font-size: 32px; }
```

```js
export default {
  data: { options: ['15 мин', '30 мин', '60 мин'], position: '0' },
  choose: function (e) { this.position = String(e.newSelected) }
}
```

## Коронка и подтверждение

В OpenHarmony Lite метод `this.$refs.selector.rotation({ focus: true })` запрашивает фокус для одной колонки. Снимайте его через `rotation({ focus: false })` при скрытии. Для нескольких колонок сначала выберите колонку касанием. На GT 6 Pro проверьте наличие метода и реакцию именно на физическую коронку. Сохраните сенсорное управление.

Для длительности используйте список интервалов. Поле времени суток не задаёт длительность. При прокрутке меняйте локальный выбор, для его применения используйте отдельную [кнопку](button.md).

## Источники

[Huawei Lite — picker-view](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-lite-components-basic-picker-view/) · [OpenHarmony Lite — picker-view](https://github.com/openharmony/docs/blob/master/en/application-dev/reference/apis-arkui/arkui-js-lite/js-lite-components-basic-picker-view.md)

Локальная сверка для JS FA и Lite Wearable в DevEco Studio 6.1.1 — `sdk/default/openharmony/js/build-tools/ace-loader/lib/templater/lite_component_map.js`.
