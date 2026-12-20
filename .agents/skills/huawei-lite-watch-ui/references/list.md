# list — прокручиваемое меню

Для JS FA на HUAWEI WATCH GT 6 Pro. В [справочнике Huawei Lite](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-lite-components-container-list/) компонент доступен с API 4. Его прямыми детьми могут быть только [list-item](list-item.md). Фиксированный заголовок, индикатор страницы и кнопки размещайте рядом со списком. Внутри [swiper](swiper.md) прямой дочерний `list` запрещён.

## Размеры и направление

Общие атрибуты — `id`, `class`, `style`, `ref`. Задайте ширину и высоту области прокрутки, а также размеры каждой строки. Оставьте место для заголовка и нижнего края круглого дисплея. При `flex-direction: column` строки идут сверху вниз, это штатное направление списка. Для горизонтального списка укажите `row` до создания. Динамическая смена направления на Lite не поддерживается.

```html
<list class="menu" ref="menu" on:scrollend="stopped">
  <list-item class="row" for="{{rooms}}">
    <text class="room" on:click="choose($item)">{{$item.name}}</text>
  </list-item>
</list>
```

```css
.menu { width: 320px; height: 288px; flex-direction: column; }
.row { width: 320px; height: 72px; }
.room { width: 320px; height: 72px; font-size: 28px; color: #ffffff; text-align: center; }
```

Этот пример показывает список устройств. В примере `rooms` — массив объектов с полем `name`. Обработчики `choose` и `stopped` определяет страница. Разместите список по центру родительского контейнера.

## Прокрутка и события

- `this.$refs.menu.scrollTo({ index: i })` прокручивает к строке с числовым индексом от 0. Вызывайте после появления списка. Проверяйте границы при изменении массива. Параметры скорости, кривой и пиксельного смещения не описаны. [Реализация OpenHarmony](https://github.com/openharmony/arkui_ace_engine_lite/blob/36d348404f8a331d05043e8fc2b27e5758e7c74c/frameworks/src/core/components/list_component.cpp#L181-L197) читает `index`.
- Для коронки в `onShow` вызовите `this.$refs.menu.rotation({ focus: true })`, в `onHide` передайте `false`. При условном создании сначала проверьте наличие ссылки и метода. Фокус должен получать видимый компонент. [Руководство Huawei по Lite](https://developer.huawei.com/consumer/en/doc/lite-wearable-guides/lite-wearable-bpta-guide/) перечисляет list, slider и swiper.
- Событие `scrollend` означает остановку. Индекс и смещение в событии не обещаны. Для возврата к выбранной строке сохраните её идентификатор при нажатии и найдите текущий индекс после обновления данных.
- Поддержаны `click`, `longpress` и с API 5 `swipe`. Для открытия карточки привязывайте действие к конкретной строке. Вертикальный свайп должен прокручивать список. См. [жесты](gestures.md).

## Расхождения SDK и документации

В DevEco Lite Simulator 6.1.1 при 466 × 466 и лимите 128 КиБ проверили список из девяти строк высотой 106 px. Область списка 466 × 320 px, ширина содержимого строки 360 px. В двух прогонах с `scrollbar="on"` и `"off"` на 92 кадрах справа не появилась полоса. При повторном опыте обработчик `stopped(state,index)` получил пары (0,2), (0,4), (0,2), (0,0). В первом опыте читали только нулевой аргумент. [Открытый движок](https://github.com/openharmony/arkui_ace_engine_lite/blob/36d348404f8a331d05043e8fc2b27e5758e7c74c/frameworks/src/core/components/event_listener.cpp#L171-L187) передаёт два числа. [Точка отсчёта](https://github.com/openharmony/arkui_ace_engine_lite/blob/36d348404f8a331d05043e8fc2b27e5758e7c74c/frameworks/src/core/components/list_component.cpp#L27-L48) расположена в 10 px от начала. Индекс указывает строку около верхнего края. Для трёх видимых карточек центральную строку оцениваем как index + 1 с ограничением у края. При отсутствии второго аргумента, дроби или выходе за границы оставляйте текущую геометрию. Событие не даёт координату для непрерывного изменения масштаба.

При вложении в горизонтальный swiper проверяйте `grab:swipe` на вертикальном списке. В изолированной пробе дрейф при диагональном жесте 40 × 215 px снизился с 40 до 0 px. В [настройках AirBallu](../../../../tools/gt/lists.cjs) горизонтальный жест вправо внутри списка вызывает `menuSwipe` после распознавания. Для интерактивного возврата оставьте свободное поле у края. При ширине списка 388 из 466 px это 39 px с каждой стороны, на FIT 372 из 408 px дают 18 px. Проверьте оба варианта в `--fast-scroll` для бризера и `--fast-scroll-ac` для кондиционера. У списка устройств собственный маршрут. Не переносите туда перехват без проверки смены группы.

В DevEco Studio 6.1.1 под `sdk/default/openharmony/js/` файл `build-tools/ace-loader/lib/templater/lite_component_map.js` разрешает `list-item` и выделяет только `scrollend` как специальное событие списка. Справочник Lite также указывает `scrolltop` и `scrollbottom` с API 8. При этом `api/config/hml/container/list.json` помечает оба события, непрерывный `scroll`, настройку `scrollbar` и событие `rotation` как Full. Не привязывайте критическое действие к достижению края без отдельного теста на часах. Метод `rotation({ focus })` для получения фокуса описан отдельно от события поворота.

## Дуга и стоимость прокрутки

В [базовом C++ компоненте](https://github.com/openharmony/arkui_ui_lite/blob/master/frameworks/components/ui_abstract_scroll.cpp#L432-L448) есть выбор UIArcScrollBar или UIBoxScrollBar. [UIList](https://github.com/openharmony/arkui_ui_lite/blob/master/frameworks/components/ui_list.cpp#L347-L395) может обновлять его при движении. Эти возможности не гарантируют доступ из JS Lite. В DevEco Lite 6.1.1 настройка `scrollbar="on" shapemode="round"` без нашего индикатора не вывела полосу у AirBallu.

В меню настроек бризера и кондиционера используйте штатный list с `grab:swipe="menuSwipe"`. Прокрутку, инерцию и видимость полосы определяет движок Lite. Отсутствие полосы допустимо. Проверьте сгенерированные меню в dial и climate. Не должно быть своей дорожки, ползунка, обработчиков `rail*`, подписок на касания для расчёта смещения или `on:scrollend` у списка. Это правило не касается жестов регулировки, шкал фильтров и точек страниц.

Только в [списке устройств AirBallu](../../../../tools/watch-ui/list.cjs) используйте две узкие дуги progress, для FIT две прямые полосы. На GT 466 × 466 каждая дуга занимает область 28 × 160 от (438,153), центр относительно области (−205,80). Такой [центр и радиус](https://github.com/openharmony/arkui_ace_engine_lite/blob/master/frameworks/src/core/components/circle_progress_component.cpp#L92-L107) проверены в симуляторе. Во время движения считайте смещение по запомненной геометрии, после инерции уточняйте его по scrollend. Не обещайте измерение пиксельной позиции списка и FPS физических часов по симулятору.
