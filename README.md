<p align="center"> 
    <img src="icon.png" alt="Описание" width="256">
</p>

<h1 align="center">McTextEffects</h1>


<p align="center">
  <a href="https://github.com/BeHuk-D/McTextEffects"><img alt="stars" src="https://shieldcn.dev/github/BeHuk-D/McTextEffects/stars.svg?color=00ac18&amp;labelColor=008508&amp;valueColor=ffffff&amp;labelTextColor=ffffff" /></a>
  <a href="https://github.com/BeHuk-D/McTextEffects/commits"><img alt="last commit" src="https://shieldcn.dev/github/BeHuk-D/McTextEffects/last-commit.svg" /></a>
</p>

Редактор эффектов текста для Minecraft. Собирает эффект в браузере и скачивает готовый ресурспак для [Text Effects](https://github.com/TheSalts/Text_Effects).

![Стандартный режим](docs/standard.png)

## Что умеет

- Стандартный режим: девять готовых стилей и ползунки скорости, силы и разброса по буквам.
- Расширенный режим: схема из узлов с подписанными входами и выходами и типами данных: число, вектор, цвет.
- Добавление узлов кнопкой, из пресетов или правой кнопкой мыши по схеме.
- Предпросмотр на WebGL2 в реальном времени, с тенью и паузой.
- Экспорт полного ресурспака: `pack.mcmeta`, все версии Text Effects, `te_custom.glsl` и блок конфига.
- Поддержка оверлеев 1.21.2, 1.21.6, 26.1, 26.2 и 26.3.
- Обучение при первом запуске.
- Проект сохраняется в localStorage.

![Расширенный режим](docs/advanced.png)

## Запуск

```bash
npm install
npm run dev
```

Сборка: `npm run build`. Проверка кода: `npm run lint`.

## Как пользоваться

1. Выбери стиль или собери схему из узлов.
2. Настрой цвет-триггер. Он не должен совпадать с цветами в `_config.glsl`; редактор предупредит о совпадении.
3. Нажми «Скачать ресурспак».
4. Положи zip в `.minecraft/resourcepacks` и включи пак.
5. Проверь эффект командой `/title @a title {"text":"С Новым годом!","color":"#F8F8DC"}`.

Если нужен другой Text Effects, замени встроенный пак своим zip в разделе «Ресурспак». Экспорт соберёт копию этого пака с твоим эффектом.

## Ссылки

- [Демо](https://behuk-d.github.io/McTextEffects/)
- [Репозиторий](https://github.com/BeHuk-D/McTextEffects)

## Лицензия

Код McTextEffects распространяется по MIT. Встроенный ресурспак: Text Effects v1.1.9 by TheSalt_, тоже MIT. Его `LICENSE` и `README.md` лежат внутри архива и сохраняются при экспорте.
