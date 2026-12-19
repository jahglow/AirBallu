# progress — полоса и дуга

Для JS FA на HUAWEI WATCH GT 6 Pro используйте два типа из [Huawei Lite progress](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-lite-components-basic-progress/). В DevEco Studio 6.1.1 файл `sdk/default/openharmony/js/api/config/hml/basic/progress.json` из JS SDK 6.1.1.125 относит остальные варианты к Full. Базовый компонент доступен с API 4.

## Горизонтальная полоса

```html
<progress class="remaining" type="horizontal" percent="{{remaining}}"></progress>
```

```css
.remaining {
  width: 232px;
  height: 12px;
  stroke-width: 8px;
  color: #58edd1;
}
```

`type="horizontal"` используется по умолчанию. Толщину рисуемой линии задаёт `stroke-width`, место в раскладке задаёт `height`. Для API 5+ стандартная толщина равна 4px. Цвет заполненной части задаёт `color`. В таблице специальных стилей горизонтальной полосы нет отдельного параметра цвета незаполненной части. Проверьте фактический вид `background-color` на устройстве, прежде чем считать его цветом дорожки.

Если верх полосы срезан, сначала сравните кадры при высоте элемента 8px и 12px с неизменной толщиной 8px. Проверьте высоту и отступы контейнера, соседние строки и перекрытия в `stack`. При масштабировании округляйте высоту и толщину согласованно. Не используйте фон всей строки для компенсации обрезки. В AirBallu ресурс фильтра показывают как индикатор, обработчик нажатия закрепляют за отдельной кнопкой обновления.

## Дуга

```html
<progress class="fanArc" type="arc" percent="{{left}}"></progress>
```

```css
.fanArc {
  width: 466px;
  height: 466px;
  center-x: 233px;
  center-y: 233px;
  radius: 224px;
  stroke-width: 14px;
  start-angle: 206deg;
  total-angle: 128deg;
  color: #58edd1;
  background-color: #263344;
}
```

Пример повторяет геометрию левой дуги AirBallu на макете 466 × 466. Для правой дуги в том же `stack` используются `154deg` и `-128deg`. Отсчёт `start-angle` идёт от 12 часов по часовой стрелке, диапазон 0…360°. `total-angle` задаёт полный размах от −360° до 360°. Отрицательный знак меняет направление. Задавайте `center-x`, `center-y`, `radius` вместе. Координаты отсчитываются от левого верхнего угла элемента. Штрих утолщается внутрь круга. Для дуги `background-color` задаёт цвет оставшейся части. См. [стили Lite у Huawei](https://developer.huawei.com/consumer/en/doc/harmonyos-references-V13/js-lite-components-basic-progress-V13/) и [описание OpenHarmony](https://raw.githubusercontent.com/openharmony/docs/master/zh-cn/application-dev/reference/apis-arkui/arkui-js-lite/js-lite-components-basic-progress.md).

## Обновление и события

- `percent` — число 0…100, по умолчанию 0. Привязывайте число без символа процента. Проверяйте конечность значения до ограничения диапазона. Для отсутствующего измерения выводите отдельное обозначение.
- `type` неизменяем после создания. При смене типа создайте другой элемент. В Lite отсутствуют `ring`, `scale-ring`, `circular`, `secondarypercent` и `clockwise`.
- Общие атрибуты — `id`, `class`, `style`, `ref`. Дочерние элементы не поддерживаются. Для надписи внутри дуги поместите текст поверх неё в `stack` и проверьте, не заслоняет ли прямоугольный фон дугу.
- События — `click`, `longpress`, `swipe` с API 5. Автоматического ввода нового значения через жест нет. Проверьте 0, 1, 50, 99 и 100 процентов на экране GT 6 Pro, при необходимости на меньшей модели.
