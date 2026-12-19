# qrcode — ссылка на обновления

Для JS FA на HUAWEI WATCH GT 6 Pro компонент доступен с API 5. Профиль Lite присутствует в `sdk/default/openharmony/js/api/config/hml/basic/qrcode.json` в DevEco Studio 6.1.1, JS SDK 6.1.1.125. Разметку сверяйте с [Huawei Lite qrcode](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-lite-components-basic-qrcode/) и [OpenHarmony JS Lite](https://raw.githubusercontent.com/openharmony/docs/master/zh-cn/application-dev/reference/apis-arkui/arkui-js-lite/js-lite-components-basic-qrcode.md).

## Пример для AirBallu

```html
<div class="qrFrame">
  <qrcode class="releaseCode" value="https://github.com/jahglow/AirBallu/releases/latest"></qrcode>
</div>
```

```css
.qrFrame {
  width: 264px;
  height: 264px;
  background-color: #ffffff;
  justify-content: center;
  align-items: center;
}
.releaseCode {
  width: 224px;
  height: 224px;
  color: #000000;
  background-color: #ffffff;
}
```

На этом Mac в официальном Lite Simulator для указанной ссылки размер 198 × 198 дал косые полосы. При 224 × 224 Core Image успешно распознал URL со снимка экрана. В примере белая рамка 264 × 264 оставляет ещё 20px с каждой стороны. Это результат для конкретных данных и рендера. При смене URL или масштаба заново подберите размер с учётом целого шага модулей и проверьте декодирование.

Пример рассчитан на макет 466 × 466. Центрируйте белую рамку внутри экрана. На маленьком дисплее уменьшайте её и код пропорционально, сохраняя белую зону со всех сторон. Проверяйте углы белой рамки на круглом дисплее. Подпись «Обновление Android» размещайте отдельно.

## Свойства и события

- `value` — обязательная строка длиной до 256 символов. Поддерживается привязка `value="{{releaseUrl}}"`. В код помещайте только публичный адрес, без данных аккаунта, ключей и идентификатора часов.
- `width` и `height` задайте явно. Без них размер по умолчанию нулевой. Квадратная область и контраст чёрного на белом упрощают считывание. Параметры `color` и `background-color` задают эти два цвета.
- Есть общие атрибуты `id`, `ref`, `class`, `style`. Общая схема SDK содержит `type`, но таблица Lite это поле не описывает. Для переносимости опустите его.
- Поддерживаются `click`, `longpress` и `swipe`. Нет дочерних элементов и обратного вызова о сканировании. Компонент только рисует код. Ссылку открывает телефон.

## Какую ссылку показывать

[Последний обычный релиз](https://github.com/jahglow/AirBallu/releases/latest) подходит для публичных обновлений Android. [Все релизы](https://github.com/jahglow/AirBallu/releases) полезны для выбора версии. Ни один адрес не гарантирует наличия APK с подходящей привязкой к часам. Если опубликована только сборка `phone`, не предлагайте устанавливать её поверх `paired`. При прямом открытии APK системный установщик обходит проверку совместимости, которую выполняет встроенный обновлятор AirBallu. Обновление самого приложения часов имеет отдельный канал.

Проверьте камерой realme декодированный URL со снимка симулятора и отдельно с дисплея GT 6 Pro. Сверьте адрес до перехода, читаемость на разных уровнях яркости и жест возврата. Проверка QR не требует скачивания или установки APK.
