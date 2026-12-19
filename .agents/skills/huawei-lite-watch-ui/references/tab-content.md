# tab-content — условная поддержка панелей вкладок

**На GT 6 Pro поддержка не подтверждена.** Карта компилятора содержит тег, а открытая реализация зависит от `FEATURE_COMPONENT_TABS`. Для основной версии подходит [swiper](swiper.md).

## Структура и события

Вставьте один `tab-content` внутрь [tabs](tabs.md) рядом с [tab-bar](tab-bar.md). Для каждой вкладки создайте прямого потомка [div](div.md) или [stack](stack.md). Подписи и значения размещайте внутри этой панели. Одиночный `text` прямым потомком в карте не предусмотрен.

В карте Lite для `tab-content` нет собственных атрибутов выбора или события смены вкладки. Слушайте `change` на `tabs`. Сохраняйте одинаковые порядок и количество заголовков и панелей. В [коде родителя](https://github.com/openharmony/arkui_ace_engine_lite/blob/master/frameworks/src/core/components/tabs_component.cpp) количество пар ограничивается меньшим из двух списков.

Для проверки используйте [пример с двумя панелями](tabs.md). Убедитесь, что после перехода назад видна нужная панель и касание скрытой панели не вызывает действие.

## Источники

[Карта компилятора OpenHarmony](https://github.com/openharmony/developtools_ace_js2bundle/blob/master/ace-loader/plugin/templater/lite_component_map.js) · [Условия регистрации компонентов](https://github.com/openharmony/arkui_ace_engine_lite/blob/master/frameworks/src/core/components/component_factory.h) · [Реализация tab-content](https://github.com/openharmony/arkui_ace_engine_lite/blob/master/frameworks/src/core/components/tab_content_component.cpp)

Локальная сверка для JS FA и Lite Wearable в DevEco Studio 6.1.1 — `sdk/default/openharmony/js/build-tools/ace-loader/lib/templater/lite_component_map.js`.
