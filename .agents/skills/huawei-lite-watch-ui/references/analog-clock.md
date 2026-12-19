# analog-clock — условная поддержка стрелочных часов

**На GT 6 Pro поддержка не подтверждена.** Тег присутствует в карте компилятора Lite. В OpenHarmony регистрация включается флагом `FEATURE_COMPONENT_ANALOG_CLOCK`. Это элемент страницы JS FA. Из него нельзя заключить, что приложение регистрируется как системный циферблат.

## Свойства и события

- `hour`, `min`, `sec` проверяются как числа. Открытая реализация устанавливает время в 24-часовом формате. Передавайте часы 0–23, минуты и секунды 0–59.
- Для стрелок предусмотрен дочерний компонент [clock-hand](clock-hand.md).
- Событие секундного тика в карте не заявлено. Проверьте отдельно начальную установку, последующее изменение времени и возврат после скрытия приложения. Не полагайтесь на непрерывное обновление в фоне.

Проверяйте компонент в отдельной диагностической сборке. Для отсчёта времени в AirBallu используйте [text](text.md) и пересчитывайте остаток по времени окончания при каждом показе. Рисунок шкалы можно вынести в [image](image.md).

## Источники

[Карта компилятора OpenHarmony](https://github.com/openharmony/developtools_ace_js2bundle/blob/master/ace-loader/plugin/templater/lite_component_map.js) · [Условия регистрации компонентов](https://github.com/openharmony/arkui_ace_engine_lite/blob/master/frameworks/src/core/components/component_factory.h) · [Реализация analog-clock](https://github.com/openharmony/arkui_ace_engine_lite/blob/master/frameworks/src/core/components/analog_clock_component.cpp)

Локальная сверка для JS FA и Lite Wearable в DevEco Studio 6.1.1 — `sdk/default/openharmony/js/build-tools/ace-loader/lib/templater/lite_component_map.js`.
