# tab-bar — условная поддержка заголовков вкладок

**На GT 6 Pro поддержка не подтверждена.** В OpenHarmony компонент собирается при `FEATURE_COMPONENT_TABS`. Карта DevEco подтверждает лишь то, что сборщик распознаёт тег.

## Свойства и события

- Родитель — [tabs](tabs.md). Прямые дети — только [text](text.md). Значки и вложенные контейнеры не входят в разрешённую структуру.
- Для `mode` локальная карта указывает только `fixed`. Задайте ширину и высоту полосы. Делайте названия короткими. На круглом экране проверьте обрезку первого и последнего заголовков.
- Каждый заголовок соответствует панели [tab-content](tab-content.md) с тем же порядковым номером.
- Своего события переключения карта не объявляет. Обрабатывайте `change` на родительском `tabs`.

Минимальный диагностический фрагмент есть в [tabs](tabs.md). До проверки на конкретной прошивке используйте ряд [кнопок](button.md) с явным состоянием выбранного раздела.

## Источники

[Карта компилятора OpenHarmony](https://github.com/openharmony/developtools_ace_js2bundle/blob/master/ace-loader/plugin/templater/lite_component_map.js) · [Условия регистрации компонентов](https://github.com/openharmony/arkui_ace_engine_lite/blob/master/frameworks/src/core/components/component_factory.h) · [Реализация tab-bar](https://github.com/openharmony/arkui_ace_engine_lite/blob/master/frameworks/src/core/components/tab_bar_component.cpp)

Локальная сверка для JS FA и Lite Wearable в DevEco Studio 6.1.1 — `sdk/default/openharmony/js/build-tools/ace-loader/lib/templater/lite_component_map.js`.
