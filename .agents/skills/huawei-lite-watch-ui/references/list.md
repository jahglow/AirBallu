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

В примере `rooms` — массив объектов с полем `name`. Обработчики `choose` и `stopped` определяет страница. Разместите список по центру родительского контейнера.

## Прокрутка и события

- `this.$refs.menu.scrollTo({ index: i })` прокручивает к строке с числовым индексом от 0. Вызывайте после появления списка. Проверяйте границы при изменении массива. Параметры скорости, кривой и пиксельного смещения не описаны. [Реализация OpenHarmony](https://github.com/openharmony/arkui_ace_engine_lite/blob/36d348404f8a331d05043e8fc2b27e5758e7c74c/frameworks/src/core/components/list_component.cpp#L181-L197) читает `index`.
- Для коронки в `onShow` вызовите `this.$refs.menu.rotation({ focus: true })`, в `onHide` передайте `false`. При условном создании сначала проверьте наличие ссылки и метода. Фокус должен получать видимый компонент. [Руководство Huawei по Lite](https://developer.huawei.com/consumer/en/doc/lite-wearable-guides/lite-wearable-bpta-guide/) перечисляет list, slider и swiper.
- Событие `scrollend` означает остановку. Индекс и смещение в событии не обещаны. Для возврата к выбранной строке сохраните её идентификатор при нажатии и найдите текущий индекс после обновления данных.
- Поддержаны `click`, `longpress` и с API 5 `swipe`. Для открытия карточки привязывайте действие к конкретной строке. Вертикальный свайп должен прокручивать список. См. [жесты](gestures.md).

## Расхождения SDK и документации

В DevEco Studio 6.1.1 под `sdk/default/openharmony/js/` файл `build-tools/ace-loader/lib/templater/lite_component_map.js` разрешает `list-item` и выделяет только `scrollend` как специальное событие списка. Справочник Lite также указывает `scrolltop` и `scrollbottom` с API 8. При этом `api/config/hml/container/list.json` помечает оба события, непрерывный `scroll`, настройку `scrollbar` и событие `rotation` как Full. Не привязывайте критическое действие к достижению края без отдельного теста на часах. Метод `rotation({ focus })` для получения фокуса описан отдельно от события поворота.
