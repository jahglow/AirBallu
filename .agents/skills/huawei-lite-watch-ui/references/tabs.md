# tabs — условная поддержка вкладок

**На GT 6 Pro поддержка не подтверждена.** Карта Lite в DevEco Studio 6.1.1 знает тег. В OpenHarmony за регистрацию отвечает флаг `FEATURE_COMPONENT_TABS`. Публичной гарантии Huawei Lite для целевой прошивки не найдено. Для основной навигации используйте [swiper](swiper.md) или [кнопки](button.md).

## Структура для отдельной пробы

В реализации OpenHarmony допускаются два прямых дочерних элемента, один [tab-bar](tab-bar.md) и один [tab-content](tab-content.md). Заголовки сопоставляются с панелями по порядку. При разном количестве движок берёт меньшее из двух чисел.

```html
<tabs style="width: 320px; height: 280px;" on:change="changed">
  <tab-bar mode="fixed" style="width: 320px; height: 56px;">
    <text>Дом</text>
    <text>Улица</text>
  </tab-bar>
  <tab-content>
    <div><text>В комнате</text></div>
    <div><text>На улице</text></div>
  </tab-content>
</tabs>
```

Карта объявляет событие `change` у родителя. Получите состав аргумента в отдельном тесте. Для `tabs` в карте Lite нет атрибута `index`. Сначала проверьте запуск, появление обеих подписей и смену панели на отдельной странице. Не загружайте пробу в стартовом модуле.

## Источники

[Карта компилятора OpenHarmony](https://github.com/openharmony/developtools_ace_js2bundle/blob/master/ace-loader/plugin/templater/lite_component_map.js) · [Условия регистрации компонентов](https://github.com/openharmony/arkui_ace_engine_lite/blob/master/frameworks/src/core/components/component_factory.h) · [Реализация tabs](https://github.com/openharmony/arkui_ace_engine_lite/blob/master/frameworks/src/core/components/tabs_component.cpp)

Локальная сверка для JS FA и Lite Wearable в DevEco Studio 6.1.1 — `sdk/default/openharmony/js/build-tools/ace-loader/lib/templater/lite_component_map.js`.
