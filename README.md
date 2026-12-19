# QuizMaster

QuizMaster — це вебзастосунок для створення, проходження та редагування вікторин.

## 🎯 Мета проєкту

Користувачі можуть реєструватися, створювати власні тести для дітей і дорослих, проходити вікторини інших користувачів, перевіряти результати, залишати відгуки, оцінювати тести та додавати їх до обраного. Також застосунок передбачає особистий профіль з аватаром, статистику проходжень і пошук тестів за категоріями та рейтингом.

## 🛠 Tech Stack

### Frontend
- React 18 + Vite — швидка збірка та HMR
- Redux Toolkit — керування глобальним станом застосунку
- React Router — клієнтська маршрутизація (SPA)
- CSS — стилі, ізольовані по компонентах; глобальні змінні в `:root` (кольори, шрифти) і `@font-face`; кастомні брейкпоінти: до 375px (fluid), 375px (mobile), 768px (tablet), 1440px (desktop)
- Axios — HTTP-клієнт (окремий інстанс із базовим URL і `withCredentials: true`)
- Swiper — слайдери для `BaseQuizList` (планшет і мобільний) та `Reviews`
- ESLint + Prettier — єдиний стиль коду

### Backend
- Node.js + Express — REST API сервер
- MongoDB (Atlas) + Mongoose — документна база даних та ODM (сутності `User`, `Quiz`, `Question`, `Review`)
- JWT у httpOnly cookie + bcrypt — автентифікація та хешування паролів
- Joi — валідація вхідних даних на сервері
- Swagger UI (`swagger-ui-express`) — інтерактивна документація API за маршрутом `/api-docs`
- Jest + Supertest + `mongodb-memory-server` — тестування (тести піднімають тимчасову MongoDB, окрема база не потрібна)

### Інфраструктура
- MongoDB Atlas — хмарна база даних
- Vercel / Netlify — хостинг frontend
- Render / Railway — хостинг backend
- Cloudinary — хмарне сховище для аватарів користувачів і зображень до питань

> Детальне обґрунтування вибору технологій — у файлі [TECH.md](./TECH.md).

## 📁 Структура проєкту

```
QuizMaster/
├── frontend/          # React + Vite застосунок
├── backend/           # Node.js + Express API
│   ├── src/           # routes, controllers, validators, models, middlewares, helpers, services, config
│   ├── tests/         # Jest + Supertest
│   └── .env.example   # шаблон змінних середовища
├── .gitignore
├── README.md
└── TECH.md
```

## ⚙️ Backend: запуск

**Вимоги:** Node.js ≥ 20 (`engines` у `backend/package.json`) і MongoDB — локальна або Atlas.

```bash
cd backend
npm install
cp .env.example .env     # заповніть значення, див. «Змінні середовища»
npm run dev              # nodemon, автоперезапуск
# або
npm start                # node src/server.js
```

Мінімальний `.env` для локальної розробки:

```env
NODE_ENV=development
PORT=3000
MONGODB_URI=mongodb://127.0.0.1:27017/quizmaster
JWT_SECRET=будь-який-довгий-випадковий-рядок
CLIENT_URL=http://localhost:5173
```

Після старту:

| Що | Адреса |
| :--- | :--- |
| API | `http://localhost:3000/api` |
| Перевірка, що сервіс живий | `GET /api/health` → `{ "status": "ok" }` |
| Swagger UI (інтерактивна документація) | `http://localhost:3000/api-docs` |

> **Запускайте з теки `backend/`.** `.env` читається з поточної директорії, а `swagger.js` шукає коментарі з описом ендпоінтів за шляхом `./src/routes/*.js` відносно неї. З іншої теки `.env` не підхопиться, а `/api-docs` може лишитися без описів ендпоінтів.

**Frontend** звертається до API без префікса `/api` у шляхах, тому в `frontend/.env` вказуйте базу разом із ним: `VITE_API_URL=http://localhost:3000/api`. Адреса dev-сервера Vite за замовчуванням — `http://localhost:5173`, її ж треба вказати в `CLIENT_URL` бекенду.

**Тести:**

```bash
npm test                 # jest --runInBand
npm run test:coverage    # зі звітом про покриття (coverage/)
```

Тести задають `JWT_SECRET`, `CLIENT_URL` і `NODE_ENV` самі, файл `.env` їм не потрібен. Але `mongodb-memory-server` при першому запуску завантажує бінарник `mongod`, тож потрібен доступ до інтернету. Відповіді API перевіряються на відповідність Swagger-схемам для частини ендпоінтів.

## 🔐 Backend: змінні середовища

Шаблон — `backend/.env.example`. Порожнє значення (`VAR=`) вважається незаданим.

| Змінна | Обов'язкова | За замовчуванням | Призначення |
| :--- | :---: | :--- | :--- |
| `MONGODB_URI` | так | — | Рядок підключення до MongoDB. Без неї сервер не стартує. |
| `JWT_SECRET` | так | — | Секрет підпису JWT. Без нього сервер не стартує. |
| `CLIENT_URL` | так | — | Адреса frontend для CORS (`credentials: true`) і основа посилання з листа відновлення паролю. Один origin, **без слеша в кінці** (`https://app.example.com`). Без неї сервер не стартує. |
| `PORT` | ні | `3000` | Порт сервера. |
| `NODE_ENV` | ні | не `production` | `production` вмикає: cookie з `Secure` і `SameSite=None` (потрібен HTTPS), формат логів `combined`, приховування тексту помилок 5xx, обов'язковість `API_BASE_URL` і SMTP. |
| `JWT_EXPIRES_IN` | ні | `7d` | Строк дії токена. Cookie з токеном завжди живе 7 днів: якщо задати менший строк, токен спливе раніше за cookie, і запити почнуть повертати `401`. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | для завантаження зображень | — | Аватари (`POST /api/users/avatar`) і зображення питань. При старті не перевіряються: без них завантаження завершується помилкою 500. |
| `API_BASE_URL` | у production | `/` | Публічна адреса бекенду **без `/api`** (`https://api.example.com`). Використовується як `servers.url` у Swagger і як основа посилання з листа підтвердження зміни email. У production без неї `POST /api/users/email` повертає 500. Локально база береться із запиту. |
| `SMTP_HOST` | у production | — | SMTP-сервер для листів. Якщо не задано, локально лист не надсилається, а виводиться в консоль сервера (там можна взяти посилання підтвердження). У production без нього `POST /api/users/email` повертає 502. |
| `SMTP_PORT` | ні | `587` | Для `465` вмикається TLS. |
| `SMTP_USER`, `SMTP_PASS` | якщо SMTP з автентифікацією | — | Логін і пароль SMTP. |
| `MAIL_FROM` | ні | `SMTP_USER` | Адреса відправника. |

## 📡 Backend: API

Усі маршрути мають префікс `/api`. Повний опис схем запитів і відповідей — у Swagger UI (`/api-docs`); нижче — огляд.

**Автентифікація.** Після `register`/`login` сервер ставить httpOnly cookie `token` (JWT, 7 днів). Frontend має слати запити з `withCredentials: true`. Заголовок `Authorization` не використовується. Позначки в таблицях: 🔓 — без авторизації, 🍪 — cookie необов'язкова (для авторизованого додається `isFavorite` / зберігається результат), 🔒 — потрібна cookie, 👑 — потрібна cookie й тест (або питання) має належати користувачу.

**Формат помилок.** Завжди `{ "message": "..." }`. Коди: `400` — невалідні дані або id, `401` — немає/недійсна cookie, невірний логін чи пароль, `403` — чужий тест, `404` — не знайдено, `409` — email уже зайнятий, `502` — не вдалося надіслати лист або видалити файл у Cloudinary, `500` — внутрішня помилка (у production текст приховується).

**Пагінація.** `page` від 1, `limit` від 4 до 8 (значення поза діапазоном → `400`). За замовчуванням `limit` = 8 у `quizzes/filter`, `quizzes/own`, `quizzes/last-passed`, `users/favorites` і 4 у `quizzes` та `reviews`. Відповідь: `{ <колекція>, total, hasMore }`, де `hasMore = page * limit < total`.

### Службові

| Метод | Шлях | Доступ | Опис |
| :--- | :--- | :---: | :--- |
| GET | `/` | 🔓 | `{ "message": "Quiz Platform API" }` |
| GET | `/api/health` | 🔓 | `{ "status": "ok" }` |
| GET | `/api-docs` | 🔓 | Swagger UI |

### Auth

| Метод | Шлях | Доступ | Тіло / параметри | Відповідь |
| :--- | :--- | :---: | :--- | :--- |
| POST | `/api/auth/register` | 🔓 | `name` (1–32), `email`, `password` (8–64) | `201` `{ user }` + cookie; `409` email зайнятий |
| POST | `/api/auth/login` | 🔓 | `email`, `password` | `200` `{ user }` + cookie; `401` невірні дані |
| POST | `/api/auth/logout` | 🔓 | — | `200` cookie видалено |
| POST | `/api/auth/forgot-password` | 🔓 | `email` | `200` з однаковим повідомленням і для існуючого, і для невідомого email; `400` невалідний email |
| POST | `/api/auth/reset-password` | 🔓 | `token` (з листа), `newPassword` (8–64) | `200`, користувача не логінить; `400` токен невірний, використаний або прострочений |

### Users

| Метод | Шлях | Доступ | Тіло / параметри | Відповідь |
| :--- | :--- | :---: | :--- | :--- |
| GET | `/api/users/current` | 🔒 | — | `{ user }` |
| PATCH | `/api/users` | 🔒 | `name` (1–32) і/або `avatarURL`; інші поля → `400` | `{ user }` |
| POST | `/api/users/avatar` | 🔒 | `multipart/form-data`, поле `avatar` (jpg/png/webp, ≤ 2 МБ) | `{ user }` |
| GET | `/api/users/stats` | 🔒 | — | `{ passedCount, successRate }` |
| GET | `/api/users/favorites` | 🔒 | `page`, `limit` | `{ quizzes, total, hasMore }`, нові спочатку |
| POST | `/api/users/favorites/:quizId` | 🔒 | — | `{ favorites }`; `404`, якщо тесту немає |
| DELETE | `/api/users/favorites/:quizId` | 🔒 | — | `{ favorites }` |
| POST | `/api/users/email` | 🔒 | `newEmail` | `200`, лист із посиланням іде на **поточний** email; `400` той самий email; `409` зайнятий; `502` лист не надіслано |
| GET | `/api/users/email/confirm` | 🔓 | `?token=` з листа | `{ message, email }`; `400` токен невірний, використаний або прострочений; `409` email встигли зайняти |
| PATCH | `/api/users/password` | 🔒 | `oldPassword`, `newPassword` (8–64) | `200`; `400` старий пароль невірний або новий збігається зі старим |

### Quizzes

| Метод | Шлях | Доступ | Тіло / параметри | Відповідь |
| :--- | :--- | :---: | :--- | :--- |
| GET | `/api/quizzes/categories` | 🔓 | — | `{ adults: [...], children: [...] }` |
| GET | `/api/quizzes` | 🍪 | `type` (`adults`/`children`/`both`), `sort` (`popular`/`latest`), `page`, `limit` | `{ adults?, children?, total, hasMore }`; для авторизованого в кожного тесту є `isFavorite` |
| GET | `/api/quizzes/filter` | 🍪 | `categories` (повторюваний або через кому), `ageGroup`, `rating` (мінімум 0–5), `search` (підрядок назви), `page`, `limit` | `{ quizzes, total, hasMore }`, за популярністю; невідома категорія → `400` |
| GET | `/api/quizzes/own` | 🔒 | `page`, `limit` | `{ quizzes, total, hasMore }`, нові спочатку |
| GET | `/api/quizzes/last-passed` | 🔒 | `page`, `limit` | як `filter` + `lastResult` у кожного тесту (див. «Особливості») |
| GET | `/api/quizzes/:id` | 🔓 | — | `{ quiz }` разом із `questions` (у порядку створення; з правильною відповіддю й лімітом часу) |
| POST | `/api/quizzes` | 🔒 | `quizTheme` (3–32) | `201` `{ quiz, categories }` |
| PATCH | `/api/quizzes/:id` | 👑 | хоча б одне з: `quizTheme`, `quizAgeGroup`, `quizCategory`, `quizBackground` | `{ quiz }`; категорія має підходити до вікової групи |
| DELETE | `/api/quizzes/:id` | 👑 | — | `{ message, id }` |
| POST | `/api/quizzes/:id/stats` | 🍪 | `total` (1–100), `correct` (0…`total`) | `{ passCount, totalQuestions, correctAnswers, rating }` |

### Questions

| Метод | Шлях | Доступ | Тіло / параметри | Відповідь |
| :--- | :--- | :---: | :--- | :--- |
| POST | `/api/quizzes/:quizId/questions` | 👑 | `type` (`single-choice`/`true-false`), `time` (0–3600, типово 0), `description` (8–128), `answers` (2–6 шт.: `id` і `text` 1–128), `validAnswer` (= `id` однієї з відповідей) | `201` `{ question }` |
| PATCH | `/api/questions/:id` | 👑 | хоча б одне з полів вище | `{ question }` |
| DELETE | `/api/questions/:id` | 👑 | — | `{ message, id }` |
| POST | `/api/questions/:id/image` | 👑 | `multipart/form-data`, поле `image` (jpg/png/webp, ≤ 2 МБ) | `{ image }` |
| DELETE | `/api/questions/:id/image` | 👑 | — | `{ message, question }`; `404`, якщо зображення немає; `502`, якщо Cloudinary не видалив файл |

### Reviews і статистика

| Метод | Шлях | Доступ | Тіло / параметри | Відповідь |
| :--- | :--- | :---: | :--- | :--- |
| POST | `/api/reviews` | 🔓 | `quizId`, `name` (1–32), `avatar` (URL, необов'язково), `rate` (1–5), `comment` (8–256) | `201` `{ review, rating, reviewsCount }` |
| GET | `/api/reviews` | 🔓 | `page`, `limit` | `{ reviews, total, hasMore }`, нові спочатку, **усі** відгуки (не за конкретним тестом) |
| GET | `/api/stats` | 🔓 | — | `{ passedCount }` — сума проходжень усіх тестів |

### Рішення, яких немає в ТЗ

- Відновлення паролю: `POST /api/auth/forgot-password` надсилає на email акаунта лист із посиланням `CLIENT_URL/auth/reset-password?token=...`, фронтенд показує за цим маршрутом форму нового паролю і відправляє `token` та `newPassword` на `POST /api/auth/reset-password`. Посилання діє **60 хвилин**, одноразове; новий запит скасовує попереднє. У базі зберігається лише SHA-256 хеш токена. Відповідь на `forgot-password` не залежить від того, чи існує акаунт (щоб не можна було дізнатися, хто зареєстрований), а помилка відправки листа лише логується на сервері. Після скидання користувач не логіниться автоматично, а входить з новим паролем.
- Посилання для зміни email діє **60 хвилин**, одноразове; новий запит скасовує попереднє. У базі зберігається лише SHA-256 хеш токена. Email змінюється тільки після переходу за посиланням.
- Проходження вважається успішним, якщо правильних відповідей **не менше 50 %** (`successRate` у `GET /api/users/stats`).
- У профілі зберігається один результат на тест — найкращий (за часткою правильних). Новий результат замінює збережений лише тоді, коли він **строго кращий**.

### Особливості та відомі обмеження

- **`lastResult` у `GET /api/quizzes/last-passed`** — це збережений найкращий результат, а `date` — момент його останнього покращення, а не останньої спроби. Гірша повторна спроба збільшує лише `passCount`, порядок у списку вона не змінює.
- **Результати довірені клієнту.** `POST /api/quizzes/:id/stats` не звіряє `total` з реальною кількістю питань, тож `passCount` і профільні результати можна накрутити. Тест із понад 100 питань не зможе надіслати результат (`total` ≤ 100).
- **Відгуки не прив'язані до облікового запису.** `POST /api/reviews` відкритий, ім'я й аватар беруться з тіла, обмежень на кількість відгуків немає. Рейтинг тесту — середнє арифметичне всіх оцінок.
- **Видалення.** `DELETE /api/quizzes/:id` прибирає питання, а також тест в обраному й результатах усіх користувачів. Відгуки лишаються. Файли в Cloudinary (зображення питань, а також старі аватари й картинки, які замінили новими) самі не видаляються, окрім випадку `DELETE /api/questions/:id/image`.
- **Аватар за замовчуванням** для відгуків без `avatar` — константа `DEFAULT_AVATAR_URL` у `backend/src/config/constants.js`, зараз це заглушка (`res.cloudinary.com/dxxxxxxx/...`). Перед деплоєм замініть її на реальний файл.
- **Вихід із системи** лише видаляє cookie. Токен stateless і формально діє до закінчення строку.
- **Тип `true-false`** не обмежує кількість відповідей (діють ті самі 2–6, що й для `single-choice`).
- **Production на різних доменах** (frontend на Vercel/Netlify, backend на Render/Railway) покладається на cross-site cookie (`Secure`, `SameSite=None`). Браузери, що блокують сторонні cookie, можуть не зберігати сесію; тоді надійніше розмістити обидві частини під спільним доменом.

## 👥 Розподіл ролей

Проєкт розрахований на команду з 3 осіб. Склад учасників:

| Учасник | Технічні обов'язки | Організаційна роль |
| :--- | :--- | :--- |
| Поліщук Діана | Backend | Product & Quality Lead (Відповідає за відповідність проєкту вимогам, розробку тестових сценаріїв, написання документації та підготовку фінальної презентації)|
| Лобачівська Марта | Frontend | Scrum Master (Слідкує за розподілом задач, пріоритетами, статусом виконання та вирішує затори (блокери) у процесі розробки) |
| Явчук Діана | Fullstack | GitHub Project Owner (Відповідає за структуру коду, рев'ю пулл-реквестів (Code Review), розв'язання конфліктів у Git (Merge conflicts) та стандарти кодування) 