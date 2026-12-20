# image — локальная картинка

Укажите путь в `src` от корня ресурсов JS, например `/common/room.png`. Используйте PNG или JPG. Для динамической иконки задайте `icon` в данных страницы. Применяйте полное имя `image`, хотя карта компилятора также знает псевдоним `img`.

```html
<image class="icon" src="{{icon}}" on:click="openRoom" />
```

```css
.icon { width: 40px; height: 40px; opacity: 1; }
```

Компонент не принимает детей. Доступны `id`, `class`, `style`, `ref`, а также `click`, `longpress`, `swipe`. Для общей области касания с подписью перенесите обработчик на родительский [div](div.md).

## Размер пакета

На части Lite-устройств сборщик заранее преобразует ресурс в растр. Оценка для одного несжатого кадра равна ширине исходника × высоте × 4 байта без служебных данных. Иконка 40 × 40 требует около 6 400 байт, фон 466 × 466 — 868 624. Уменьшение размера только в CSS не уменьшает исходный растр.

Экспортируйте файлы под реальный размер отображения, переиспользуйте иконки. Проверьте наличие ресурсов в собранном пакете, включая сгенерированные растровые файлы, и отображение прозрачных краёв на часах. Для [анимации](image-animator.md) бюджет нужен на каждый кадр.

В проверенной сборке DevEco 6.1.1 для Lite к каждому PNG добавляется `.png.bin` размером `8 + 4 × ширина × высота` байт. Учитывайте оба файла. Обрезайте прозрачные поля до сборки, отделяйте общий фон от данных и проверяйте растяжение через `object-fit:fill` в симуляторе. Не удаляйте бинарные растры из пакета вручную.

В AirBallu 1.0.39 на DevEco Lite 6.1.1 CSS linear-gradient прошёл сборку, но не дал градиента в симуляторе. Общая маска 16 × 235 px задаёт затухание поверх цвета страницы. Скругление верхнего края задаётся в CSS. Сами данные рисует [chart](chart.md).

## Источники

[Huawei Lite — image](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-lite-components-basic-image/) · [OpenHarmony Lite — image](https://github.com/openharmony/docs/blob/master/en/application-dev/reference/apis-arkui/arkui-js-lite/js-lite-components-basic-image.md)

Локальная сверка для JS FA и Lite Wearable в DevEco Studio 6.1.1 — `sdk/default/openharmony/js/build-tools/ace-loader/lib/templater/lite_component_map.js`.
