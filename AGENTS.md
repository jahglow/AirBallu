# AirBallu

Перед изменениями интерфейса часов Huawei Lite, генератора GT или жестов открой проектный навык [huawei-lite-watch-ui](.agents/skills/huawei-lite-watch-ui/SKILL.md). По его [реестру](.agents/skills/huawei-lite-watch-ui/references/registry.md) сверь нужные компоненты и события с профилем Lite. Для каждого изменённого экрана проверь отрисовку и взаимодействие в DevEco Lite Simulator с лимитом кучи 131072 байта. Сверь отличия от [разбора интерфейса](.agents/skills/huawei-lite-watch-ui/references/airballu.md) и обнови его при изменении решения.

Правь исходники в `watch/` и `tools/`. Каталоги `watch-gt`, `watch-gt-demo` и `watch-auto` генерируются заново. Демо использует только локальные данные. Ключи, профили с идентификаторами устройств, конфигурации владельца и приватные сборки держи за пределами Git.
