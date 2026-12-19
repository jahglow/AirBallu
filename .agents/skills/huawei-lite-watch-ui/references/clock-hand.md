# clock-hand — условная поддержка стрелки

**На GT 6 Pro поддержка не подтверждена.** В OpenHarmony стрелки входят в сборку при `FEATURE_COMPONENT_ANALOG_CLOCK`. Использование возможно только внутри [analog-clock](analog-clock.md) по правилам локальной карты.

## Свойства и события

- Укажите `type`. Допустимы `hour`, `min`, `sec`, что соответствует часовой, минутной и секундной стрелкам.
- `src` задаёт путь к ресурсу изображения. Сборщик проверяет путь. Открытая реализация различает изображение и прямоугольную стрелку.
- Открытый код обрабатывает стили `pivot-x`, `pivot-y`, `color` и `opacity`. Доступность этих стилей в конкретной версии компилятора и прошивки GT требует отдельной проверки.
- Самостоятельных событий движения в карте нет. Время задаёт родительский компонент.

Проверяйте положение центра вращения на фиксированных значениях времени, например в полночь и в три часа. До подтверждения на устройстве используйте статическую [картинку](image.md) и текстовое время.

## Источники

[Карта компилятора OpenHarmony](https://github.com/openharmony/developtools_ace_js2bundle/blob/master/ace-loader/plugin/templater/lite_component_map.js) · [Условия регистрации компонентов](https://github.com/openharmony/arkui_ace_engine_lite/blob/master/frameworks/src/core/components/component_factory.h) · [Реализация clock-hand](https://github.com/openharmony/arkui_ace_engine_lite/blob/master/frameworks/src/core/components/clock_hand_component.cpp)

Локальная сверка для JS FA и Lite Wearable в DevEco Studio 6.1.1 — `sdk/default/openharmony/js/build-tools/ace-loader/lib/templater/lite_component_map.js`.
