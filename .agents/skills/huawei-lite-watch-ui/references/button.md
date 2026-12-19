# Кнопка — input типа button

В Lite HML отдельного тега `<button>` нет. Используйте [input](input.md) с атрибутом `value` для подписи. В карте Lite DevEco Studio 6.1.1 компонент помечен как атомарный, дочерние элементы исключены.

```html
<input class="action" type="button" value="Подключить" on:click="connect" />
```

```css
.action { width: 272px; height: 68px; border-radius: 34px; background-color: #145649; color: #ffffff; font-size: 30px; }
```

## Размеры и события

Штатный размер 100 × 50 px, белый шрифт 30 px. Для русских глаголов задавайте ширину явно. На круглом экране GT 6 Pro проверяйте оба края кнопки на высоте её размещения. Длина доступной хорды уменьшается к нижнему краю.

Основное действие назначайте на `click`. Для удержания есть `longpress`, для быстрого жеста — `swipe`. Событие `change` относится к выбору состояния. Для блокировки повторной команды проверяйте признак ожидания в JS до отправки. Отдельный атрибут `disabled` для кнопки в справочнике Lite не указан.

## Значок и подпись

Объедините [image](image.md) и [text](text.md) внутри [div](div.md). Обработчик назначьте всей строке один раз. В примере `icon` содержит путь к локальному ресурсу. Проверьте касание фона, значка и текста по отдельности.

```html
<div class="row" on:click="openRoom">
  <image style="width: 40px; height: 40px;" src="{{icon}}" />
  <text style="width: 224px; height: 48px; color: #ffffff;">{{room}}</text>
</div>
```

```css
.row { width: 312px; height: 76px; flex-direction: row; justify-content: center; align-items: center; border-radius: 38px; background-color: #203532; }
```

## Источники

[Huawei Lite — input](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-lite-components-basic-input/) · [OpenHarmony Lite — input](https://github.com/openharmony/docs/blob/master/en/application-dev/reference/apis-arkui/arkui-js-lite/js-lite-components-basic-input.md)

Локальная сверка для JS FA и Lite Wearable в DevEco Studio 6.1.1 — `sdk/default/openharmony/js/build-tools/ace-loader/lib/templater/lite_component_map.js`.
