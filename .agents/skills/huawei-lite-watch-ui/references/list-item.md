# list-item — строка меню или карточка

Для JS FA на HUAWEI WATCH GT 6 Pro. [Справочник Huawei Lite](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-lite-components-container-list-item/) описывает компонент с API 4. У строки единственный допустимый родитель [list](list.md). В корне страницы она недопустима. Внутрь можно помещать дочерние элементы, например контейнер с иконкой, названием и текущим состоянием.

## Разметка и стили

```html
<list class="menu">
  <list-item class="row" for="{{rooms}}">
    <div class="tile" grab:click="openRoom($item)">
      <image class="icon" src="{{$item.icon}}"></image>
      <text class="label">{{$item.name}}</text>
    </div>
  </list-item>
</list>
```

```css
.menu { width: 320px; height: 288px; }
.row { width: 320px; height: 72px; padding: 4px; }
.tile { width: 312px; height: 64px; align-items: center; border-radius: 20px; background-color: #22292c; }
.icon { width: 40px; height: 40px; margin-left: 14px; }
.label { width: 236px; height: 48px; margin-left: 10px; font-size: 28px; color: #ffffff; }
```

- Общие атрибуты — `id`, `class`, `style` и `ref`. Для списка данных задавайте `for` на самой строке. В `openRoom` сопоставляйте запись по устойчивому ключу, поскольку индекс меняется при сортировке. Синтаксис приведён в [Huawei HML Lite](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-lite-framework-syntax-hml/).
- Без `width` и `height` справочник указывает нулевые размеры строки. Поддержаны `padding`, рамка, радиус углов, фон, `display`, с API 5 также `opacity` и процентные размеры. Задайте цвет, кегль и размеры непосредственно для `text`. Если видна только иконка, проверьте полученное имя, ширину остатка после иконки и отступов, высоту надписи и кириллицу на устройстве.
- Для действий доступны `click`, `longpress` и с API 5 `swipe`. Используйте одну активную область на действие. Если внутри строки есть кнопка сброса фильтра, изолируйте её через `grab:click` и запросите подтверждение. Прокрутку оставьте родительскому списку. См. [обработку жестов](gestures.md).

В DevEco Studio 6.1.1 проверьте `sdk/default/openharmony/js/api/config/hml/container/list-item.json`. Специальные атрибуты `type`, `primary`, `section`, `sticky`, `stickyradius` и событие `sticky` относятся к Full. Заголовок, который должен оставаться видимым при прокрутке, вынесите за пределы списка. Файл `build-tools/ace-loader/lib/templater/lite_component_map.js` того же JS SDK задаёт ограничение родителя и запрет корневого элемента.
