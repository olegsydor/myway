# My Way · Stage 26 · CP1 — Аудит frontend

24.12.2026 · Висновок для PM і Product Owner · На погодження

**Рекомендую замінити оболонку цілком у чинному React-застосунку, залишивши один екземпляр React Flow і чинних власників стану.** Панелі й рендер карти змінювати по черзі. У `ReactFlowGraph.tsx` вже є межа компонування на рядках 2222–2242. LayoutControls передає стан і дії, ApplicationShell обгортає панель і карту. Цього досить, щоб показати Concept C без другого frontend, нового сховища стану чи сервісу.

**До CP2 технічно готові після погодження.** Перший результат — жива синтетична Map → Кінотеатр «Ліра» → права панель → Close. Основний ризик оболонки — прихована залежність фокуса, виділення і камери від старої панелі. До запису в CP4 треба усунути втрату JSON-типів у Details, звірити словники та забезпечити базову позицію нового Item у всіх Layouts. Ці питання не блокують перегляд CP2.

## База й межі доказів

Основна копія `/Users/olehsydor/Projects/myway`, master, HEAD `50a82482242090c4646bbd0a2f84ce3fe64b7cb9`. Локальний origin/master збігається. Віддалену гілку не опитував, факт push окремо не підтверджено. На початку й після перевірок tracked та індекс чисті, `git diff --check` і `git diff --cached --check` без зауважень. Untracked — історичний stage-25/cp7-states.html та обидва ТЗ stage-26. Не включати їх до коміту автоматично. Запис звіту в основний checkout заблоковано правами середовища. Копія для перенесення має той самий відносний шлях `docs/stages/stage-26/cp1-frontend-audit.md`. Код, прототипи, залежності, БД, production та індекс не змінювалися.

Джерела в HEAD і локально за docs/README.md — docs/product/{product-identity,graph-semantics}.md, docs/design/brand/v1.1, Stage 25 closure, cp7-final-design §§1–9 з IR4, cp6-decisions, cp6-coverage, independent-review-004 та звіти ревізій 01–03. Пізніше закриття замінює попередній статус у звіті 03. SHA-256 cp7-revision-03.html на диску й у Git однаковий і відповідає ТЗ — `f9623698145e783289cb46160f70e9df3515b5bcb8f3459275269443f1c5b9a5`. Вбудований logo побайтово збігається з svg/my-way.svg.

**Візуальна перевірка відкрита.** Ізольований Chrome завершився SIGABRT, браузерний інструмент заборонив file://. Карту та форми оглянуто за локальними HTML/CSS і функціями draw, pick, form, endpoints, factsForm, readFacts, render. Видно праву панель, окремі From/To з підказками, пари Key/Value й перевірку ключів. Фактичний вигляд, фокус, переповнення і поведінку в браузері тут не засвідчую. Потрібен живий огляд еталона при порівнянні CP2.

## Архітектурний вибір

| Критерій | Заміна окремих частин старого UI | Нова оболонка на спільній логіці |
|---|---|---|
| Перше порівняння | Швидко видно окрему кнопку, але меню й стара сітка заважають оцінити всю композицію до заміни кількох поверхонь | Весь старт і вибір можна оцінити у CP2 |
| Дублювання | Тимчасово два шляхи виклику команд, конкурують стилі й правила фокуса | Один набір команд, заміна JSX у тому самому дереві |
| React Flow і ризик | Менші локальні зміни, повторні зміни доступної площі й фокуса | Стабільний батьківський компонент, refs та hooks. Суттєвий мінус — одночасна зміна всіх точок входу в меню й панелі, більша зона регресії першого кроку |
| Повернення | Можна відкотити окремий компонент, але отримати змішаний UI | Повертати узгоджений набір змін оболонки одним Git-кроком після окремого коміту CP2. Для перегляду є архів нижче |

Залишити LayoutControls і обробники в ReactFlowGraph. Передавати вниз команди, стан і вибраний ID. Відкрита панель не змінює key карти. Старі форми тимчасово залишаються доступними через нові точки входу. Не підтримувати другий набір слухачів клавіш. Виносити код форми, пошуку й історії за потребою відповідного CP.

## Реальні залежності та регресії

Шляхи від `poc/graph-visualization/src/`. R = react-flow/ReactFlowGraph.tsx, F = react-flow/, S = shell/, G = shared/. Серверні шляхи від Git root.

| Сценарій і власник | Що залишити | Що відокремити й перевірити |
|---|---|---|
| main.tsx → App.tsx → auth/AuthGate.validate → WorkspaceApp.loadInitialGraph / refreshGraph | AuthGate володіє сесією, user.id + generation перемонтовують workspace. G/api.fetchGraph → /api/graph через auth/http.request. WorkspaceApp володіє GraphResponse | Узгодити loading/error і Suspense із новою оболонкою. При A→B, 401, повторі завантаження та запізнілій відповіді жодного кадру старої карти |
| R:279–325, 1963–2030, 3110. useNodesState/useEdgesState, instanceRef, G/types → F/adapter.toReactFlowElements | Зберегти originalId, n-/e-, обробники руху, F/MyWayNode і MyWayEdge як точки рендера. F/useLayoutViewport → LayoutViewportCoordinator, workspacePreferences у localStorage | Відділити геометрію від стилю width 140 та фіксованих портів. Після camera.ready перевірити Fit, wheel, Space, lock, hover/focus 1 с і скасування при drag, кирилицю, паралельні лінії, повернення камери |
| R:1296–1310, 1886–1909, 2222+. S/useWorkspacePanel, WorkspacePanel, ApplicationMenu, menuModel, F/workspaceCommands, useGraphShortcuts | Зберегти guards, invoker, незалежний scroll і focusAfterSubmit. Панель пам’ятає налаштування локально | Замінити revealContextualEdit → Search окремим Details. Перевірити DOM-селектори firstControl, Esc, Tab, F2, N/E, Mod+S, Delete, IME, Help, діалоги та 1099/1100/1200 px |
| R:948–990, handleCreate/UpdateNode/Edge, F/NodeSearchSelect, graphDeletion.createGraphDeletionController | R тримає поля й pending. G/api → /api/node-types, /edge-types, /nodes, /edges під /api. app/routers/{nodes,edges}.py перевіряють власника й типи, сервер остаточно вирішує конфлікти | Винести чернетки з JSX і зв’язати з ID. Після успіху Name або To у фокусі, зберегти From і тип (зараз R:2157 очищає From, перший контроль — Source). Два записи поспіль, вкладений Item, Story, помилка, успішний POST зі збоєм refresh, цикл, петля, дубль, різні типи, заборона каскаду |
| F/GraphSearchPanel і useSearchResultNavigation, G/graphSearch.searchGraph, R.applyTypeFilters, handleSearchResult, handleShowFreeNodes, handleHighlightPath(sToStart) | Пошук у пам’яті по повному GraphResponse. G/graphAlgorithms.findDirectedPath, findPathsToStart, findUnconnectedNodeIds. R володіє фільтрами, кінцями та виділенням | Відділити список від проєкції видимості. Крок за edge ID, окремий повний обхід предків плюс обмежений список. 0/1 Item, тезки, вкладені Details, 23/24/25 маршрутів, попередження лише з 25-го, Back відновлює фільтри |
| F/usePersistentLayout, startupLayout, G/persistentLayouts.workspaceSnapshot / restoreWorkspace, G/layoutApi | Hook володіє active, saved і phase, R — робочими XY та annotations. /api/layouts, PUT /{id}/workspace. F/layoutRecoveryController → Queue / Storage (IndexedDB), layoutRecoveryScope за user_id, камера за Layout | Лишити Save, discard, switchLayout та бар’єр startup незалежними від панелі. Last/default, Save as new, rename/delete, відмова Save A або читання B, застаріла recovery, повтор, профіль A/B. Не записувати камеру як dirty |
| R.handleSelectBranch, handleRectanglePointer*, handleNodesChange, positionNodes, runLayout, G/manualGroups, graphAlgorithms.findBranchNodeIds | R володіє branch/manual, видимим і прихованим складом. Grid, Circle, Dagre можна використати після врахування розмірів | Відділити розрахунок від застосування. Select branch → manual, Shift/Mod, drag і стрілки з прихованими, Fit selection, Align/Distribute, Row/Column, Entire map з Cancel. Перевірити незмінність сторонніх XY |
| R.annotations → F/useAnnotationWorkspace, AnnotationLayer, AnnotationControls, annotationInteraction, G/annotations.annotationSnapshot | Жести й редактор у hook, дані в активному Layout. Спільний Save і recovery | Відділити інструменти від шару. Rectangle/Ellipse позаду, Text попереду, Alt, Space, resize, Esc, Unicode, порядок, metadata, reload і відновлення |
| auth/AuthGate, AccountDialog, AccountSettings, workspaceLifecycle.workspaceExit, dataExport.downloadDataExport, dataImport.importDataFile / previewRestore / restoreWorkspace | auth/http, /api/auth, /api/import, /api/restore/preview і /api/restore?confirmed=true, app/routers/data_{export,import}.py, repositories/data_import.py. AuthGate.reloadRestoredWorkspace та сповіщення вкладок | Окремий UI без зміни сесії. Закрита реєстрація до введення (сервер уже має registration_enabled), ліміти, reset, dirty sign out, видалення/скасування, export лише підтвердженого, empty Main initial/default, 64 MiB і +1, повтор preview при зміні файла, згода, rollback, нові ID й очищення recovery. Без Merge |

## Контракти, що визначають порядок робіт

1. **Details, CP4.** Запустив обидві функції з R:206–221 із синтетичним об’єктом у пам’яті. Результат для `false, null, 42, [1,2], {x:3}` — рядки `"false", "null", "42", "1,2", "[object Object]"`. R:1181/1218 та 1521/2190 застосовують їх і при редагуванні сусіднього поля. Порожній ключ відкидається, дубль перезаписується. Обидва PATCH використовують exclude_unset, схеми node/edge приймають dict[str, Any]. Передавати лише змінені поля. Коли змінено Details, копіювати початкові attributes і застосовувати явні правки, включно з видаленням, надсилати повний properties. Зберігати тип простих значень, нові за замовчуванням текстові, складні через валідований JSON. Блокувати порожні й повторні ключі. Новий API для цього не потрібен. До приймання обох форм звірити точну рівність після PATCH → reload → /api/export → import → restore.
2. **Типи, D16.** GraphResponse повертає код, запис потребує ID. app/repositories/{node_type,edge_type}.py сортують 8/11 стандартних кодів, повертають також інші. Це не інвентар БД. На Create показувати лише погоджені 9/15 за перевіреним зіставленням із довідником, Connected to за замовчуванням. На Edit показати стару назву й код як поточне значення, пропустити незмінний type_id у PATCH. У пошуку лишити вживані коди через F/graphTypeOptions. Не зіставляти автоматично works_at, knows, pushed, shared. До CP4 звірити коди без приватних записів, погодити відповідники, за потреби додати відсутні записи довідника, зокрема Pet. resolve_types відхиляє невідомі коди імпорту. Не видаляти старі коди й не зливати типи на одній парі. Нових endpoint не потрібно.
3. **IR4-02, частина CP6 потрібна в CP4.** R:1976–2026 додає праворуч лише в поточному наборі, перший запуск застосовує автоматичну розкладку. app/repositories/node.create_node комітить Item без LayoutNodePosition. При відсутності ID usePersistentLayout.discard → restoreWorkspace бере fallback Dagre. Збереження всіх Layouts клієнтом може підтвердити зайві рухи або виконатись частково. Рекомендую в тій самій транзакції створення додати базову позицію в кожний Layout власника з урахуванням розмірів і крайніх правих меж. Для першого — стабільний центр сцени, камера показує його. Для dirty активного врахувати також робочі межі, не зберігати інші XY. Звірити отриману базу за ID, накласти попередні незбережені зміни. Окремо перевірити порожній workspace без Layout. Спочатку узгодити геометрію CP3, потім визначити, чи потрібна підказка координат у POST. Перевірити A dirty + B → Create → Discard → switch → reload. Без руху старих Items.
4. **L12, CP6.** G/layoutApi.saveLayout передає positions і annotations. app/repositories/layout.replace_workspace серіалізує записи за власником і звіряє склад ID, але не очікувану версію. Дві вкладки з однаковими ID можуть перезаписати новіші XY. Для гарантії §5 потрібна умовна перевірка на сервері під тим самим блокуванням, наприклад за наявним updated_at із точним збереженням серверного рядка. На конфлікт зберегти чернетку, запропонувати копію або перечитування. Перевірити дві вкладки. Потребу зміни схеми не встановлено.
5. **Історія.** У CP4 передбачити окрему дію Move closer для підтверджених кінців при створенні й редагуванні. Якщо D18 приймається вже в CP4, перенести сюди мінімальний механізм одного завершеного руху та Undo/Redo. Інакше залишити D18 відкритим до CP6. Автоматичного руху немає. У CP6 тримати три завершені кроки активного Layout лише для XY та Annotations, група — один крок. Dirty за порівнянням з базою. Нульовий жест, фільтр, камера й CRUD не стають кроками. Нова дія очищає Redo. Після успішного Save, Discard, switch, recovery, Replace, виходу, reload очистити обидва стеки. При відмові зберегти. При зміні складу ID пропоную очищення. Тест §5 — нове ім’я, X 0→10→20→30→40, три Undo до 10, Redo до 40, Discard до 0 зі збереженим ім’ям.

## Розподіл перевірок

Пораховано 113 унікальних ID у першій колонці cp6-coverage.md. Нижче основний CP доказу, суміжні перевірки повторюються. Це план, жодному ID не присвоєно PASS.

| CP | ID | Кількість і залежність |
|---|---|---|
| 2 | N01–02, N04–05, N13 | 5 · оболонка, діагностика, підсумки, індикація IR4-03 |
| 3 | N07–12, G01–02, G11 | 9 · камера, Dense area, рух і IR4-06 |
| 4 | D01–17, P01–03 | 20 · IR4-01 чернетки, Resume draft, Esc спершу список, Keep editing / Discard draft. IR4-02 розміщення, IR4-03 пояснення запису для всіх Layouts |
| 5 | S01–13 | 13 · повернення в чернетку й перевірка пошуку на 0/1 |
| 6 | D18, G03–10, L01–21 | 30 · завершити IR4-02/03. IR4-04 попередження Align з Row/Column. IR4-05 підтвердження всіх разом із прихованими та Cancel |
| 7 | N03, T01–12 | 13 · повторити історію, recovery, жести й читабельність |
| 8 | A01–17 | 17 · повторити P01, ізоляцію A/B, обмін файлами й окремий приклад |
| 9 | N06, H01–05 | 6 · IR4-01 після Help повернути поле, курсор і scroll. Місце для відео, окремі демонстрації за §2 відкладені |
| 10–11 | Повторна звірка тих самих 113 і шести IR | Одна матриця. Чинна функція → новий маршрут і вимога → доказ. Винятки лише за рішенням Олега. Незалежний огляд, окреме приймання й рішення про реліз |

## Перевірки та попередній UI

Виконано в poc/graph-visualization із наявними node_modules. У shell першим був Node 16.17.0, для перевірок вибрано встановлений Node 24.19.0.

```sh
export PATH=/usr/local/opt/node@24/bin:$PATH
npm test
node_modules/.bin/tsc --noEmit -p tsconfig.app.json
node_modules/.bin/tsc --noEmit -p tsconfig.node.json
npm run lint
```

302/302, без пропусків, попередження про застарілий react-test-renderer. Обидва tsc exit 0. Lint exit 0, 14 попереджень у ReactFlowGraph і usePersistentLayout щодо refs, purity, set-state-in-effect, залежностей hooks. Зафіксовано до редизайну. Збірку з записом dist і tsbuildinfo не запускав. Browser E2E stage19/23 потребують окремого тестового середовища, backend та реальні записи не перевірялися.

**Локальний перегляд старої версії після CP1.** Перевірено `git archive 50a8248:poc/graph-visualization | tar -tf -` і присутність package.json та lock. Нижче сценарій запуску **не виконано**. Лише тимчасовий архів frontend, без git worktree. Вільний порт 5173 узгоджується з типовим public_origin. Якщо зайнятий, зупинити власний dev-процес перед порівнянням або обрати інший уже дозволений origin. Не підключати невідомий localhost:8000.

```sh
cd /Users/olehsydor/Projects/myway
export PATH=/usr/local/opt/node@24/bin:$PATH
(
  set -eo pipefail
  tmpdir=$(mktemp -d)
  git archive 50a8248:poc/graph-visualization | tar -xf - -C "$tmpdir"
  cd "$tmpdir"
  npm ci --offline
  MYWAY_API_TARGET=http://127.0.0.1:1 npm run dev -- --host localhost --port 5173 --strictPort
)
```

Відкрити `http://localhost:5173/tests/browser/stage18.html` в окремому чистому профілі. Це стара синтетична карта для звірки поведінки, інший набір даних. За браку кешу потрібен звичайний npm ci тільки в тимчасовому каталозі. Для повного старого UI на / потрібен окремо перевірений локальний синтетичний API з відповідним origin замість заблокованої цілі. Перед перемиканням закрити вкладку та зупинити процес. Відрізняти профілі навіть при різних портах, бо cookies можуть бути спільними. Не переносити localStorage, IndexedDB або recovery між версіями, не чистити робочий профіль. Не допускати двох авторів однієї карти.

## План CP2 після погодження

**Файли.** У S/ApplicationShell.tsx, ApplicationBar.tsx, applicationMenus.ts, WorkspacePanel.tsx, useWorkspacePanel.ts, shell.css, calmCanvas.css та App.css змінити компонування й стилі. Підключити знак 05 із docs/design/brand/v1.1/svg/my-way.svg як локальний ресурс збірки, favicon MW через index.html. В R змінити тільки компонування, відкриття Details та передачу команд. У App.tsx узгодити стани завантаження. Перевикористати ApplicationMenu, LayoutControls, useWorkspaceCommands. Зберегти старі дії доступними, нові ще не реалізовані дії не видавати за робочі. Без переписування auth, API, recovery, алгоритмів та редакторів.

**Тестова карта.** За зразком tests/browser/stage18.html і stage18.tsx підготувати tests/browser/stage26.html та stage26.tsx без службової смуги. Монтувати той самий ReactFlowGraph з потрібним синтетичним контекстом акаунта. Запити до словників і Layout обробляти в пам’яті вкладки, невідомі запити відхиляти без виходу до API. Окремий scope і чистий профіль. Реальний Free має межу 300 Items у app/services/entitlements.py. Не змінювати ліміти й не імпортувати демо-JSON як export.

- Лише для тесту прочитати JSON-літерал рядка 109 еталона як дані без виконання скриптів. Перевірено 610 N, 649 E, 649 унікальних пар, топологічний обхід охопив 610, з індексу 16 виходять 63. Додати meta.nodes_count/edges_count і синтетичний user_id. N[i] = [label,type,cx,cy,w,description?,facts?] → id=i+1, org → organization, решта за кодами. Через factsOf перетворити «First met · September 2008» на attributes. E[q] = [from,to,label,description?,facts?] → id=q+1, source/target +1. Зберегти точні назви через тестовий довідник rels. Не ототожнювати його з серверними кодами.
- Main — positions за node_id. N задає центр, React Flow за замовчуванням лівий верхній кут. Використати x=cx−width/2, y=cy−height/2 у світових одиницях. Для CP2 компенсувати фактичні габарити старих карток лише у тесті. Для CP3 брати w та базову висоту 50, на інших масштабах зберігати центр при зміні видимої рамки. Не переписувати збережені позиції користувачів. Без Fit після завантаження.
- Відтворити всі 8 notes із рядків 172–174 (п’ять смуг, дві інші Rectangle й Ellipse). x/y уже задають кут. Стабільні UUID, shape → kind, w/h → width/height, name, description, порядок. Конвертувати в дозволені токени кольору, fill medium, border thin. Зафіксувати розбіжність — 23% і довільні hex у HTML проти 22% і шести кольорів у F/annotationStyles. Для точного тестового порівняння зберегти вихідні стилі окремо від DTO. Реальний спільний вигляд узгодити в CP3, жести та запис у CP7.
- Камера dimensions/home — s=width/1440, H=height/s для обох розмірів, z=min(1,(H−205)/665). Для карти на всю площу viewport = s × (720−715z, (H−12)/2−440z, z). На 1440×900 це (5,4,1), на 1280×720 приблизно (61.79, -1.16, 0.80869). Відняти фактичний CSS-зсув контейнера карти від перших двох координат. Передати через writeViewport до монтування для потрібного scope й Layout. Якщо вже є зовнішній scale, не застосовувати його вдруге. Орієнтир «Ліра» на великому екрані — центр (355,197). Зіставляти екранні центри, а не лише значення zoom.
- Helvetica Neue → Arial → sans-serif залежить від системи. Звіряти на одному Mac після document.fonts.ready. У прототипі inline SVG, I містить 26 ключів, додаткові піктограми перевірити за ico та розміткою. Не вважати favicon набором іконок. Звіряти viewBox, товщину й розміри.

**Перевірка.** Повторити чотири команди вище, додати тести до workspacePanel.test.ts, applicationMenu.test.ts і workspaceCommands.test.ts за зміненою поведінкою. Для нового тестового входу заплановано `MYWAY_API_TARGET=http://127.0.0.1:1 npm run dev -- --host localhost --port 5174 --strictPort` → /tests/browser/stage26.html. Перевірити git diff --check, окремо переглянути untracked. Команда запуску CP2 ще не виконувалась.

**Приймання.** Chrome на Mac, 100%, viewport 1440×900 і 1280×720 CSS px, однаковий DPR, нульові фільтри, одна камера. Після шрифтів, camera.ready і завершення переходів зняти пари Revision 03 / застосунок для старту, вибору «Ліра» та Close в кожному розмірі. Повторити клавіатурою. Окремо перевірити ✓ Saved → рух → Layout unsaved + Save. Порівняти знак, компактний Main, центр Search map, нижню панель з головною Add item, праву панель (360 із 1440, верх 76 у координатах макета), відступи, кольори, фокус і відсутність перекриття. Close повертає фокус і початковий огляд без зміни XY. Показати Олегу пари й перелік видимих відмінностей із причинами. Повторювати старт після змін спільних компонентів.

**Межа CP3.** F/adapter.ts, MyWayNode.tsx/.css, MyWayEdge.tsx/.css, graphAppearance.ts, AnnotationLayer.tsx та useLayoutViewport.ts — остаточні форми карток, лінії, порти, вибір, hover, шари, тимчасове панорамування із зазором 24 px та повернення, масштабування. Повторити приймання всієї карти й відкритої панелі, перевірити пороги 29/68% та 70%, мінімум 12 екранних px або маркер. На малому viewport 12.5 × 8/9 ≈ 11.1 px, тому буквальне масштабування HTML не задовольняє IR4-06.

**Рішення на погодження** — одна нова оболонка у чинному дереві React зі спільною логікою. CP2 не розпочато. Перехід із CP2 до CP3 лише після явного візуального приймання Олегом.
