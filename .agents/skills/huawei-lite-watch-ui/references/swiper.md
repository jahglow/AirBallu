# swiper — перелистывание внутри страницы

Для JS FA на HUAWEI WATCH GT 6 Pro. [Справочник Huawei Lite](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-lite-components-container-swiper/) описывает компонент с API 4. Один дочерний компонент соответствует одному слайду. Задайте размеры контейнера и каждой панели явно. Прямой дочерний [list](list.md) запрещён. Для длинного меню используйте отдельную страницу.

## Свойства и события

| Имя | Действие |
| --- | --- |
| `index` | Номер текущего слайда с нуля. По умолчанию 0. Привяжите к числу в `data`. |
| `loop` | Зацикливание, по умолчанию `true`. Для линейного сценария задайте `false`. |
| `vertical` | По умолчанию `false`, свайп горизонтальный. Ориентация задаётся только при создании. |
| `duration` | Числовая длительность анимации перелистывания. Справочник Lite не задаёт единицу и значение по умолчанию. Начните со штатной скорости. |
| `id`, `class`, `style`, `ref` | Общие атрибуты. Через `ref` компонент доступен в `this.$refs`. |
| `change` | При смене слайда берите абсолютный индекс из `e.index`. Не прибавляйте единицу вручную. |
| `click`, `longpress`, `swipe` | Касание, удержание, быстрый жест с API 5. Повторный переход из `swipe` может пропустить слайд. |

## Индикатор для круглого экрана

Для внешнего вида штатной «Активности» используйте [измеренные углы, размеры и разбор движка](stock-motion.md). Пример ниже упрощён до прямого ряда.

В SDK DevEco Studio 6.1.1 файл `sdk/default/openharmony/js/api/config/hml/container/swiper.json` относит `indicator`, `indicatormask`, `digital`, `indicatordisabled`, `autoplay`, `interval` и событие `animationfinish` к профилю Full. В `build-tools/ace-loader/lib/styler/lib/validator.js` параметры `indicator-size`, `indicator-color`, `indicator-selected-color` и смещения `indicator-top/right/bottom/left` есть в группе Rich. Справочник Lite упоминает вертикальный индикатор при `vertical`, но не обещает способа включить, скрыть, переместить или изменить форму штатных точек.

Для предсказуемого вида расположите отдельный [div](https://developer.huawei.com/consumer/en/doc/harmonyos-references/js-lite-components-container-div/) перед или после `swiper` в колонке. Внутри `swiper` он станет лишним слайдом. Для боковой полосы разверните внешнюю группу в строку, а точки в колонку. Круг получается при равных сторонах и радиусе в половину высоты. Для активной капсулы увеличьте ширину. На круглом экране держите полосу в центре хорды и оставьте отступ от края. Проверьте, что на устройстве нет второй полосы.

Фрагмент для двух слайдов на 466 × 466. В `data` задайте `page: 0`. Размеры приведены для примера и требуют проверки на устройстве.

```html
<div class="screen">
  <swiper class="deck" ref="deck" index="{{page}}" loop="false" on:change="changed">
    <div class="deck"><text class="name">Кабинет</text></div>
    <div class="deck"><text class="name">Спальня</text></div>
  </swiper>
  <div class="dots">
    <div class="{{page === 0 ? 'active' : 'dot'}}"></div>
    <div class="{{page === 1 ? 'active' : 'dot'}}"></div>
  </div>
</div>
```

```css
.screen { width: 466px; height: 466px; flex-direction: column; align-items: center; }
.deck { width: 466px; height: 412px; justify-content: center; align-items: center; }
.name { width: 320px; height: 60px; color: #ffffff; font-size: 32px; text-align: center; }
.dots { width: 80px; height: 24px; justify-content: center; align-items: center; }
.dot { width: 8px; height: 8px; border-radius: 4px; background-color: #687478; margin: 4px; }
.active { width: 20px; height: 8px; border-radius: 4px; background-color: #58edd1; margin: 4px; }
```

```js
export default {
  data: { page: 0 },
  changed: function (e) {
    if ((e.index === 0 || e.index === 1) && this.page !== e.index) this.page = e.index
  },
  onShow: function () {
    this.$refs.deck.rotation({ focus: true })
  },
  onHide: function () {
    this.$refs.deck.rotation({ focus: false })
  }
}
```

## Индекс и анимация

Для программного перехода присвойте `this.page` допустимый индекс. Индикатор обновляется от того же поля. Не ждите второй доставки `change`. Контроллеры ArkTS, `swiperTo`, `showNext` и непрерывный прогресс свайпа в этом API Lite не описаны.

В открытом [SwiperComponent](https://github.com/openharmony/arkui_ace_engine_lite/blob/36d348404f8a331d05043e8fc2b27e5758e7c74c/frameworks/src/core/components/swiper_component.cpp#L55-L169) обновление атрибута повторно применяет индекс. Недопустимый индекс приводит к 0. У единственного слайда отключается цикл. Вызов [SetCurrentPage](https://github.com/openharmony/graphic_ui/blob/master/interfaces/kits/components/ui_swipe_view.h#L154-L163) по умолчанию пропускает анимацию. [UISwipeView](https://github.com/openharmony/graphic_ui/blob/master/frameworks/components/ui_swipe_view.cpp#L249-L310) различает немедленный сдвиг и запуск анимации, а обработчик вызывает при её остановке. На прошивке GT 6 Pro сравните свайп, коронку и присвоение индекса отдельно. Переход на другую страницу через [router](router.md) имеет собственный жизненный цикл.
