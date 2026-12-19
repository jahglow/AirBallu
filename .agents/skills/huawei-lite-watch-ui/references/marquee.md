# marquee — бегущая строка

Для длинной подписи передайте текст между тегами. Дочерних компонентов нет. Укажите видимую ширину и высоту. Атрибут `scrollamount` задаёт максимальную длину одного шага прокрутки, по умолчанию 6. Из него нельзя вывести точное время прохода строки.

```html
<marquee class="notice" scrollamount="4" on:click="openDetails">{{notice}}</marquee>
```

```css
.notice { width: 292px; height: 48px; font-size: 28px; color: #ffffff; }
```

## Взаимодействие и ограничения

Доступны `id`, `class`, `style`, `ref` и события `click`, `longpress`, `swipe`. Для шрифта используйте штатную гарнитуру. Проверьте читаемость полного сообщения и касание во время прокрутки на устройстве.

В списке комнат предпочтительна неподвижная подпись [text](text.md) с многоточием. Оставьте прокрутку для открытой строки с подробностями. Важное состояние или ошибку показывайте сразу в видимой области.

## Источники

[Huawei Lite — marquee](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-lite-components-basic-marquee/) · [OpenHarmony Lite — marquee](https://github.com/openharmony/docs/blob/master/en/application-dev/reference/apis-arkui/arkui-js-lite/js-lite-components-basic-marquee.md)

Локальная сверка для JS FA и Lite Wearable в DevEco Studio 6.1.1 — `sdk/default/openharmony/js/build-tools/ace-loader/lib/templater/lite_component_map.js`.
