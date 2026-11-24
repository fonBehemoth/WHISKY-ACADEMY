# OM Whisky Academy — перенос на Cloudflare

Публичный сайт и панель `/admin/` находятся в одном Worker. Вход и административные API защищены Cloudflare Access и проверкой подписанного JWT в Worker. Черновики, опубликованные данные, история и заявки хранятся в D1, загруженные файлы — в R2. Публичные файлы сайта берутся из `../github-pages/`.

## Реализовано

- Редакторы текстов и подписей на EN/DE/UK/FR/IT; поиск, отметки проверки переводов.
- Программы дегустаций: добавление скрытой программы, названия, подзаголовки, абзацы, условия, группы, порядок и видимость.
- Коллекция и галереи: загрузки, подписи, категории, фильтр, порядок и снятие карточки с сайта.
- Замена фотографий и локальных MP4, порядок и скрытие блоков, адреса кнопок и ссылок.
- Контакты, заголовки и описания страниц, изображение превью ссылки.
- Черновик, отдельная публикация, предпросмотр сохранённого черновика, история и восстановление, включая исходную версию.
- Заявки: имя, почта, язык, направление, сообщение, статусы, внутренние заметки, постраничная загрузка. Отправка включается только после подключения D1 и Turnstile. Уведомления по почте не реализованы; заявки читаются в панели.

Это редактор существующих страниц и новых программ. Для нового типа страницы требуется шаблон в реализации. Максимум 100 программ, 200 карточек галерей; загрузки JPEG/PNG/WebP/MP4 до 16 МБ. Удаление карточки не удаляет файл из R2. На главной можно заменять фотографии существующих четырёх слайдов; добавление слайдов в эту карусель требует отдельного изменения шаблона.

## Проверки и локальный просмотр

Требуется Node.js 24+.

```text
npm ci
npm run build
npm test
npx wrangler deploy --dry-run --config wrangler.example.jsonc --outdir .wrangler/check
node review-server.mjs
```

`http://127.0.0.1:4180/admin/` — только локальный просмотр: временная база в памяти и локальная тестовая сессия. Изменения не публикуются в Cloudflare и исчезают после остановки сервера. Сервер не входит в Worker и не должен запускаться на публичном интерфейсе.

## Подключение аккаунта

Ресурсы создаются в аккаунте Cloudflare, где находится зона `omwhiskyacademy.com`. Наличие кнопки Create application в личном аккаунте не подтверждает доступ к аккаунту владельца домена.

Владельцу нужно проверить членство оператора в Manage account → Members. Для платформы предусмотрена роль Workers Platform Admin; роль Domain Administrator оставляет Workers в режиме чтения. Для защищённого входа нужны также права Access. Адреса разрешённых администраторов берутся из согласования с пользователем, в публичные файлы не записываются. [Роли](https://developers.cloudflare.com/fundamentals/manage-members/roles/), [Workers permissions](https://developers.cloudflare.com/workers/authorization/workers/).

## Порядок развёртывания

1. Войти в правильный аккаунт через `npx wrangler login` и проверить `npx wrangler whoami`. Подтверждение входа и выдачу разрешений выполняет пользователь. Токены не помещать в сообщения, исходники или Git.
2. Скопировать `wrangler.example.jsonc` в локальный, игнорируемый Git файл `wrangler.jsonc`; указать `account_id` нужного аккаунта. До подключения домена оставить `workers_dev:false`, `preview_urls:false`.
3. Создать D1: `npx wrangler d1 create om-whisky-cms`. Указать возвращённый `database_id` в конфигурации. Выполнить `npx wrangler d1 migrations apply om-whisky-cms --remote`.
4. Создать R2: `npx wrangler r2 bucket create om-whisky-media`. Если Cloudflare потребует подключения платёжного профиля, это действие выполняет пользователь; без него не считать загрузку фото готовой.
5. В Cloudflare Access создать self-hosted application с путями `omwhiskyacademy.com/admin*` и `omwhiskyacademy.com/api/admin/*`. Allow policy — только согласованные почты; без Bypass/Everyone. Указать team domain без `https://` и application AUD в vars. Worker независимо проверяет подпись RS256, issuer, audience, срок и email. Настроить One-time PIN или согласованный провайдер входа. Финальное предоставление прав требует подтверждения пользователя.
6. Создать Turnstile widget для домена и при необходимости `www`. Site key записать в vars. Секрет добавить через `npx wrangler secret put TURNSTILE_SECRET`; не записывать в файл. До настройки отправка заявок не включается.
7. Выполнить сборку, тесты, `npx wrangler deploy --dry-run`; затем `npx wrangler deploy` в подтверждённый аккаунт.
8. Добавить Custom Domain в Worker для `omwhiskyacademy.com` и отдельно для `www`, если он нужен. Проверить существующие DNS записи: не удалять вслепую; сохранить прежний маршрут для отката. [Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/).
9. Проверить страницы и медиа на всех языках, мобильную версию, закрытость `/admin/`, `/api/admin/content`, `/api/admin/enquiries` без входа; оба согласованных входа; черновик → предпросмотр → публикация → откат. Отправить явно тестовую заявку с согласия пользователя и проверить её в панели.

Привязки ресурсов: `DB`, `MEDIA`, `ASSETS`. [Static assets](https://developers.cloudflare.com/workers/static-assets/binding/), [D1](https://developers.cloudflare.com/d1/get-started/), [R2](https://developers.cloudflare.com/r2/api/workers/workers-api-usage/), [Access JWT](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/), [Turnstile server validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/).

`public/` и `seed.mjs` генерируются сборкой. Не заменять существующую базу D1 при последующих публикациях исходников. Перед изменением схемы делать резервную копию. Заявки и внутренние заметки не попадают в публичный `/api/content`.
