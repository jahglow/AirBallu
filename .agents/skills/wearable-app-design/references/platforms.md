# Как выбрать системное поведение

Начни с документации целевого семейства и версии, затем проверь декларации SDK, минимальную сборку и поведение в официальной среде. На устройстве подтверди системные жесты, коронку, читаемость и быстродействие. Снимок штатного приложения показывает внешний результат. По нему нельзя установить язык, приватные API или конкретный класс компонента.

Для каждого спорного решения запиши в проекте **задачу, доступный компонент, подтверждённое ограничение, выбранную замену, результат измерения**. Указывай единицы и профиль. Не переносим числа между px, vp, dp и pt без проверки. Обновляй ссылки и выводы при смене SDK.

## Huawei

- [Huawei Layout Basics](https://developer.huawei.com/consumer/en/doc/doccenter-ux-design/design-layout-basics-0000001795579413/) и [Wearable UX Standards](https://developer.huawei.com/consumer/en/doc/design-guides/ux-guidelines-wearable-0000002503475023/) дают отправную точку для разных полей, выравнивания, списков и пагинации круга и скруглённого прямоугольника. Сопоставь рекомендации с реальным окном и профилем.
- Для GT и FIT сначала проверь [Lite Wearables Applications](https://developer.huawei.com/consumer/en/doc/lite-wearable-guides/lite-wearable-bpta-guide/). Уточни тип приложения, поддержку JS, HML и CSS, геометрию, фильтры поставки и жизненный цикл. В Lite начни со штатных list, swiper, progress, chart, qrcode и доступных контролов ввода. Проверяй свойства отдельно от тега. Передавай фокус коронки активному элементу и освобождай при уходе.
- Проверь системный возврат по [описанию навигации Huawei V1](https://developer.huawei.com/consumer/en/doc/design-guides-V1/system-architecture-0000001053819732-V1/) и на целевой версии. В полном профиле ArkUI отдельно выясни доступность дугового списка или ArcSwiper. Меню с номером API и исходники другой версии движка не доказывают поддержку компонента в Lite.

## Wear OS

- [Адаптация Material](https://developer.android.com/design/ui/wear/guides/foundations/adaptive-design) предлагает масштабировать наружные поля относительно экрана и учитывать ограничения по высоте. Для длинного контента сравни [системные прокручиваемые макеты](https://developer.android.com/design/ui/wear/guides/foundations/common-layouts/apps-scrolling) и TransformingLazyColumn в соответствующей версии Compose Material 3.
- [Пагинация](https://developer.android.com/training/wearables/compose/pagination) помогает распределить оси между страницами, списком и вращением. По [критериям качества Wear OS](https://developer.android.com/develop/adaptive-apps/quality-guidelines/wear-app-quality) проверь системный возврат, область касания 48 × 48 dp и малый и большой круг. Эти размеры относятся к Wear OS.

## watchOS

- [Designing for watchOS](https://developer.apple.com/design/human-interface-guidelines/designing-for-watchos) и [Layout](https://developer.apple.com/design/human-interface-guidelines/layout) помогают выбрать короткий сценарий, крупное действие, безопасные границы и объём текста для скруглённого прямоугольника.
- В [Digital Crown](https://developer.apple.com/design/human-interface-guidelines/digital-crown) Apple рекомендует вертикальную навигацию и сенсорный эквивалент вращения. Учитывай [движение](https://developer.apple.com/design/human-interface-guidelines/motion) и [Reduce Motion](https://developer.apple.com/help/app-store-connect/manage-app-accessibility/reduced-motion-evaluation-criteria). Отдельно проверяй [разницу между симулятором и устройством](https://developer.apple.com/documentation/xcode/running-your-app-on-simulated-or-physical-devices).
