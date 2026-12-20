---
name: huawei-lite-watch-ui
description: Выбор и проверка компонентов, жестов, экранов и QR-кодов AirBallu для HUAWEI WATCH GT и Fit с Lite Wearable JS, HML и CSS в DevEco. Применяй при изменении интерфейса часов или генератора GT. Для Android и полноразмерного ArkTS профиль другой.
---

# Интерфейс AirBallu на Huawei Lite

Прочитай [общую методологию](../wearable-app-design/SKILL.md) и [действующие решения](references/decisions.md). Обновляй их по обратной связи в пределах соответствующей области.

1. Сначала сверь задачу с [официальным руководством Huawei по Lite Wearable](https://developer.huawei.com/consumer/en/doc/lite-wearable-guides/lite-wearable-bpta-guide) и [памяткой AirBallu](references/lite-wearables-guide.md). Найди задачу в [реестре компонентов](references/registry.md). Открой карточку тега и проверь доступность свойств именно для Lite. Для действующих экранов сопоставь решение с [разбором AirBallu](references/airballu.md).
2. Сверь профиль SDK. От корня DevEco Studio на Mac используй `Contents/sdk/default/openharmony/js/`. За теги отвечает `build-tools/ace-loader/lib/templater/lite_component_map.js`, за атрибуты и события — `api/config/hml/`, за стили — `build-tools/ace-loader/lib/styler/lib/validator.js`. Учитывай фильтры syscap конкретного свойства. Наличие тега в компиляторе не доказывает его работоспособность на часах.
3. Начни с компонента Lite. Для составного элемента укажи, какой возможности не хватает, и проверь нагрузку. Системное приложение Huawei может иметь закрытые возможности. Снимок приложения задаёт визуальную цель. Во [всех списках](references/list.md#дуга-и-стоимость-прокрутки) оставь штатную прокрутку. Дополнительная полоса разрешена только в [эксперименте с настройками](references/airballu.md#сравнение-полосы-в-настройках). Отдельно проверь восстановление позиции в каждой группе устройств и точки страниц.
4. Для функциональных изменений выполни в корне `(for t in tests/watch*.cjs; do node "$t" || exit 1; done)` и проверь, что прошли все наборы. Для текущей версии генерируй единое приложение `--gt --paired` по [инструкции](references/airballu.md#воспроизведение). Собери GT и FIT последовательно, сохраняя каждый результат до переключения формы.
5. Проверь холодный старт GT с помощью `node tests/watch-gt-simulator.mjs ПУТЬ_К_HAP 131072`. Запусти [сценарии и запись](references/airballu.md#запись-переходов) для обеих форм в официальном DevEco Lite Simulator с корневым URL и лимитом кучи 131072 байта. Сам просмотри записи по [протоколу](../wearable-app-design/references/acceptance.md). Для QR сверь декодированный адрес с ожидаемым на обеих формах. Отдельно укажи результаты симулятора, имитации телефона и испытаний на устройстве.
