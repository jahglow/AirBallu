# canvas — рисование в HML

Для JS FA на HUAWEI WATCH GT 6 Pro доступен двумерный контекст Lite с API 5. В DevEco Studio 6.1.1, JS SDK 6.1.1.125 описание элемента находится в `sdk/default/openharmony/js/api/config/hml/canvas/canvas.json`. Возможности контекста перечислены отдельно в [Huawei Lite CanvasRenderingContext2D](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-lite-components-canvas-canvasrenderingcontext2d/).

## Подключение

```html
<canvas id="bars" class="bars"></canvas>
```

```css
.bars { width: 288px; height: 80px; background-color: #080e16; }
```

Задайте `id` и размеры до обращения к элементу. После создания страницы получите `this.$element('bars').getContext('2d')`. Если холст появляется внутри `if`, дождитесь появления элемента. Не храните контекст в реактивных данных и не обращайтесь к нему после ухода со страницы. При замене страницы получайте контекст заново.

## Пример серых дорожек для 24 часов

Функция принимает до 24 нормализованных значений в процентах. Пропущенный час обозначен `null`. При новом ответе телефона вызывайте `paintHours` с полным массивом.

```js
export default {
  data: { hours: [] },
  onReady: function () {
    this.paintHours(this.hours)
  },
  paintHours: function (values) {
    var el = this.$element('bars')
    if (!el || !values) return
    var ctx = el.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#080e16'
    ctx.fillRect(0, 0, 288, 80)
    for (var i = 0; i < 24; i++) {
      var x = i * 12 + 2
      ctx.fillStyle = '#354558'
      ctx.fillRect(x, 0, 8, 80)
      var v = values[i]
      if (typeof v !== 'number' || !isFinite(v) || v < 0 || v > 100) continue
      var h = Math.round(v * 80 / 100)
      ctx.fillStyle = '#58edd1'
      if (h > 0) ctx.fillRect(x, 80 - h, 8, h)
      else ctx.fillRect(x + 2, 77, 4, 3)
    }
  }
}
```

Здесь серые полосы занимают одинаковую высоту. Метка у нижней границы отличает ноль от пропуска. Если она нужна, поясните значение метки в легенде. Размеры в функции должны соответствовать размеру холста на выбранном экране. Проверьте кадры после роста и уменьшения показаний, при пустом массиве и после повторного открытия страницы. Контролируйте использование памяти на длинной серии обновлений.

## Возможности Lite

| Задача | Публичный API |
|---|---|
| Прямоугольники | `fillStyle`, `fillRect(x,y,w,h)`, `strokeStyle`, `lineWidth`, `strokeRect(x,y,w,h)` |
| Контур | `beginPath()`, `moveTo(x,y)`, `lineTo(x,y)`, `rect(x,y,w,h)`, `closePath()`, `stroke()` |
| Окружность или дуга | `arc(x,y,r,startAngle,endAngle,anticlockwise)` с углами в радианах. Для обводки точки используйте отдельный путь от 0 до `2 * Math.PI`, затем `stroke()`. Последний параметр по умолчанию `false`. |
| Текст | `fillText(text,x,y)`, `font`, `textAlign` со значениями `left`, `center`, `right`. Проверьте кириллицу на устройстве. |

У элемента есть атрибуты `id`, `class`, `style`, `ref`. Дочерние компоненты не поддерживаются. События `click`, `longpress`, `swipe` относятся ко всему холсту. У нарисованных фигур своих обработчиков нет. В справочнике Lite отсутствуют гарантии для `clearRect`, `fill()`, `drawImage`, `save()`, `restore()` и WebGL. Пример заново закрашивает область непрозрачным фоном. Для обычных линий и дуг сначала рассмотрите [chart](chart.md) и [progress](progress.md).

Справочники по элементу и методам — [Huawei Lite canvas](https://developer.huawei.com/consumer/en/doc/harmonyos-references-V5/js-lite-components-canvas-canvas-V5/), [OpenHarmony canvas](https://raw.githubusercontent.com/openharmony/docs/master/zh-cn/application-dev/reference/apis-arkui/arkui-js-lite/js-lite-components-canvas-canvas.md) и [OpenHarmony CanvasRenderingContext2D](https://raw.githubusercontent.com/openharmony/docs/master/zh-cn/application-dev/reference/apis-arkui/arkui-js-lite/js-lite-components-canvas-canvasrenderingcontext2d.md).
