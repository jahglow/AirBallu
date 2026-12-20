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
  background-color: #000000;
  justify-content: center;
  align-items: center;
}
.releaseCode {
  width: 224px;
  height: 224px;
  color: #58edd1;
  background-color: #000000;
}
```

На GT 466 × 466 и FIT 408 × 480 код 224 × 224 расположен в чёрном поле 264 × 264. Сохраняйте свободную зону. При размере 198 × 198 DevEco Lite Simulator рисовал косые полосы. После изменения размера и адреса проверьте ссылку с реального кадра.

В шаблоне AirBallu используйте `var(--accent)` из [палитры](../../../../tools/gt/colors.json). В примере показан результат подстановки. Бирюзовый QR на чёрном фоне прочитал Apple Vision. Старый детектор Core Image проверяли на белом варианте с инверсией. Проверяйте и камеры целевых телефонов. В [экране запуска](../../../../tools/gt/welcome.hml) под кодом расположены статус и две отдельные цели нажатия. Не привязывайте повтор к тексту статуса.

## Свойства и события

- `value` — обязательная строка длиной до 256 символов. Поддерживается привязка `value="{{releaseUrl}}"`. В код помещайте только публичный адрес, без данных аккаунта, ключей и идентификатора часов.
- `width` и `height` задайте явно. Без них размер по умолчанию нулевой. Квадратная область и контраст чёрного на белом упрощают считывание. Параметры `color` и `background-color` задают эти два цвета.
- Есть общие атрибуты `id`, `ref`, `class`, `style`. Общая схема SDK содержит `type`, но таблица Lite это поле не описывает. Для переносимости опустите его.
- Поддерживаются `click`, `longpress` и `swipe`. Нет дочерних элементов и обратного вызова о сканировании. Компонент только рисует код. Ссылку открывает телефон.

## Какую ссылку показывать

[Последний обычный релиз](https://github.com/jahglow/AirBallu/releases/latest) подходит для публичных обновлений Android. [Все релизы](https://github.com/jahglow/AirBallu/releases) полезны для выбора версии. Ни один адрес не гарантирует наличия APK с подходящей привязкой к часам. Если опубликована только сборка `phone`, не предлагайте устанавливать её поверх `paired`. При прямом открытии APK системный установщик обходит проверку совместимости, которую выполняет встроенный обновлятор AirBallu. Обновление самого приложения часов имеет отдельный канал.

Проверьте камерой realme декодированный URL со снимка симулятора и отдельно с дисплея GT 6 Pro. Сверьте адрес до перехода, читаемость на разных уровнях яркости и жест возврата. Проверка QR не требует скачивания или установки APK.
