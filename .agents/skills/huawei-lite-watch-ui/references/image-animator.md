# image-animator — покадровая анимация

Привяжите массив кадров к `images`. Для каждого кадра укажите локальный `src` в формате PNG, JPG или BMP. Обязательная `duration` задаёт длительность целого цикла в секундах или миллисекундах. При нуле воспроизведения нет. Дочерние компоненты не допускаются.

```html
<image-animator ref="fan" images="{{frames}}" duration="800ms" iteration="3" fixedsize="true" fillmode="forwards" style="width: 48px; height: 48px;" />
```

```js
export default {
  data: { frames: [{ src: '/common/fan1.png' }, { src: '/common/fan2.png' }] },
  onShow: function () { this.$refs.fan.start() },
  onHide: function () { this.$refs.fan.stop() }
}
```

## Режимы и события

- `iteration` задаёт число повторов. По умолчанию `infinite`. При `reverse="true"` кадры идут в обратном порядке.
- При `fixedsize="true"` размер общий. При `false` задайте каждому кадру `width`, `height`, `left` и `top`.
- `fillmode="forwards"` сохраняет последний кадр, `none` возвращает исходное состояние.
- Через `ref` доступны `start()`, `pause()`, `resume()`, `stop()` и `getState()`. Состояния — `playing`, `paused`, `stopped`. Повторный запуск начинает с первого кадра.
- Событие `stop` сообщает об остановке. Также доступны `click`, `longpress` и `swipe`.

Пути в примере условные. Подготовьте свои небольшие ресурсы и проверьте размер пакета по правилам [image](image.md). На GT 6 Pro проверьте запуск, скрытие и повторный показ страницы. Не оставляйте бесконечную анимацию за пределами видимой страницы.

## Источники

[Huawei Lite — image-animator](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-lite-components-basic-image-animator/) · [OpenHarmony Lite — image-animator](https://github.com/openharmony/docs/blob/master/en/application-dev/reference/apis-arkui/arkui-js-lite/js-lite-components-basic-image-animator.md)

Локальная сверка для JS FA и Lite Wearable в DevEco Studio 6.1.1 — `sdk/default/openharmony/js/build-tools/ace-loader/lib/templater/lite_component_map.js`.
