# Безопасность Aura Launcher Landing

Дата аудита: 21.12.2026.

## 1. Что представляет собой проект

`site/` — **полностью статический сайт**: `index.html`, `styles.css`, `site.js`, `js-flag.js` и изображения в `assets/`.
В проекте **нет**:

- backend-кода, сервера, API, маршрутов и middleware;
- базы данных, Supabase, SQL, таблиц `profiles` / `friends` / `lobbies` / `settings` / `purchases` / `devices` / `logs`;
- регистрации, авторизации, сессий, cookies, OAuth, токенов;
- форм и отправки пользовательских данных;
- `localStorage` / `sessionStorage` / `document.cookie`;
- `npm`-зависимостей, сборщика, сторонних JS-библиотек.

Поэтому классы уязвимостей «SQL Injection, CSRF, SSRF, IDOR, Broken Access Control, небезопасные сессии/пароли,
rate limiting на сервере, RLS Supabase, утечка service_role» **в текущем коде неприменимы** — атаковать попросту нечего,
кроме статических файлов. Ниже — то, что реально проверено и сделано, и что нужно настроить на стороне хостинга.

## 2. Результаты проверки

| Область | Результат |
|---|---|
| Секреты в коде (ключи, токены, пароли, `service_role`, `.env`) | Не найдены. Проверены все текстовые файлы и бинарные ассеты на plaintext-строки. |
| Внешние скрипты и библиотеки | Только Google Fonts CSS (подключённые JS-библиотеки отсутствуют). |
| Внешние ссылки | Нет. Ссылки на GitHub, репозиторий и скачивание удалены ранее; `target="_blank"` отсутствует. |
| `eval`, `new Function`, `document.write`, inline-обработчики `on*` | Не используются. |
| Вставка HTML (`innerHTML`) | Была одна — генерация карточек косметики из статического массива. Переписана на DOM API + `textContent`. |
| Inline-скрипты и inline-стили | Были (`document.documentElement.classList.add('js')`, атрибуты `style="--d:..."`, `style="--i:..."`). Вынесены в `js-flag.js` и CSS-классы — чтобы работала строгая CSP без `'unsafe-inline'`. |
| Security-заголовки | Отсутствовали. Добавлены CSP (meta + `_headers`), HSTS, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy, COOP, CORP и др. |
| Скрытые данные на скриншоте | Оригинал скриншота заменён необратимо размытым `assets/launcher-blur.jpg`, оригинал в папке сайта не хранится. |
| Зависимости | Отсутствуют (нет `package.json`, `node_modules`). Уязвимых пакетов нет. |
| Метаданные изображений | Перекодированный скриншот метаданных не содержит; в ассетах не найдено служебных строк (пути, имена пользователей, ключи). |

## 3. Что внедрено

- **CSP** (`<meta http-equiv="Content-Security-Policy">` в `index.html` и заголовок в `_headers`):
  `default-src 'self'`, `script-src 'self'`, `style-src 'self' https://fonts.googleapis.com`,
  `font-src 'self' https://fonts.gstatic.com`, `img-src 'self' data:`, `connect-src 'none'`,
  `object-src 'none'`, `frame-src 'none'`, `base-uri 'self'`, `form-action 'none'`, `worker-src 'none'`.
  В HTTP-заголовке дополнительно: `frame-ancestors 'none'` и `require-trusted-types-for 'script'; trusted-types 'none'`.
- **Trusted Types**: `innerHTML` и подобные sink-API блокируются браузером (проверено: попытка `innerHTML` выбрасывает `TypeError`).
- **`_headers`** — готовый файл для Netlify и Cloudflare Pages: CSP, HSTS, `nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (камера, микрофон, геолокация, USB и т. д. запрещены),
  `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`,
  `X-Permitted-Cross-Domain-Policies: none`, `X-DNS-Prefetch-Control: off`.
- **`<meta name="referrer" content="strict-origin-when-cross-origin">`** — как запасной вариант для хостингов без своих заголовков.
- **`.gitignore`** — чтобы `.env`, ключи и сертификаты не попали в репозиторий, если он появится.
- Код косметики (`site.js`) строит карточки только через `document.createElement` / `textContent`; данные берутся из
  захардкоженного списка, пользовательский ввод на страницу не попадает.
- Google Fonts ограничен в CSP двумя доменами (`fonts.googleapis.com`, `fonts.gstatic.com`); подключить другой сторонний скрипт
  без правки CSP невозможно.

## 4. Что нужно сделать на стороне хостинга (внешние настройки)

Файл `_headers` автоматически применяется на **Cloudflare Pages** и **Netlify**. На других хостингах заголовки из него
нужно добавить в конфиг сервера/панели управления (или проксировать сайт через Cloudflare).

### Nginx

```nginx
add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'none'; object-src 'none'; frame-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'none'; media-src 'self'; manifest-src 'self'; worker-src 'none'; upgrade-insecure-requests; require-trusted-types-for 'script'; trusted-types 'none'" always;
add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
add_header X-Content-Type-Options "nosniff" always;
add_header X-Frame-Options "DENY" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
add_header Permissions-Policy "accelerometer=(), autoplay=(), camera=(), display-capture=(), encrypted-media=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), midi=(), payment=(), picture-in-picture=(), publickey-credentials-get=(), screen-wake-lock=(), usb=(), xr-spatial-tracking=()" always;
add_header Cross-Origin-Opener-Policy "same-origin" always;
add_header Cross-Origin-Resource-Policy "same-origin" always;
add_header X-Permitted-Cross-Domain-Policies "none" always;
```

Важно: `add_header` в Nginx не наследуется во вложенные `location`, если в них есть свои `add_header` — при необходимости продублируйте или используйте `include`.

### Apache

```apache
<IfModule mod_headers.c>
  Header always set Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'none'; object-src 'none'; frame-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'none'; media-src 'self'; manifest-src 'self'; worker-src 'none'; upgrade-insecure-requests; require-trusted-types-for 'script'; trusted-types 'none'"
  Header always set Strict-Transport-Security "max-age=31536000; includeSubDomains"
  Header always set X-Content-Type-Options "nosniff"
  Header always set X-Frame-Options "DENY"
  Header always set Referrer-Policy "strict-origin-when-cross-origin"
  Header always set Permissions-Policy "accelerometer=(), autoplay=(), camera=(), display-capture=(), encrypted-media=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), midi=(), payment=(), picture-in-picture=(), publickey-credentials-get=(), screen-wake-lock=(), usb=(), xr-spatial-tracking=()"
  Header always set Cross-Origin-Opener-Policy "same-origin"
  Header always set Cross-Origin-Resource-Policy "same-origin"
</IfModule>
```

### Хостинги, где нельзя менять HTTP-заголовки

Например, GitHub Pages или простая папка на виртуальном хостинге без доступа к конфигу. В этом случае:

1. Перенесите сайт на Cloudflare Pages / Netlify или поставьте перед ним Cloudflare (бесплатный тариф) — заголовки из `_headers` / правил Cloudflare начнут работать.
2. CSP из `<meta>` и `Referrer-Policy` продолжат работать и без заголовков. `frame-ancestors` и `X-Frame-Options`
   через `<meta>` не задаются — защита от кликфджека появляется только с HTTP-заголовком.

### HTTPS, DNS, домен (вручную, у регистратора/хостинга)

- Включите HTTPS с валидным сертификатом (Let's Encrypt / автоматический сертификат хостинга) и редирект `http → https`.
- HSTS из `_headers` работает только по HTTPS и только на реальном домене. `includeSubDomains` используйте, только если **все**
  поддомены доступны по HTTPS; иначе уберите этот параметр. В `preload` добавляйте осознанно — откат занимает месяцы.
- У регистратора: включите 2FA, защиту от передачи домена (Registrar Lock), DNSSEC (если поддерживается), CAA-запись
  (например, `0 issue "letsencrypt.org"`), если DNS у вас.
- На хостинге/в панели: 2FA, отдельный аккаунт с минимальными правами, запрет листинга директорий, отключение показа
  версии сервера в заголовках (`server_tokens off` в Nginx).
- Если сайт будет в git-репозитории — не коммитьте `.env`, ключи и сертификаты (см. `.gitignore`), включите secret scanning
  и 2FA в GitHub/GitLab.

### Проверка после деплоя (внешние сервисы)

- `https://securityheaders.com/?q=ВАШ_ДОМЕН` — ожидаются A/A+.
- `https://developer.mozilla.org/ru/observatory?host=ВАШ_ДОМЕН` (Mozilla Observatory) — CSP, HSTS, Referrer-Policy и т. д.
- `curl -I https://ВАШ_ДОМЕН` — убедитесь, что отдаются `content-security-policy`, `strict-transport-security`,
  `x-content-type-options`, `x-frame-options`, `referrer-policy`, `permissions-policy`.
- В DevTools → Console после загрузки страницы не должно быть ошибок CSP. Контрольная проверка в консоли:
  `document.createElement('div').innerHTML = '<b>x</b>'` должен выбрасывать `TypeError` (Trusted Types).

## 5. Если в проекте появятся backend, аккаунты или Supabase

Сейчас этого нет, поэтому проверять и чинить нечего. Когда появится (сайт с регистрацией, магазином, друзьями),
минимальный чек-лист:

- **Supabase**: включить RLS на **всех** таблицах; политики `select/insert/update/delete` с проверкой `auth.uid()`;
  запретить клиенту менять `role`, `is_admin`, баланс и покупки — только через `security definer` RPC с проверками
  на сервере; `service_role` key — только в серверных env-переменных, никогда во frontend; Storage — приватные бакеты
  и политики по папке `user_id`; Auth → Redirect URLs — только свои домены, без wildcard; включить подтверждение e-mail,
  лимиты и captcha на регистрацию/вход.
- **API**: авторизация и проверка прав на каждый запрос (не на клиенте); валидация схем (Zod/Joi/Pydantic) до обработки;
  параметризованные запросы; ограничение выборок; единый формат ошибок без stack trace и SQL; rate limiting по IP и
  пользователю (например, 5–10 попыток входа в минуту, экспоненциальная задержка, блокировка после серии неудач);
  идемпотентность и защита от повторов для платежей/наград.
- **Сессии**: `HttpOnly`, `Secure`, `SameSite=Lax/Strict` cookies; ротация токенов после входа/смены пароля; отзыв при выходе;
  короткий срок жизни access-токена; CSRF-токен для cookie-аутентификации.
- **Секреты**: только в переменных окружения хостинга; при утечке — немедленная ротация ключа (Supabase JWT secret,
  `service_role`, OAuth client secret, пароли БД).

## 6. Резервная копия

Перед изменениями исходные файлы сохранены вне сайта:
`C:\Users\Владислав\AppData\Local\Temp\opencode\site-backup-before-security\`.
