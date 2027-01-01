# My Way · Stage 26 · CP10.2A · Data Integrity & Reliability

## Передача PM · 01.01.2027 · CP10.2A разом з Amendment №01

**Product Owner остаточно прийняв CP10.2A разом з Amendment №01.** [Підсумок, фінальні перевірки й база CP10.2B](cp10-2a-closure.md). Feature Freeze чинний. CP10.2B не розпочато. База master 4d94a2c0a8c7e7d95613223f244e1dfa154a997c. Нижче збережено попередній звіт як історію перевірок до Amendment. Рішення PO замінило вимогу підтримки старих кодів і дозволило локальне очищення всіх трьох карт після уточнення кількості профілів.

### 1. Реалізація й репетиція

Збережено F01, F12 та a26a02e4b901. Єдиний head a26a03e4b901 перевіряє склад і назви обох словників під блокуванням, відмовляє при посиланнях будь-якого власника й вилучає лише дев’ять кодів Connections. Чинні ID, family і located_in збережено. Downgrade повертає дев’ять записів з новими ID. Дані карти й попередні ID він не відновлює. Операторське очищення відокремлене від продукту й міграцій.

[Правила 9/15](../../product/graph-semantics.md) застосовано до порядку API, редактора, генераторів і тестових даних. Початковий Connection — Connected to. Retry та захист неповного словника збережено. Search, фільтри, Help і Demo перевірено на залежності. Перевірено створення з усіма типами, Export → Import → Export, Restore/Replace, відмову для невідомого коду без часткових змін. Вік JSON сам по собі не є причиною відмови. Конвертера немає.

- PostgreSQL 17.10 на tmpfs. Чистий upgrade, перехід без старих посилань, відмова за старих посилань, зміненої назви й невідомого коду. Синтетичний A/B підтвердив відмову за хибної цілі й повтору, rollback та незмінність B. Дві вкладки втратили старі сесії, запис і доступ за старими ID відхилено. Стару чернетку не запропоновано, двічі відкрито порожній Main.
- Backend pytest 251 passed, 1 skipped (age у контейнері), 18 subtests passed. Окремий тест age на Mac пройшов. Після розширення перевірок словника повторено tests/test_graph_editing.py, 5 passed. Це результати на момент передачі PM. Повний повтор на фінальному коді наведено у звіті про закриття.
- Frontend 357/357 після виправлення застарілої fixture. TypeScript і перевірка fixtures без діагностик, lint 10 попередніх попереджень, build успішний. Chrome пройшов Add, Edit, Change endpoints із затримкою без ручного Retry, редактор, пошук, фільтри, Demo та сценарії втраченої відповіді F12. F03 залишається історично невідтвореним. Перевірки сумісності залишено для CP10.3.

### 2. Фактичний локальний перехід

Перевірено локальний Docker Desktop, Compose основного дерева, development API, PostgreSQL 17.10 через локальний сокет без публікації порту БД. Початкові карти за кількістю Items/Connections — 615/654, 1/0, 299/575. Дві містили відповідно 630 і 575 історичних зв’язків. Після уточнення PO дозволив очистити всі карти. API зупинено, інших клієнтів БД не було.

| Показник | До | Після |
| --- | ---: | ---: |
| Alembic | a26a01e4b901 | a26a03e4b901 |
| Профілі | 3 | 3 |
| Items | 915 | 0 |
| Connections | 1229 | 0 |
| Layouts | 4 | 3 |
| Positions | 2119 | 0 |
| Annotations | 41 | 0 |
| Словники | 9/24 | 9/15 |

Приватний pg_dump -Fc поза Git, каталог 0700, файл 0600, SHA-256 повторно перевірено. Дамп не охоплює незбережені браузерні чернетки. Ізольоване відновлення без мережі на tmpfs підтвердило ревізію, агрегати, список і контрольний відбиток рядків усіх 14 таблиць. На відновленій копії перевірено відкат і повний перехід трьох профілів. Тимчасові БД прибрано.

Після повторної перевірки цілі, ідентичності всіх профілів і стану даних виконано одну транзакцію з обома ревізіями, блокуванням, адресним очищенням кожної карти та перевірками до commit. Кожен профіль має новий Main з is_initial та is_default, workspace_revision підвищено з 0 до 1. Профілі за винятком нової ревізії та entitlement_grants порівняно до й після без розбіжностей. Старі сесії відкликано. Параметри реєстрації не змінювалися, локально вона вже була ввімкнена. Старі JSON і браузерні дані не видалялися.

API перезапущено. Повторна звірка БД успішна. Робочий API повернув точні назви й порядок 9/15. Chrome двічі відкрив форму входу localhost та перевірив 9/15 через UI-проксі. Олег особисто підтвердив успішний вхід, порожній Main і відсутність сторонніх даних та пропозицій Recovery після перезавантаження. Робоча карта відтепер є цінними користувацькими даними. Повторне очищення заборонено. Автоматичну перевірку після входу проведено лише із синтетичними профілями. Тестових записів у робочій БД не створювали.

### 3. Production і межі передачі

Під час передачі PM індекс і коміти не змінювалися. Після приймання PO авторизував локальні коміти. Доступу до production, deployment і push не було. [Залежності CP10.3 та CP11](stage-26-assignment.md) оновлено. Окремий дозвіл на production обов’язковий. Історичні матеріали CP10.1 та попередній пакет збережено. Приватний резерв та операторські процедури виключено з пакета.

### Перелік змін на момент передачі PM до формального закриття

```text
app/dependencies/auth.py
app/models/user.py
app/repositories/edge_type.py
app/repositories/layout.py
app/repositories/node_type.py
app/routers/auth.py
app/routers/data_import.py
app/routers/layouts.py
deploy/cp5-functional.py
deploy/smoke/check.py
docs/README.md
docs/product/authentication-account.md
docs/product/graph-semantics.md
docs/product/item-connection-editing.md
docs/stages/stage-26/stage-26-assignment.md
poc/graph-visualization/src/App.tsx
poc/graph-visualization/src/auth/AuthGate.tsx
poc/graph-visualization/src/auth/http.ts
poc/graph-visualization/src/react-flow/LayoutControls.tsx
poc/graph-visualization/src/react-flow/layoutRecoveryScope.ts
poc/graph-visualization/src/react-flow/useGraphShortcuts.ts
poc/graph-visualization/src/react-flow/usePersistentLayout.ts
poc/graph-visualization/src/shared/generator.ts
poc/graph-visualization/src/shared/layoutApi.ts
poc/graph-visualization/src/shared/realisticGenerator.ts
poc/graph-visualization/src/shell/GraphEditor.tsx
poc/graph-visualization/tests/accountLifecycle.test.ts
poc/graph-visualization/tests/browser/stage15.tsx
poc/graph-visualization/tests/browser/stage18.tsx
poc/graph-visualization/tests/browser/stage26-editor.cjs
poc/graph-visualization/tests/graphBranch.test.ts
poc/graph-visualization/tests/graphDeletion.test.ts
poc/graph-visualization/tests/graphEditor.test.ts
poc/graph-visualization/tests/graphTypeOptions.test.ts
poc/graph-visualization/tests/layoutRecoveryScope.test.ts
poc/graph-visualization/tests/persistentWorkspace.test.ts
poc/graph-visualization/tests/searchPaths.test.ts
scripts/backup_restore_fixture.py
tests/test_auth_lifecycle.py
tests/test_concurrency_security.py
tests/test_data_export.py
tests/test_data_import.py
tests/test_edges_crud.py
tests/test_edges_dag.py
tests/test_graph.py
tests/test_graph_editing.py
tests/test_layout_annotations.py
tests/test_layout_plan_limits.py
tests/test_layouts_api.py
tests/test_migrations.py
tests/test_plan_enforcement.py
tests/test_standard_graph_types.py
tests/test_tenant_isolation.py
tests/test_workspace_restore.py
alembic/versions/a26a02e4b901_workspace_revision.py
alembic/versions/a26a03e4b901_clean_dictionary.py
docs/stages/stage-26/cp10-2a-data-integrity-reliability-report.md
```

## Початковий звіт CP10.2A до Amendment №01

01.01.2027 · Локальна передача PM та Олегу · Feature Freeze

**F01 і F12 виправлено та перевірено через локальний FastAPI і PostgreSQL 17.** F02 виправлено. Для F04 усунуто відкладене переведення фокуса, серія повних перевірок зелена. Ризикові переходи F09 пройдено в Chrome. F03 на сумісних версіях не відтворено. Причину історичного прояву не встановлено. Приватне тестування залишається заблокованим до окремого рішення PO. CP10.2B не розпочато.

Виконано за cp10-2a-data-integrity-reliability-assignment.md. Новіше ТЗ включає F02 в A, хоча cp10-1-closure.md відносив його до B. Обидва маршрути перенесення збережено. Аудит, матрицю 113 ID і ZIP CP10.1 залишено без змін. Докази до виправлень узято з аудиту на 7834a15 та його пакета. Між ним і локальним HEAD змінилися тільки сім документів. Тихий перезапис старим клієнтом на старій версії повторно не запускався після зафіксованої втрати контрольної позиції.

Основне й єдине дерево ~/Projects/myway, master, HEAD 4d94a2c0a8c7e7d95613223f244e1dfa154a997c. На старті tracked та індекс чисті, 16 untracked включно з ТЗ і попередніми матеріалами. Склад звірено поіменно. Додано тільки міграцію та цей звіт, змінено 31 tracked файл. Без staging, commit, push, deployment і доступу до production, робочої БД та приватних файлів. Приймання очікується.

## F01 · Layout · виправлено

У round послідовність X=601/602/603 давала 200/412/200. Тепер 200/412/428. Порожній і некоректний заголовки дали 428, чужий власник 404. Після кожної відмови повний GET дорівнював прийнятому знімку разом з updated_at і Annotation. Два паралельні PUT однієї версії дали 200 і 412, GET збігся з переможцем. Другий Layout залишився незмінним. Див. evidence/layout.txt.

| Операція | Передумова і межі |
|---|---|
| PUT /layouts/{id}/workspace, PUT /layouts/{id}/positions | Один X-Layout-Version з updated_at прочитаного Layout, UTC ISO 8601 з T та Z або +00:00, до 6 цифр часток секунди. Positions не замінює Annotations. |
| PATCH /layouts/{id}, DELETE /layouts/{id} | Та сама вимога для перейменування, призначення default і видалення. Перенесення default атомарно оновлює попередній default та його версію. Захист єдиного й основного Layout збережено. |
| POST /layouts | Перший Main або незалежна копія поточного знімка створює новий ID без версії джерела. Зберігаються ліміти й перевірки ID. |
| Створення та видалення Item | Додавання нової позиції або каскадне вилучення відповідного рядка. Решта позицій зберігається. Повний знімок проходить окрему перевірку складу ID. Import і Replace мають окрему транзакцію F12. |

Після авторизації сервер перевіряє власника і версію під блокуванням рядка власника до commit. Відсутній, повторений, порожній або неправильний заголовок для наявного власного Layout дає 428, застарілий 412. Невалідне тіло може раніше дати 422. Тести test_layout_preconditions_are_atomic охоплюють усі чотири операції, включно з відсутністю часткового перейменування чи зміни default. Перевірено штатний layoutApi, Demo, зразок CP6, оновлено smoke і backup_restore_fixture. Старі патчі ops не застосовувалися.

При 412/428 зберігаються координати й Annotations, звичайний повтор заблоковано. Можна зберегти копію в межах плану або підтвердити Discard and reload. У живій вкладці вилучено заголовок на транспорті, отримано 428, один PUT навіть після повторного Cmd+S, чернетка на місці. У конфлікті 412 після свідомого перечитування і нового drag запис пройшов. Автоматичної підстановки свіжої версії немає.

## F12 · Import та Replace · виправлено

Раніше після commit і втрати відповіді сервер мав один Item, обидві вкладки показували два, у сусідній залишався dirty Layout. Тепер Alembic a26a02e4b901 додає users.workspace_revision BIGINT NOT NULL DEFAULT 0. Старі дані і сумісні чернетки редакції 0 зберігають попередні ключі. Кожний успішний Import і Replace збільшує лічильник рівно в транзакції перенесення. Preview, відмова і rollback цього не роблять. Зміни формату JSON немає.

Login і GET /auth/me повертають workspace_revision поруч із user. Клієнт додає X-Workspace-Revision на запити даних. Невідповідність під тим самим блокуванням власника дає 409 workspace_changed до роботи з даними. Цей заголовок додатковий для сумісності API. Він не замінює обов’язковий X-Layout-Version. Старі клієнти без нового заголовка не мають цієї додаткової гарантії.

При успіху чи невизначеній відповіді вкладки через BroadcastChannel отримують сигнал перевірити власну сесію. Під час звірки модальний екран і блокування записів у HTTP-клієнті залишають роботу в пам’яті. Check saved workspace повторює тільки читання. Оновлення сесії при фокусі, поверненні видимості та періодичній перевірці теж порівнює редакції. Запізнілі відповіді відсіюються. Змінена редакція закриває старий стан, скидає історію, вибір, редактори, Search і камеру через новий екземпляр карти. Старий Recovery очищається лише за попереднім ключем власника. Навіть при відмові IndexedDB нова редакція використовує інший ключ, зокрема для чернетки без Layout. Однакова редакція залишає локальну роботу. При невизначеному результаті повідомляємо про фактичний стан сервера. Лічильник не ідентифікує автора останньої заміни при кількох операціях.

| Живий контроль, дві вкладки | Результат |
|---|---|
| Preview → Cancel, потім подвійне натискання | Cancel лишив обидва Items і Recovery. На одну підтверджену зміну один POST у кожному сценарії. |
| Replace, route.fetch → 200 → abort, /me недоступний | Обидві вкладки блокують запис. Після читання 2 → 1, нові ID, Saved, 0 чернеток, reload без пропозиції. |
| Replace 1 → 1 з іншою назвою, втрата 200, abort транзакції очищення IndexedDB | Обидві вкладки на новому ID, старий запис фізично лишився, після reload не пропонується. |
| POST перервано до сервера | Replace 2 → 2 з dirty і чернеткою, Import 0 → 0. Також перевірено відмову читання та повернення мережі. |
| Штатні Replace та Import, втрата 201 Import | 2 → 1 та 0 → 1, обидві вкладки й reload на чинних ID. Втрачений 201 із недоступним читанням дав блокування в обох вкладках. |
| Відмова Import і помилка після вставки Replace | Непорожній профіль отримав явну відмову без переходу до Replace. Серверний тест з ін’єкцією помилки звірив rollback експорту й редакції. |

Додатково перевірено bringToFront після втрати 200, іншу камеру, неактивний Undo, відсутність вибору, старих ID і Recovery. Прямий Replace без сигналу, потім focus у вкладці з відкритою формою та Search скинув їх і залишив запис іншого профілю незмінним. Див. evidence/transfer.txt та isolation.txt.

## F03 · типи · сумісність підтверджено в перевіреній конфігурації

| Версія | Факти |
|---|---|
| API 6fa089d до CP4, БД a24b01e4b901 | У словниках 8/11. Спільні з чинним списком Connections лише family та located_in. OpenAPI без placement, POST Item приймає зайве поле, позицій 0. З новим UI login повернув 200, без workspace_revision карта не відкрилась, показано загальне повідомлення про підключення. |
| Чиста та оновлена Stage 24 → a26a02e4b901, поточний API і UI 26.9 | У кожній 9/24, з них UI 9/15. placement 640 → X=940. Рядок історичного типу 7 і вкладені властивості збережено. Тести покривають імпорт, зміну опису та повторну заміну всіх історичних кодів. |

В обох актуальних конфігураціях затримано справжній edge-types до вибору кінців. Після надходження повного словника Add, повторне відкриття, Edit, Change endpoints, From, обидва та окремо To показали 15 без ручного Retry. Один GET у межах вимірюваного монтування, PATCH 200. HTTP-клієнт застосовує no-store, React тримає словники компонента після Promise.all. При навмисно частковій відповіді зразка список 2, Retry → 15. Трасування історичної сесії Олега немає. Старий словник пояснює перетин, але не тимчасовість явища. Коду словників і фільтрації не змінено. Див. evidence/types.txt.

## F09 · ізоляція й відновлення · перевірено в Chrome

- A01, A09. Один браузер A → вихід → B → вихід → A, дві вкладки, окремий профіль із сесією A. Під час B спостерігач DOM у двох вкладках не виявив маркер A чи його текст Search. Камера B стартувала з 0,0 і масштабу 1. Чернетка A не пропонувалась, внутрішнє вставлення фігури в B не створило копії. Системний буфер не читали. Cancel, збій Save, Leave without saving, Restore власної чернетки, Save and sign out пройшли.
- A01. У стандартній збірці Chrome без прапорця Playwright, що вимикає BFCache, на Back і Forward зафіксовано pageshow.persisted=true та hidden=true перед окремим reload. У сусідній вкладці змінили A на B. Після повернення у B нуль карток A. Звичайні navigate та reload окремо в журналі.
- A04, A08 за CP6. Однаковий нейтральний текст для відомої та невідомої адреси. Синтетична файлова пошта → Set password → вхід. Неправильний поточний пароль відхилено, успішна зміна закрила сесію і після перевірки закрила карту незалежного браузерного контексту. Повторний вхід успішний.
- L06, L11, T06–07, X07 за CP10.1, тобто A08 за CP7. Одна серія з двома Layouts, широкими областями, спільною Connection і двома Items. Drag, копія Rectangle, кроки 10/50, IndexedDB, reload → Restore → Save, різні UUID, порядок і fill none, зсув копії 110/150. Далі Discard, L430 → L190, два drag у вкладках, конфлікт 412 і свідомий reload → новий Save. Другий Layout звірено цілком. Окремо зіпсована позиція на диску відхилена, чужий ключ пережив очищення після Replace.
- Ознак сторонньої видимості або нової втрати даних у цих перевірках немає. DOM-спостереження не дає покадрової гарантії відсутності спалаху в композиторі ОС. Реальне замороження мобільної вкладки, фізичні клавіші, системна IME, Safari і Firefox не перевірялися.

## F02 і F04 · редактор

F02. В аудиті Backspace при фокусі inspector давав 0 діалогів, Delete один. Уточнено область дії для самого inspector. Після кліку та View item обидві клавіші викликають один діалог, Cancel повертає фокус, до підтвердження 0 записів. Пов’язаний Item показав заборону без кнопки видалення. Набір у полі, синтетична композиція та відкритий діалог перевірені в Chrome, busy і repeat також у graphShortcuts.test.ts. Це емуляція на macOS.

F04. Після Add detail відкладений requestAnimationFrame міг повернути фокус з Value до Key. У контрольованому відтворенні на 1280 перевели фокус у Value відразу після вставки DOM, ввели Test після кадру. До зміни Test потрапив у Key, Value порожнє. Click по видимій primary з верхньою межею Y=673,78 і координатою Y=689 та submit відбулися, у фокусі з’явилася інша помилка. Тепер Key отримує фокус у useLayoutEffect при вставці рядка, наступний вибір Value зберігається. За тієї самої послідовності DOM містить порожній Key і Value Test, фокус переходить на видиму помилку про ключ. Додано перевірки обох полів і фокуса. Збережено порядок verifyTypes → verify, розміри 1440 → 1280, 8000 мс і попередні assertions. Нових пауз немає.

- До зміни, повні діагностичні запуски з журналюванням. №1–2 обидва розміри успішно, №3 1440 успішно і 1280 timeout рядка 243 без Test у Value. №4–6 успішно, №7 окремий timeout на disabled Change endpoints у 1440, 1280 не стартував. №8–11 успішно. У №3 лог фільтрував лише Value=Test, тому точний порядок фокуса саме того запуску відновити неможливо. Контрольоване відтворення вище ізолює доведений механізм.
- Після зміни штатні повні №1–4 успішні на обох розмірах. Додатковий контрольований запуск 1280 пройшов потрібну перевірку, згодом timeout старту другої сторінки на n-1 під паралельним навантаженням. Повний контрольований повтор успішний. Причини цих двох інших тайм-аутів не доведені. Див. evidence/editor.txt.

## Оновлення покриття поза історичною матрицею

| ID | Висновок тільки для обсягу A |
|---|---|
| L02, L07–10, L12 | Захищені мутації, незалежна копія, відмова, відновлення після конфлікту пройшли. |
| A10–13, L11 | Експорт, роздільні Import і Replace, невідомий результат і помилки очищення пройшли. |
| A01, A04, A08–09, L06, L11, T06–07 | Зазначені вище переходи ізоляції й Recovery пройшли. Повна палітра, утримання клавіш для обох фігур і всі комбінації екранів залишаються CP10.3. |
| D14–15, N06 | Обидві клавіші, заборона пов’язаного Item і захист набору пройшли в Chrome. |
| D07, D09, D16, P03, X01 | Повні та часткові словники, редагування й placement перевірено. Випадок PO відкритий як невідтворений. |
| S04, G11 | Суміжні Search і drag перевірено. Окремого виправлення цих дій не вносили. |

## Середовище і команди

macOS, Node 24.19.0, Vite 8.3.5, Chrome 159.0.8154.113 headless, Playwright 1.65.1 із локального кешу, чисті контексти 1280×720 для API. Штатні зразки також 1440×900, Search і Filters 1099/1100. Python 3.13.18, FastAPI 0.162.5, застосунок 0.1.0, SQLAlchemy 2.0.58, Alembic 1.20.1, pytest 9.2.0, PostgreSQL 17.10. Локальний Docker Desktop, postgres:17 на tmpfs без опублікованого порту і без томів, код поточного checkout у /clean локального runtime myway-api:latest. Лише loopback для API 18562, порівняльного API 18563, Vite 18561 і preview 18564. Перевірено ідентифікатори, mounts, версію та імена БД. Окремі audit, legacy, oldapi і myway_test. Після запусків контейнери, мережі та обидва сервери Vite прибрано.

Команди нижче стосуються виключно цієї одноразової мережі. У контейнері API задано POSTGRES_HOST=mw102pg, APP_ENV=test, MAIL_MODE=file, PUBLIC_ORIGIN=http://127.0.0.1:18561. Для legacy між upgrade завантажено синтетичні рядки з двома Items, історичною Connection, Layout, позиціями та Text. Перед використанням API вирівняно тестові послідовності після явних ID. Для повторних серій очищали лише auth_rate_limits у перевіреній одноразовій audit. Ліміти реального сервісу не досліджувалися.

```sh
git diff --stat 7834a15
COPYFILE_DISABLE=1 tar --exclude '__pycache__' -cf - app alembic alembic.ini tests pytest.ini scripts ops | docker exec -i mw102api tar xf -
docker exec mw102api alembic heads
for db in legacy oldapi; do docker exec -e POSTGRES_DB=$db mw102api alembic upgrade a24b01e4b901; done
docker exec -i mw102pg psql -U postgres legacy < "$D/legacy.sql"
for db in legacy audit; do
  docker exec -e POSTGRES_DB=$db mw102api alembic upgrade head
  docker exec -e POSTGRES_DB=$db mw102api alembic current
done
docker exec -d mw102api python -m uvicorn app.main:app --host 0.0.0.0 --no-access-log
git archive fb0b7cf^ app | docker exec -i mw102api sh -c 'mkdir /old; cd /old; tar xf -'
docker exec -d -w /old -e POSTGRES_DB=oldapi mw102api python -m uvicorn app.main:app --host 0.0.0.0 --port 8001 --no-access-log
docker exec -d -e POSTGRES_DB=legacy mw102api python -m uvicorn app.main:app --host 127.0.0.1 --port 8002 --no-access-log
# Після завершення попереднього API на 8001
docker exec -d -e POSTGRES_DB=legacy mw102api python -m uvicorn app.main:app --host 0.0.0.0 --port 8001 --no-access-log
docker exec -e POSTGRES_DB=myway_test -e PUBLIC_ORIGIN=http://localhost:5173 -e MAIL_MODE=smtp mw102api python -m pytest -q --tb=line
python3 -m unittest tests.test_cp5_backup.Backup.test_stream
git diff --check
git diff --cached --check
```

У старих тестах словників поточна ORM вимагає нове поле навіть для попередніх версій. Тільки в цих тимчасових фікстурах додано поле і перед справжнім upgrade прибрано після перевірки нульових значень. test_migrations, чистий audit і населену legacy перевірено незалежно без цієї адаптації. Одна голова a26a02e4b901. Першу спробу запуску міграцій зупинила перевірка ID мережі замість контейнера, до запису. Перший pytest зупинився на дубльованому headers у тесті. Другий дав 247 passed, 4 failed через три старі фікстури й очікування незмінного /me. Виправлено фікстури і перевірено окремо незмінність після rollback та +2 після двох Replace. Фінально 251 passed, 18 subtests passed, 1 skipped через відсутність age у контейнері. Пропущений тест пройшов окремо на macOS.

У poc/graph-visualization, процеси серверів окремі. MYWAY_PLAYWRIGHT_MODULE вказував на локальний Playwright поза Git.

```sh
export MYWAY_TEST_ORIGIN=http://127.0.0.1:18561 MYWAY_API_TARGET=http://127.0.0.1:18562
node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 18561 --strictPort
npm test
node_modules/.bin/tsc -b --force
node_modules/.bin/tsc --ignoreConfig --noEmit --skipLibCheck --target es2023 --module esnext --moduleResolution bundler --allowImportingTsExtensions --jsx react-jsx --types vite/client tests/browser/stage26.tsx
npm run lint
npm run build
node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 18564 --strictPort
for t in editor editor editor layout annotations search filters editor layout; do node tests/browser/stage26-$t.cjs; done
```

Початковий frontend після змін 355/355, фінальний 357/357. TypeScript обидві перевірки без помилок. Lint 0 errors, ті самі 10 React warnings за категоріями (6 refs, 2 purity, 2 set-state-in-effect). Є повідомлення deprecated react-test-renderer. Стандартна збірка успішна, /demo у preview показує Demo is unavailable. Layout двічі на обох розмірах, Annotations на обох, Search та Filters на чотирьох пройшли. Окрему гостьову збірку, TLS, production ACL, SMTP, повний drill резервної копії і deploy smoke не запускали. Для змінених Python-скриптів додатково перевірено синтаксис.

Додаткові інструментовані сценарії запускалися з тимчасової теки D поза Git. Це локальні одноразові засоби вимірювання, у пакеті лише результати, постійні регресійні тести у diff. Основні команди серій наведено для обліку.

```sh
node diag.cjs
node forced.cjs
node layout.cjs
node refusal.cjs
node transfer.cjs lost lost-equal-idb stop-offline success import-lost-offline import-stop import-success
node transfer.cjs lost-offline lost-equal-idb stop success import-lost-offline import-stop import-success
node focus.cjs
node isolate.cjs
node extra.cjs
node bfc.cjs
bash compat
node old.cjs
node types.cjs
node legacy.cjs
```

Проміжні збої вимірювань поза Editor. Для drag розведено дві надто близькі тестові картки, уточнено назву кнопки з трикрапкою. Лічильник Item перевірено після відповіді обох словників. Для зв’язаного Item перевірено інформаційний діалог без підтвердження видалення. Для тексту виставлено каретку явно після двох невдалих очікувань з Home. Для A → B прибрано перезавантаження, що скидало спостерігач, додано Back to sign in після Forgot password. Повторено тайм-аути входу в паралельних серіях. Статуси вище спираються на завершені проходи.

## Передача

**Залишкові ризики.** У перевірених критичних сценаріях немає відкритого відтвореного перезапису чи стороннього доступу. Старий UI, змішаний пул API, неоновлена БД та відновлення старого snapshot БД зі зменшенням лічильника потребують окремої операційної перевірки. Редакція показує останній підтверджений стан на момент читання. Вона не скасовує запит, який ще не надійшов до сервера. Затримку доставки аж після контрольного GET окремо не моделювали. До наступної перевірки сесії пропущений сигнал між браузерами може залишити видимим старий стан того самого власника. Запити поточного клієнта з минулою редакцією сервер відхиляє. Локальні записи при збої очищення можуть фізично залишатися у браузері. Висновок не поширюється на всі браузери чи фізичну клавіатуру.

**CP11.** Перед оновленням дати користувачам час зберегти або окремо зафіксувати незбережену роботу і закрити вкладки. Забезпечити резервну копію та вікно без запису, виконати додаткову міграцію, перевірити head, замінити всі API та smoke-клієнти, далі UI, перевідкрити вкладки й звірити версії, 9/24 → 9/15, placement, 428/412 та перенесення. Не залишати старий API, що пропускає запис без версії. Старій завантаженій вкладці сервер поверне 428, якщо вона пропустить версію. Її повідомлення, збереження чернетки і перевірку редакції гарантувати неможливо. Не повторювати запис із підставленою версією. До reload зберегти локальну роботу без зміни оригіналу. Не виконувати downgrade з втратою редакцій на робочих даних.

**Маршрут Олега.** На синтетичному профілі відкрити дві вкладки, перемістити Item по-різному, записати послідовно. У другій перевірити локальну роботу й вибрати копію або свідоме перечитування. Перевірити ⌫ і Delete після View item з Cancel. У Add та Edit звірити 15 типів і помилку Value без Key. Перевірити Cancel у Preview, потім на одноразовому профілі підтвердити Replace і звірити обидві вкладки. Вийти зі змінами, увійти як B, повернутися як A та перевірити Recovery.

**CP10.3.** Повторити всі 113 ID окремою матрицею, включно з фізичними клавішами Mac, IME, іншими браузерами, фоновими вкладками, штучно пізнім POST, конфліктами, обома transfer-маршрутами та серією Editor. Для нового прояву F03 зафіксувати версії, коди відповіді й час перемикання кінців без приватних назв. CP10.4 залишається незалежним рев’ю. Наступне рішення зараз за PM і PO.

## Файли локального пакета

```text
app/dependencies/auth.py
app/models/user.py
app/repositories/layout.py
app/routers/auth.py
app/routers/data_import.py
app/routers/layouts.py
deploy/smoke/check.py
poc/graph-visualization/src/App.tsx
poc/graph-visualization/src/auth/AuthGate.tsx
poc/graph-visualization/src/auth/http.ts
poc/graph-visualization/src/react-flow/LayoutControls.tsx
poc/graph-visualization/src/react-flow/layoutRecoveryScope.ts
poc/graph-visualization/src/react-flow/useGraphShortcuts.ts
poc/graph-visualization/src/react-flow/usePersistentLayout.ts
poc/graph-visualization/src/shared/layoutApi.ts
poc/graph-visualization/src/shell/GraphEditor.tsx
poc/graph-visualization/tests/accountLifecycle.test.ts
poc/graph-visualization/tests/browser/stage26-editor.cjs
poc/graph-visualization/tests/layoutRecoveryScope.test.ts
poc/graph-visualization/tests/persistentWorkspace.test.ts
scripts/backup_restore_fixture.py
tests/test_concurrency_security.py
tests/test_data_import.py
tests/test_graph_editing.py
tests/test_layout_annotations.py
tests/test_layout_plan_limits.py
tests/test_layouts_api.py
tests/test_migrations.py
tests/test_plan_enforcement.py
tests/test_standard_graph_types.py
tests/test_workspace_restore.py
alembic/versions/a26a02e4b901_workspace_revision.py
docs/stages/stage-26/cp10-2a-data-integrity-reliability-report.md
```
