---
name: huawei-lite-watch-ui
description: Выбор и проверка компонентов, жестов, экранов и QR-кодов AirBallu для HUAWEI WATCH GT и Fit с Lite Wearable JS, HML и CSS в DevEco. Применяй при изменении интерфейса часов или генератора GT. Для Android и полноразмерного ArkTS профиль другой.
---

# Интерфейс AirBallu на Huawei Lite

1. Сначала сверь задачу с [официальным руководством Huawei по Lite Wearable](https://developer.huawei.com/consumer/en/doc/lite-wearable-guides/lite-wearable-bpta-guide) и [памяткой AirBallu](references/lite-wearables-guide.md). Найди задачу в [реестре компонентов](references/registry.md). Открой карточку тега и проверь доступность свойств именно для Lite. Для действующих экранов сопоставь решение с [разбором AirBallu](references/airballu.md).
2. Сверь профиль SDK. От корня DevEco Studio на Mac используй `Contents/sdk/default/openharmony/js/`. За теги отвечает `build-tools/ace-loader/lib/templater/lite_component_map.js`, за атрибуты и события — `api/config/hml/`, за стили — `build-tools/ace-loader/lib/styler/lib/validator.js`. Учитывай фильтры syscap конкретного свойства. Наличие тега в компиляторе не доказывает его работоспособность на часах.
3. Начни с компонента Lite. Для составного элемента укажи, какой возможности не хватает, и проверь нагрузку. Системное приложение Huawei может иметь закрытые возможности. Снимок приложения задаёт визуальную цель.
4. В корне репозитория запусти `node tools/watch-i18n.cjs --gt --demo`, `node tests/watch-gt.cjs`, `node tests/watch-gt-demo.cjs`, `node tests/watch-gt-fit.cjs` и `node tests/watch-i18n.cjs`. При изменениях общих жестов запусти `node tests/watch.cjs`. Для проверки обычного варианта отдельно сгенерируй `node tools/watch-i18n.cjs --gt`.
5. Собери проект Lite в DevEco. Проверь кадры и жесты в официальном Lite Simulator с `-url /`, `-hs 131072` и целевым разрешением. Для проверки холодного запуска готового HAP есть `node tests/watch-gt-simulator.mjs ПУТЬ_К_HAP 131072`. Автоматические тесты логики дополняй просмотром кадров. Для QR сравни адрес, считанный декодером с кадра, с ожидаемым URL. Отдельно укажи, что проверено только на симуляторе.
