# My Way · Stage 26 · CP9 · Help, About, Privacy & Demo

31.12.2026 · Product Owner Олег остаточно прийняв CP9, включно з Iteration 3, Oksana’s story, Getting started, About My Way, Help і Demo. Privacy прийнято для приватного тестування з остаточною редакцією про доступ адміністраторів. CP9 закрито локально у master на базі CP8 `cf07250c6f612cba4788f47f892f93bf78f4dfe5`. CP10 не розпочато.

[ТЗ](cp9-help-about-privacy-demo-assignment.md) · [Продуктові рішення](../../product/help-about-privacy-demo.md) · [Англійські тексти](../../product/help-about-privacy-demo-en.md) · [Маршрут PO](cp9-personal-test.md) · [Передача наступним етапам](stage-26-assignment.md#передача-після-cp9).

## Фінальні перевірки

- Реалізація `e2ddec4`, тести `704e799`. Пройшли 353/353 frontend-тести, TypeScript для застосунку й браузерного стенда, lint з 10 попередженнями React та стандартний production build. Git diff checks пройшли. Без push, deployment і змін production.
- Chrome 1440×900 і 1280×720. Звірено Privacy у підвалі до входу, через All help до входу й на особистій карті, в Account та через Help з Account. У Demo перевірено погоджений абзац. Решту тексту збережено.
- Повторено гостьовий сценарій та перевірку з активними синтетичними акаунтами на локальному API. Дві Demo незалежні. Не виявлено звернень Demo до приватного API, localStorage, sessionStorage, IndexedDB або BroadcastChannel. Звірено граф, Layouts, Recovery, камеру, фільтр, фокус, виділення, прокрутку й стан Undo до і після перевірки.
- У стандартній збірці немає даних історії, команд відкриття й заміни Demo чи великого тестового прикладу. Прямий /demo показує Demo is unavailable без виклику API. У Help немає гостьового входу. Пояснення тимчасових даних у Privacy збережено.
- До CP10 передано спостереження щодо Add connection, тайм-аут Editor і регресію 113 сценаріїв. Відео після CP10. All paths між двома Items та Sign out of all other devices разом з Auto-lock залишаються у беклозі. До публічного запуску перевірити юридичну достатність Privacy. Попередні залежності Stage 26 залишаються чинними.

## Відмінності від Stage 25 і початкового ТЗ

| Джерело | Прийняте рішення |
|---|---|
| Stage 25 CP7 та розподіл CP1 | H05 перенесено зі Stage 27, A16–17 із CP8. Мала історія замінила в Demo тестову карту 610/649. Заміна вимагає підтвердження, окремий Undo reset відкладено. |
| H01 та H03 | About починається з “My Way is your private space…”. Замість обов’язкового прикладу з Place запропоновано себе, роботу чи навчання і знайомого. На карті Оксани окремий вступ. |
| H05 | Замість орієнтира про Марту у Львові прийнято історію Оксани, Бена та Ірини з двома шляхами. Англомовний сюжет поєднує українські й англійські імена. |
| H02 та H04 | Погоджено точні межі доступу адміністраторів для приватного тестування. Для відео підготовлено сценарії, виробництво після CP10. |

## Ітерація 3 · 31.12.2026 · Help на карті

На прохання Олега Help на демонстраційній карті відкриває Oksana’s story. Вступ веде до A leaky roof і A shared desk та залишає розв’язку читачеві. На порожній карті відкривається Getting started. На заповненій власній карті за замовчуванням відкривається зміст Help. Довідка для поточної дії має пріоритет. Restore sample map повертає і карту, і вступ до історії.

**Перевірки й передача PM.** У Chrome на 1440×900 та 1280×720 перевірено перший виклик Help, очищення Demo, власні приклади, відновлення історії та Help у режимі Annotate. Прогін Demo пройшов без звернень до приватного API й контрольованих сховищ. 353 із 353 тестів пройшли, обидві перевірки TypeScript та стандартна збірка успішні. Lint видав 10 попереджень React. У збірці не виявлено контрольних рядків сюжетів та великої тестової карти. Перевірку з активним акаунтом виконували в першій ітерації. У третій її не повторювали.

Пакет PM v3 передував остаточній правці Privacy. Він містить офлайн-галерею, англійські тексти Help, завдання, нотатки PM, звіт і маршрут перевірки без матеріалів доступу. Два знімки на кожному розмірі показують ту саму статтю Oksana’s story при першому відкритті та через All help.

## Ітерація 2 · 31.12.2026 · Англійська довідка та шкільна історія

Олег обрав сюжет PM і власну редакцію Help. Це уточнює початкові орієнтири CP9 для H01, H03 і H05. Структура Help, Concept C, алгоритми Paths, модель доступу й межі Demo залишилися тими самими.

Getting started тепер пропонує почати з себе, роботи чи навчання і згадати того, хто розповів про цю можливість. Збережено можливість додати людину окремо. Без обіцянки певної кількості знайомих чи обов’язкового повернення спогадів. Items & Connections пояснює мінімум даних, необов’язкові подробиці й правила зв’язків. В About приклад зі шкільними друзями веде до спогаду про кіно. Зміст Privacy не змінювався.

Одна вигадана карта містить 27 Items, 26 Connections, 6 Stories та 2 Layouts. Main починається зі шкільного дня, коли через дірку в даху Оксана пересіла за іншу парту. У Two threads видно, як розходяться і знову сходяться шляхи друзів. Rectangle виділяє шкільний спогад, Text позначає другу гілку. Окремий Item — Pickle.

**Search map → The blue door → Paths to start** дає два маршрути, наведені в напрямку стрілок.

1. A leaky roof → A shared desk → Ben Walker → The move north → Woodworking → An apprenticeship → The old mill → The blue door. Сім переходів.
2. A leaky roof → A shared desk → Iryna Bondar → The school paper → My first job → A rush order → The blue door. Шість переходів.

**Find path** від A leaky roof до The blue door вибирає другий маршрут. У зворотному напрямку маршруту немає. Обидві гілки потрібні, щоб зрозуміти зустріч. Підказка до розв’язки в Our secret knock, епілог у A longer way home.

Попередній сюжет про Марту, кінопоказ та перше замовлення залишено кандидатом для відео після CP10. Перша ітерація зберігається в попередньому пакеті PM поза Git.

## Межі й рішення

- CP1 відносив A16–17 до CP8. За новим ТЗ A01–15 залишаються у CP8, A16–17 входять у CP9 разом із N06 та H01–05. H05 і команди Demo перенесено зі Stage 27. Історичні джерела не переписували.
- Вартість CRUD перевірено спершу на порожньому стані. Достатньо локального адаптера для графа, словників і Layouts у `src/demo/store.ts`. Повторно використано React Flow, форми, validateConnection, пошук, фільтри, обчислення маршрутів, історію та Annotations. Напрям і правила у [словнику](../../product/graph-semantics.md). Розміщення звірено з `app/repositories/node.py`. Змін backend, схеми та моделі доступу немає.
- До AuthGate маршрут /demo обирає окремий стан документа. Запит у `src/auth/http.ts` завершується всередині вкладки до fetch. Невідома операція відхиляється. Відсутні акаунт, авторизаційний канал, Recovery scope, читання і запис налаштувань браузера, обмін файлами та діагностичний експорт. Посилання завжди мають target=_blank і rel=noopener noreferrer. Демонстрація працює на тому ж origin. Це ізоляція логіки застосунку, без окремого браузерного домену.
- Vite dev вмикає Demo локально. MYWAY_GUEST_DEMO=false вимикає. Стандартний build закритий, для відкриття потрібен явний MYWAY_GUEST_DEMO=true під час збірки. Закрита гілка не монтує карту навіть за прямим URL. Налаштування реєстрації не змінені. На ізольованому API використано REGISTRATION_ENABLED=false.
- Save у Demo діє в межах вкладки. Reload і Restore sample map повертають початкові дані та композиції. Обидві заміни створюють новий стан з чистою історією. **Undo reset не реалізовано.** Для точного відкату потрібна окрема копія графа, усіх Layouts, незавершеної форми та стану навігації. Замість додаткової історії є попередження про втрату, Cancel у фокусі й явний Replace. Окреме рішення PO можливе пізніше.
- Concept C збережено. У галереї першої ітерації є порівняння з Revision 03 (SHA-256 f9623698145e783289cb46160f70e9df3515b5bcb8f3459275269443f1c5b9a5). Для спільної геометрії додано той самий тестовий граф 610/649 з камерою Revision 03. У тестовому застосунку інший профіль і відсутня плашка прототипу. Сюжетний кадр CP9 має інші дані й камеру за рішенням PO. Залишено прийнятий вступ CP8, змінено основний підпис Add item, додано Try demo, Open demo та підвал. У Demo місце профілю займають Demo і Close demo. У Help більше тем, окремі Learn, Support та About, довгі статті прокручуються. До входу Help веде до Signing in, у формі до Items & Connections, у режимі Annotate до Annotations. All help відкриває весь довідник. Немає вигаданих адрес підтримки або зовнішніх плеєрів.

## Покриття й докази

| ID | Результат |
|---|---|
| N06, H03, IR4-01 | Єдине модальне вікно, клавіші обох режимів, переходи Back, Esc, Tab і Shift+Tab. Звірено з graphShortcuts, ApplicationMenu та поведінкою CP4–7. Help поверх довгого опису, вкладене створення, фокус, виділення й прокрутка. Виправлено передачу Esc з Privacy до Account. |
| H01–02 | Спільне джерело тексту в src/shell/guide.ts. Вхід, Help, Privacy в Account. Порівняно текст до входу та в Account. Версія 26.9 і час старту Vite або збірки UTC. |
| H04 | Підготовлено три сценарії нижче. Відео після CP10. |
| H05, A16–17 | Try demo, Open demo з підказки й Help, прямий URL, дві вкладки, Close demo, Cancel і Replace для порожньої та початкової карти, reload. |
| P01, D01 та суміжні CP4–7 | Перший Place, довга кирилична назва, зникнення підказки, CRUD обох сутностей, Search, Filters, Paths, рух, Undo/Redo, Save, перемикання Layout та Annotation. Перевірки правил графа, копій і позицій у tests/demo.test.ts. |

## Прийняті тексти

### About My Way

My Way is your private space to map the people, places and moments in your life and see how they connect.

Your stories, your memories, your friendships, your dreams. There’s no social feed and no button to share your map. Nobody’s waiting for you to finish.

Pick a little piece of your life and put it on the map. If another memory comes along, follow it. Come back to the first one whenever you feel like it. Or leave it there.

Take your school. Add a few classmates and a story. You remember one teacher’s surname, then another. Suddenly you’re thinking of a classmate you haven’t thought about since you left school. You went to the cinema together once. What was that film called?

As you put the pieces together, you might realise that an ordinary afternoon changed the course of your life. And that a day that felt terribly important at the time hardly mattered at all.

Build 26.9 · [UTC timestamp]

### Privacy

Your account and saved map are stored on the My Way server. Other accounts can’t open your map. Administrators have technical access to stored data. We do not routinely read your personal content. Access is limited to situations where it is necessary to maintain, secure or recover the service.

On a shared device, sign out and use a separate browser profile. Unencrypted Recovery drafts, including positions and Annotation text, can remain in this browser after sign-out. Clearing site data can erase unsaved work.

Export downloads saved data as a private JSON file. Keep it safe. Import sends a file to the server for an empty account. Restore / Replace sends a file for review and, after confirmation, replaces the workspace. It does not merge. Unsaved changes are lost.

Schedule deletion in Account → Danger Zone. Access stops immediately. You have 30 days to cancel. After that your account and workspace are eligible for permanent deletion. Downloads and local copies are yours to remove.

Encrypted backups for disaster recovery can retain older data. Backup protection periods are 7, 30 or 90 days. These are not guaranteed erasure dates.

Demo uses fictional data in memory. Changes disappear when you reload or close the tab.

### Підстави Privacy

- Серверне збереження, межі власника і доступ адміністратора звірено з [авторизацією API](../../stage-24-cp4-5-7-2-api-authorization.md), [цілісністю tenant](../../stage-24-cp4-5-7-4-database-tenant-integrity.md), [правами БД](../../stage-24-cp4-1-4-database-acl.md) та app/core/auth_middleware.py. Обмеження цілей доступу є погодженою політикою. Технічні перевірки не встановлюють фактичної практики адміністраторів.
- Незашифровані локальні дані підтверджують src/react-flow/layoutRecoveryStorage.ts, layoutRecoveryController.ts та [правила акаунта](../../product/authentication-account.md). Експорт, перевірку і заміну звірено з [CP8](cp8-authentication-account-report.md), src/auth/dataImport.ts і dataExport.ts. Строк скасування та окрема процедура очищення містяться у app/routers/auth.py і app/commands/account_deletion.py.
- Шифрування й строки захисту 7/30/90 днів описані в [інструкції оператора](../../stage-24-cp5-operator.md) та [прийманні резервування](../../stage-24-cp5-acceptance.md). Ці дані стосуються задокументованої конфігурації сервісу. Поточний стан production не перевірявся.
- **До публічного запуску** перевірити юридичну достатність Privacy, включно з доступом, очищенням після 30 днів і строками зберігання копій. Не обіцяно точного часу фонового purge, стирання всіх копій, віддаленого очищення браузера чи наскрізного шифрування. Історія засновника відкладена.

## H04 · Короткі сценарії

Після CP10 опубліковані відео можна поставити в Learn після Getting started. Запуск за явною дією. До появи відео пункту немає.

1. **A place to begin · 25 с.** Порожня карта → Add a place → Kino Vezha → Enter → Done → знайти Vezha. Завершити на одному Item, без дати та Connection.
2. **Where did it start? · 35 с.** Знайти First commission → Paths to start → перший маршрут → показати кінопоказ і відкрити The wrong coat. Залишити паузу на прочитання.
3. **Two ways to see it · 40 с.** Save as new layout → Select branch → Convert to manual group → виключити одну картку → Align left → Annotate → Rectangle → Move with items → Undo → Save → показати незмінний оригінал.

## Перевірки другої ітерації

- Пройшли 353/353 frontend-тести, обидві перевірки TypeScript, lint з 10 попередженнями React, production build і перевірка відсутності історій та великої тестової карти в dist. Прямий /demo закритий у стандартній збірці. Перевірки git diff --check і git diff --cached --check пройшли.
- Chrome, 100%, 1440×900 та 1280×720. Оновлений stage26-demo.cjs перевірив англійські тексти, усі переходи двох гілок Paths to start і вибір коротшої у Find path, обидві розкладки, CRUD, заміну карти, Cancel, Save та reload. Запитів до приватного API та доступу до контрольованих сховищ із Demo не виявлено. Виправлено перекриття лінії в Two threads та обрізані картки праворуч у стартовому кадрі.
- Окремий пакет другої ітерації містить 32 знімки та Help-EN.md. Галерея першої ітерації з парами Revision 03 лишається в попередньому пакеті. Повторного прогону з активною сесією, усіх регресій CP4–7 і тестування з людьми у другій ітерації не було. Дані, механізм ізоляції та алгоритми не змінювалися за межами синтетичного прикладу. Відгук Олега зафіксовано в ітерації 3.

## Перевірки першої ітерації та межі висновку

**Автоматизовано.** Chrome на Mac, Playwright, 1440×900 і 1280×720 CSS px, 100%, DPR 1. Усі карти й акаунти синтетичні. Галерея містить 42 PNG у двох розмірах. Відкрити index.html після розпакування архіву PM. Галерея, тимчасові сценарії стенда та матеріали доступу залишаються поза Git. Перевірено відкриття всіх знімків у Chrome на обох розмірах. Окремо перевірено підказку при імітованій відмові window.close та відсутність діагностичних метрик у /demo?layoutDebug=1.

- У `poc/graph-visualization` пройшли `npm test` (353/353), `node_modules/.bin/tsc -b --force`, окремий tsc для tests/browser/stage26.tsx, `npm run lint` (10 попереджень React щодо refs, purity та set-state-in-effect), `npm run build`. Звірено dist, 270 модулів на етапі перетворення, 7 файлів у dist. Немає окремого чанка Demo, маркерів вибраних історій, прикладу Revision 03, fake-indexeddb та тестових адрес. Прямий /demo і відсутність посилань у стандартній збірці перевірено локально через підстановку файлів dist у Chrome з відповіддю 401 для перевірки сесії.
- `tests/browser/stage26-demo.cjs` пройшов на двох розмірах. Виявлення звернень до localStorage, sessionStorage, IndexedDB, BroadcastChannel у Demo, блокування API і зовнішніх запитів. Перевірено зміну обох типів записів, пошук за оновленим описом Connection, фільтр, відкриття маршруту, A16 і A17 з Cancel, Switch layout, Undo видалення Text, повернення стартових координат після Save і reload. Запуск з локальним Vite, MYWAY_TEST_ORIGIN вказує на його origin, MYWAY_PLAYWRIGHT_MODULE на наявний Playwright.
- Окремий прогін на FastAPI з поточного checkout, PostgreSQL 17 у tmpfs, Alembic upgrade head до a26a01e4b901, лише файлова пошта. Два одноразові тестові акаунти активовано за запрошеннями. В одному браузерному контексті на кожному розмірі перевірено Try demo, Open demo з порожньої карти, дві Demo з Help поверх форми з незбереженим Layout, закриття та повторне відкриття. window.opener дорівнює null. Зміни й очищення однієї вкладки не перейшли в другу. У гостьових вкладках не виявлено викликів API або доступу до контрольованих сховищ. До та після звірено відповіді graph і списку layouts, localStorage, записи Recovery в IndexedDB, фокус, виділення й прокрутку опису, фільтр Place, камеру, статус та доступність Undo в особистій карті.
- Пройшли наявні stage26-editor, filters, search, layout, annotations на двох основних розмірах. Для filters і search також 1099/1100. На одному повторі editor при 1280 закінчився час очікування повідомлення про порожній ключ Details, початковий і повторний повні прогони успішні. Причину разового тайм-ауту не встановлено. Прогони виконувалися в ході роботи. Після перенесення перевірки прапорця діагностики у layoutDiagnosticsEnabled повторено frontend, TypeScript, lint і build.
- `git diff --check` та `git diff --cached --check` без зауважень. Індекс порожній. Вхідне ТЗ CP9, наявні ZIP, HTML і матеріали CP7–8 залишено без змін. Без staging, commit, push, deployment і змін production.

**Ще не перевірено.** Спостережень за людьми не було. Приймання Олегом зафіксовано окремо. Інші браузери, фізична клавіатура, IME, читач екрана, довготривале зберігання резервних копій, бойова пошта та повна матриця 113 ID не перевірялися. Серверний набір тестів не повторювався, код backend не змінювався. CP10 не розпочато.
