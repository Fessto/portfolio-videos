# Полезные видео для portfoliorf.ru

Лента отобранных YouTube-каналов для страницы сайта: карточки с превью, при клике
ролик открывается на YouTube в новой вкладке. Сайт ничего не скачивает и не
перезаливает — только превью (`i.ytimg.com`) и ссылки.

Контент **разделён по языкам**: вкладки «Русский» / «English» показывают только
соответствующие ролики. Внутри языка — разделы (Обучение / Технологии /
Документалистика) и категории:

- **Обучение**: Математика, Физика, Химия, Биология и медицина, **Инженерное дело**,
  История, Экономика, Гуманитарные науки, Наука, Курсы и лекции;
- **Технологии**: Программирование, ИИ и данные, **BIM и САПР**, Электроника и железо;
- **Документалистика**: Наука и технологии, История и общество, Природа.

## Что в папке

| Файл | Назначение |
| --- | --- |
| `config/channels.json` | Белый список каналов (handles), язык, раздел, категории, стоп-слова, пороги длительности |
| `generator/build-feed.mjs` | Сборщик лент через YouTube Data API v3 (Node 20+, без зависимостей) |
| `site/prf-videos.js` | Виджет ленты: стили встроены, конфликтов с Divi нет |
| `site/feed.json` | Все ролики (RU + EN) |
| `site/feed.ru.json` | Только русскоязычные ролики |
| `site/feed.en.json` | Только англоязычные ролики |
| `site/demo.html` | Локальный предпросмотр (открой в браузере) |

## Быстрый старт

```powershell
# демо без ключа
node generator/build-feed.mjs --demo

# боевая сборка по API
$env:YOUTUBE_API_KEY="AIza..."
node generator/build-feed.mjs
```

Ключ также можно положить в `config/local.json`: `{ "apiKey": "AIza..." }`
(файл в `.gitignore`). Ключ создаётся в Google Cloud Console:
APIs & Services → Library → **YouTube Data API v3** → Enable → Credentials → Create API key.

Квота: 10 000 юнитов/день. Один канал ≈ 2.3 юнита, т.е. ~50 каналов ≈ 120 юнитов
на сборку — обновлять можно хоть каждый час.

### Важно про сеть

С машины в РФ `youtube.com` напрямую недоступен (проверено: таймаут соединения),
поэтому сборка идёт не через RSS, а через `www.googleapis.com` (доступен) и
`i.ytimg.com` (превью, доступен). Скрипт на этом и построен.

## Сборка без ключа: GitHub Actions (используется сейчас)

Репозиторий: **https://github.com/Fessto/portfolio-videos** (публичный).

- `generator/build-feed-rss.mjs` собирает ленту без API-ключа: RSS каналов
  (`youtube.com/feeds/videos.xml`) + длительность/эфир через внутренний веб-клиент
  YouTube (кэш в `config/video-cache.json`), фильтры и оценка — те же.
- `.github/workflows/feed.yml` запускает сборку **каждый час** и по кнопке
  (Actions → Build video feed → Run workflow), затем коммитит обновлённые
  `site/feed.json`, `site/feed.ru.json`, `site/feed.en.json` и кэши обратно в репозиторий.
- Серверы GitHub находятся вне РФ, поэтому `youtube.com` им доступен без ключа и квот.

Готовые URL для виджета (обновляются автоматически):

```
https://raw.githubusercontent.com/Fessto/portfolio-videos/main/site/feed.json
https://raw.githubusercontent.com/Fessto/portfolio-videos/main/site/feed.ru.json
https://raw.githubusercontent.com/Fessto/portfolio-videos/main/site/feed.en.json
```

Как поменять список каналов: отредактируй `config/channels.json` (локально или прямо
на GitHub) → закоммить/запушь → Actions пересоберут ленту (или нажми Run workflow).
Файлы `feed*.json` можно в любой момент скачать из репозитория и положить в `/video-data/`
на хостинге, если нужна своя копия.

## Личный кабинет: настройки и импорт подписок YouTube

Плагин `wordpress-plugin/prf-videos-account/` (активен на сайте):

- `GET  /wp-json/prf-videos/v1/me` — настройки, кликнутые ролики, список подписок пользователя (cookie + `X-WP-Nonce`).
- `POST /wp-json/prf-videos/v1/settings` — сохранить личные настройки (язык, сортировка, режим кликнутых, скрытые разделы/категории/подкатегории).
- `POST /wp-json/prf-videos/v1/clicked` — `{ "id": "VIDEOID" }` или `{ "clear": true }` — история кликов.
- `POST /wp-json/prf-videos/v1/subscriptions` — импорт подписок: тело `text/csv` = файл `subscriptions.csv`
  из Google Takeout (или любой текст со ссылками/ID каналов `UC…`), либо JSON `{ "clear": true }`.
- `GET  /wp-json/prf-videos/v1/pool` — публичный список channelId из подписок всех пользователей
  (его читает сборщик ленты).

Как импортировать подписки: Google Takeout → «YouTube и YouTube Music» → «подписки» → CSV →
на странице «Полезные видео» под логином нажать **Настройки → Подписки YouTube → выбрать файл →
Загрузить подписки**. Каналы из файла, которых нет в белом списке, сборщик добавляет в ленту
с разделом `topic: "my"` (до 60 каналов за сборку); виджет показывает их **только** этому
пользователю в разделе «Мои подписки» (сверка по `channelId` из `/me`). Каналы из белого
списка, на которые пользователь подписан, тоже попадают в «Мои подписки». Обновление — в течение часа.

Приватность: `feed.json` публичен, поэтому channelId из импортированных подписок попадают в него
(без имён пользователей); на странице чужого пользователя они не отображаются.

## Как устроена фильтрация

1. Только каналы из белого списка (`config/channels.json`) — случайный мусор не попадает.
2. Отсекаются Shorts и короткие ролики (порог по разделу: `edu`/`tech` ≥ 3 мин, `doc` ≥ 9 мин),
   эфиры, премьеры, ролики с малым числом просмотров и стоп-слова в заголовке.
3. Оценка 0–100: свежесть (полураспад 45 дней) + лайки/просмотры + охват (лог просмотров).
4. В виджете: вкладки языка, разделы, категории внутри раздела, поиск
   (по названию, каналу, описанию, категориям), сортировка, «показать ещё».

### Формат канала в `config/channels.json`

```json
{ "name": "3Blue1Brown", "id": "@3blue1brown", "lang": "en", "topic": "edu", "cats": ["math"] }
```

- `lang`: `ru` или `en` — определяет языковую вкладку ролика;
- `topic`: `edu` (Обучение) | `tech` (Технологии) | `doc` (Документалистика);
- `cats`: одна или несколько категорий из списка выше (первая — бейдж на карточке).
  Для «Инженерного дела» — `"engineering"` в разделе `edu`, для «BIM и САПР» — `"bim"` в разделе `tech`.

## Установка на portfoliorf.ru

1. По FTP/SFTP залей папку `video-data` в корень сайта:
   ```
   /video-data/prf-videos.js
   /video-data/feed.json
   /video-data/feed.ru.json
   /video-data/feed.en.json
   ```
2. **Русская страница** (например, `/poleznoe/`): блок **Custom HTML** (или модуль
   **Code** в Divi):
   ```html
   <div class="prf-videos"
        data-feed="https://cdn.jsdelivr.net/gh/Fessto/portfolio-videos@main/site/feed.json, https://raw.githubusercontent.com/Fessto/portfolio-videos/main/site/feed.json"
        data-lang="ru"
        data-limit="12"
        data-metrika="115250704"></div>
   <script src="https://cdn.jsdelivr.net/gh/Fessto/portfolio-videos@main/site/prf-videos.js" defer></script>
   ```
   Два URL в `data-feed` — основной (jsDelivr CDN) и резервный (raw GitHub): виджет
   пробует их по очереди. Workflow после каждой сборки сбрасывает кэш jsDelivr.
   **Важно:** не вставляй `prf-videos.js` инлайном в контент WordPress — фильтры
   `convert_chars`/`wptexturize` превращают `&&` в `&#038;&#038;` и ломают скрипт.
   Поэтому скрипт подключается только внешним `<script src>`.
   С `feed.json` на странице будут обе вкладки («Русский» / «English»), RU открывается
   по умолчанию. Если нужна отдельная русская лента без английской вкладки — укажи
   `data-feed="https://portfoliorf.ru/video-data/feed.ru.json"`.
3. **Английская страница** (`/en/...`): тот же код с `data-lang="en"` и
   `data-feed="https://portfoliorf.ru/video-data/feed.en.json"` (или общий `feed.json` —
   тогда на вкладке English будет английский интерфейс).
4. Акцентный цвет и максимальная ширина переопределяются на контейнере:
   `style="--prf-accent:#0C71C3;max-width:1080px"`.
5. Клик по карточке отправляет цель Яндекса-Метрики `video_out`.
6. Обновление: запускай `node generator/build-feed.mjs` по расписанию (Планировщик
   Windows / cron / GitHub Actions) и заливай файлы на сайт.

## Что проверить при первой боевой сборке

- Handles в `config/channels.json` (часть русских и узких каналов нужно подтвердить):
  скрипт выведет предупреждения по ненайденным и продолжит с остальными.
- После первого запуска появится `config/channel-cache.json` — кэш ID каналов.
- Наполнение категорий: «Экономика», «Химия», «Биология и медицина» пока по 1–2 канала —
  легко расширить, добавив строки в конфиг.

## Дальше можно добавить

- AI-оценку «полезности» по транскрипту (отсев воды, рекламы, пересказов).
- Кнопки 👍/👎 и персональное ранжирование.
- Отдельные BIM/Revit-каналы в «Инженерию и BIM».
