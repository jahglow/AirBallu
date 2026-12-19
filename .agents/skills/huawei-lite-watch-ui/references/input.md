# input — кнопка, флажок и выбор одного варианта

Задайте тип при создании элемента. Динамическая смена `type` не поддерживается. Используйте закрывающий слеш без дочерних элементов. Общие атрибуты — `id`, `class`, `style`, `ref`.

| Тип | Свойства | Обработка |
| --- | --- | --- |
| `button` по умолчанию | `value` задаёт текст [кнопки](button.md) | `click` |
| `checkbox` | `checked` задаёт состояние, изначально `false` | `change`, новое состояние в `e.checked` |
| `radio` | Одинаковое `name` объединяет варианты. Обязательно уникальное в группе `value`. Выбранный вариант имеет `checked=true` | `change`, проверяйте `e.checked` |

```html
<div style="width: 250px; height: 76px; align-items: center;">
  <input type="checkbox" checked="{{enabled}}" on:change="changed" style="width: 52px; height: 52px;" />
  <text style="width: 180px; height: 46px;">Таймер</text>
</div>
```

В методе `changed(e)` присвойте `this.enabled = e.checked`. Дополнительно доступны `click`, `longpress` и `swipe`. Не дублируйте команду в двух обработчиках. Настройте размеры, рамку, скругление и отступы стилями. Для отдельной подписи флажка используйте [text](text.md).

## Граница поддержки

В карте компилятора встречаются `text`, `password`, `placeholder` и `maxlength`. Публичный справочник Lite перечисляет только три типа из таблицы. В [фабрике OpenHarmony](https://github.com/openharmony/arkui_ace_engine_lite/blob/master/frameworks/src/core/components/component_factory.h) редактирование зависит от `FEATURE_COMPONENT_EDITTEXT`. Не требуйте экранной клавиатуры от GT 6 Pro. Для ограниченного набора значений подойдёт [picker-view](picker-view.md).

## Источники

[Huawei Lite — input](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-lite-components-basic-input/) · [OpenHarmony Lite — input](https://github.com/openharmony/docs/blob/master/en/application-dev/reference/apis-arkui/arkui-js-lite/js-lite-components-basic-input.md)

Локальная сверка для JS FA и Lite Wearable в DevEco Studio 6.1.1 — `sdk/default/openharmony/js/build-tools/ace-loader/lib/templater/lite_component_map.js`.
