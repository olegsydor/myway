# Stage 25 · CP6 — покриття функцій і навігації

## PM і Product Owner

**Рекомендація — зберегти Concept C, до реалізації погодити межі змін.** Основні маршрути створення, огляду й групування є. Перенесення поведінки Final буквально створює ризик видалення даних, втрати чернеток і недоступності чинних команд.

**Кількість сценаріїв — 113** · Preserved 11 · Redesigned 48 · Missing 33 · New 14 · Deferred 0 · Removed 0 · Unverified 7.

**Найвищий ризик**

- D07, D12, D15–16. Залишити серверну заборону видалення пов’язаного Item і унікальність за типом. Не сплющувати Details і не перекодовувати старі записи без погодженої відповідності.
- D03, S02, L02–05. Help стирає введення, Search ламається на малій карті, Discard у Final відкочує також дані. Розділити підтвердження форми, серверний Save layout і відновлення.
- A01–17. Зберегти приватний доступ, ліміти, перенесення й контрольоване видалення. Локальна копія Nadia не відновлює акаунт.
- S05–12, G05, L08–12, T03–09. Під загрозою фільтри, повний граф предків, приховані члени груп, default, recovery та точні жести й стилі.

**Запит на рішення CP7.** PO визначає доступність About, Privacy, Help, відео та демо до й після входу (H01–05), пояснення закритої реєстрації, першої дії та двох Save. Погодити, чи потрібні вкладене створення Item, Move closer, групове Arrange та межі Undo. Моя рекомендація — жодного переміщення від створення Connection, за замовчуванням Keep position. Демо тримати окремо від приватної карти.

**Питання здійсненності Stage 26.** Чи можна зберегти чинні контролери блокувань, фокуса й recovery під новими командами? Як прив’язати кроки шляху до ID паралельних Connections і показувати повний підграф без перебору всіх маршрутів? Як гарантувати сумісність типів, JSON та координат після зміни розміру карток? Які операції історії можна безпечно повторити після серверного запису, конфлікту чи зміни Layout? До відповіді залишити серверні контракти й ручне розташування чинними.

## Межі доказів

- Основна копія і Git root обидва `/Users/olehsydor/Projects/myway`, master, HEAD `ee13cfb5625128942aa3ebb968c622330f78049a`. На старті tracked чисті, 26 позицій ?? у git status --short (матеріали Stage 23–25, scripts, tests, ZIP), збережені. [Production acceptance](../../stage-24-production-acceptance.md) фіксує 21.12.2026 RELEASE_SHA `5180368da6cb815d9cc5ca8dda1db9054c25b2af`. Git diff до HEAD за app, alembic, poc порожній. Поточний стан сервера не перевіряв.
- Прочитано AGENTS.md, [Product Identity](../../product/product-identity.md), [ТЗ](cp6-assignment.md), [Stage 23](../../stage-23.md), [ліміти](../../stage-22-layout-limits-addendum.md). Джерело приймання Concept C 23.12.2026 і закриття IR-027/029 — ТЗ, пізніше за формулювання «на приймання» в архіві. Окремих Independent Review №003 і специфікації CP2 не знайшов. Теми IR-018–026, IR-028 перевірено за ТЗ без вигаданого розподілу номерів. Точні формулювання та мапінг потребують звірки з оригіналами.
- `stage-25-cp5/My-Way-CP5-Final.zip` у локальному проєкті My Way, SHA-256 збігся з `02f10b91b24ec1bafe4b13e2822cb9e6aa447622b1c111b854471fbaf6592c94`. Перевірено My-Way-CP5-Final.html, CP5.md, Coverage.md, Verification.md. Попередні макети не використовував як докази.
- **B** — власна перевірка Final у Chrome 159.0.8154.113, Playwright, чисті тимчасові контексти 1280×720, лише вбудовані синтетичні дані. N, введення, Help, Esc і Ctrl+K через UI. Підготовка карт, submitEdge, removeSelected, historyStep і пошук на одному Item через функції сторінки. **V** — лише результати Verification.md авторів. Решта висновків про UI статичні. У poc/graph-visualization виконано Node 24 `node --test tests/*.test.ts`, 302/302 пройшли. React UI наживо, серверні тести, БД, міграції та production не запускалися.
- Два проходи — від applicationMenus, панелей, жестів, Account і контролерів до Final, потім від render, overlay, inspector, notePanel, pointer і keydown до коду. Node → Item, Edge → Connection, Graph → Map, Properties → Details. Layout та Annotation збережено. Назва Main означає меню поточного Layout. Mod = Cmd/Ctrl.
- Один ID — один сценарій або зв’язані команди зі спільним статусом. Preserved — результат представлений, Redesigned — є маршрут зі зміною поведінки, Missing — немає еквівалента, New — додано в Final, Unverified — доказів недостатньо. Для Deferred і Removed немає рішення PO. Навіть Preserved не підтверджує серверний запис. Високий ризик означає втрату даних, доступу чи критичної функції, середній — порушення сценарію, низький — локальну незручність. Остання колонка — пропозиція аудитора для Stage 26. Для New вона діє лише за погодженням PO.

**Ключ доказів.** Відносно `poc/graph-visualization/src/` позначено R = react-flow/ReactFlowGraph.tsx, F = react-flow/, S = shell/, G = shared/, A = auth/. Назви компонентів відповідають .tsx, модулів .ts. FT = poc/graph-visualization/tests/, BT = tests/ від кореня. Праворуч наведено текст дії Final або JS-символ. Риска означає відсутність відповідника у перевірених поверхнях.

## Команди й контекст

|ID|Чинний шлях та доказ|Final|Статус|Ризик|Stage 26 · дія → результат|
|---|---|---|---|---|---|
|N01|Меню · S/menuModel, ApplicationMenu · Alt поза Mac, Tab/Shift+Tab, ←→, ↑↓, Home/End, Enter/Space, Esc|header, dock, pop без моделі меню|Missing|Середній, клавіатура|Пройти вкладене меню → пропуск disabled, Esc повертає фокус|
|N02|Search ↔ Annotations, View → Close side panel, Close, фон overlay · S/ApplicationBar, WorkspacePanel|праворуч Close, Esc, Move, closePane скидає вибір|Redesigned|Середній, контекст|Закрити й відкрити на 1099/1100/1200 px → фокус, прокрутка кожної панелі й уподобання відновлені|
|N03|Graph / Annotation · F/AnnotationControls, R annotationMode|Annotate → Move або Done, інші інструменти доступні|Redesigned|Високий, випадкова зміна|Увійти в Annotation → зняти підсвічування, зберегти hidden, заблокувати CRUD карти й Arrange, вихід без зміни XY|
|N04|View → Reset graph selection · R resetHighlighting + setManualGroup|Move, Esc, Clear selection|Redesigned|Середній, залишковий вибір|Скинути групу або шлях → вибір знято, фільтри, камера і dirty без змін|
|N05|?layoutDebug=1 → View → Export diagnostics… · R exportDiagnostics, F/layoutDiagnostics|—|Missing|Низький, діагностика|Увімкнути прапорець → доступний JSON метрик, без нього команди немає|
|N06|Help → Keyboard shortcuts… · S/shortcutHelp, HelpDialog|Help → Keyboard shortcuts, overlay|Redesigned|Середній, неповна довідка|Відкрити й закрити → команди обох режимів, жести, фокус і введення збережені|
|N07|React Flow Controls → +/−, колесо, drag фону, Space · R 3143–60|Zoom in/out, wheel, drag, zoomAt 2,5–180% проти 5–400%|Redesigned|Середній, деталізація|Колесо біля картки, pan, +/− → опора під курсором, доступне потрібне збільшення, XY сталі|
|N08|Controls → Toggle interactivity лише Graph · R showInteractive|Move закриває панель|Missing|Високий, зсув|Заблокувати й потягнути, розблокувати → без зміни позиції до розблокування|
|N09|— · R Controls|% → Actual size, логотип / Main → Return to first view|New|Низький, орієнтація|Змінити масштаб → % дає 100%, логотип повертає початковий огляд без перестановки|
|N10|Клік Item/Connection → контекстний редактор · R revealContextualEdit|клік → inspector → Edit або Enter, Enter на картці вибирає|Redesigned|Середній, доступність|Вибрати крайній Item мишею й клавіатурою → видно вибір, повну назву та доступ до Edit|
|N11|Картка · F/MyWayNode.css, tooltip через 1 с після hover/focus|draw, onpointerover 1000 мс, mini без імен, mid скорочує|Redesigned|Середній, читабельність|На 610 Items при 720/900 px навести й сфокусувати довгу кириличну назву → через 1 с видно повністю, drag скидає таймер|
|N12|— · R без демо-переходу|Main → Dense area → Previous / Next, From / To|New|Середній, втрата орієнтира|Перебрати 63 вихідні → лічильник циклічний для одного From, обидва кінці доступні, на іншій карті без фіксованого числа|
|N13|Метрики лише при debug · R ReactFlowMetrics|лічильник Items / Connections поза панеллю|New|Низький, неточність|Додати й видалити → підсумки відповідають карті|

## Дані та створення

|ID|Чинний шлях та доказ|Final|Статус|Ризик|Stage 26 · дія → результат|
|---|---|---|---|---|---|
|D01|Create → New Node / N → Add Node · R handleCreateNode|Add item / N → Add item, submitItem|Redesigned|Високий, перший запис|Лише ім’я та типовий тип → один вільний Item без дат, власника й Connection. Порожнє ім’я, ліміт, busy або немає типів → без дубля, зрозуміла причина|
|D02|Create → New Edge / E → Add Edge · R handleCreateEdge|Add connection / E, Item → Add connection, connect|Redesigned|Середній, напрямок|Без вибору → From порожнє, з Мартою → From заповнене, To порожнє. Менше двох Items → пояснити передумову|
|D03|Create → Node / Edge, ←→ Home/End · S/CreatePanelTabs, WorkspacePanel, FT/workspacePanel.test.ts|окремі форми, render перебудовує DOM. B N → Nene → Help → Esc дає порожнє Name|Missing|Високий, чернетка|Перейти в іншу форму, Help, Search, змінити розмір і повернутися → введення лишилось до успіху або явного Cancel|
|D04|Перемикання вкладок дозволяє створити Node окремо · R handleCreateNode, F/NodeSearchSelect|endpoints приймає лише наявні, вкладеної дії немає з обох боків|Unverified|Середній, перерваний зв’язок|PO вирішує щодо створення з To → за згоди повернути новий ID в To, зберегти From, тип і текст, Cancel не створює Connection|
|D05|Source Node / Target Node · F/NodeSearchSelect вибирає ID|From / To → datalist або клік картки, endpoint, resolve|Redesigned|Високий, тезки|Вибрати двох тезок, змінити текст → перевірити ID, невідоме ім’я не створює зв’язку|
|D06|N/E · F/graphShortcuts, без Shift, repeat, IME, полів, modal|keydown KeyN/KeyE, Shift дозволений, B N, V IR-027|Redesigned|Середній, зайвий символ|N/E і Shift+N/E на полотні → порожнє активне поле як D01–02. NEne, Backspace, вставка кирилиці в усіх полях → лише текст, без запуску команд|
|D07|Node і Edge → Add/Remove Property, Key, Value · R propertyRowsToObject, objectToPropertyRows|Details — одне поле в обох формах|Missing|Високий, втрата структури|Додати, змінити, прибрати пару → інші ключі та вкладені значення незмінні після reload/export. Захистити дублікати й порожні ключі, чинний String(value) уже ризикований|
|D08|Node → Save Node · R handleUpdateNode, app/schemas/node.py до 255|Item → Edit → Save changes / Cancel, Name до 180|Redesigned|Високий, обрізання|Відкрити 255 символів, змінити тип і Description → повна назва та XY збережені, Cancel без запису, помилка залишає поля|
|D09|Edge → Save Edge · R handleUpdateEdge|Connection → Edit → From, To, type, Description → Save changes / Cancel|Redesigned|Високий, інші кінці|Змінити кінець і тип → оновлено той самий ID, без руху. Відмова або Cancel → старий запис цілий|
|D10|Create/Update Edge · BT/test_edges_dag.py|submitEdge, walk(b,edge), V|Preserved|Високий, цикл|A→A, C→A при A→B→C, циклічний edit → відмова. Edit опису не враховує власне ребро як конфлікт|
|D11|Повний дублікат · BT/test_edges_crud.py test_update_edge_to_duplicate_returns_409|submitEdge перевіряє пару|Preserved|Високий, дубль|Повторити A→B того ж типу при create/edit → 409, без другого запису|
|D12|Різні типи A→B дозволяє app/models/edge.py uq_edges_user_source_target_type|B submitEdge з іншим типом → These items are already connected|Missing|Високий, втрачений зміст|Створити два типи на парі → різні ID, обидва можна знайти, змінити й видалити окремо|
|D13|Delete Edge / Delete Node без зв’язків · R handleDeleteEdge/Node, F/GraphDeleteDialog|Delete connection / Delete item → Delete, Cancel або Esc|Preserved|Високий, помилкова ціль|Звірити тип і кінці або ім’я → Cancel нічого не змінює, Delete один раз, решта даних цілі|
|D14|Delete / Backspace · R ordinaryDeleteIdentity, FT/graphDeletion.test.ts|keydown item/line, overlay|Redesigned|Високий, випадкове видалення|Один видимий об’єкт → підтвердження з фокусом Cancel, ←→ між діями. Група, поле, hidden, busy → без DELETE. Після збою refresh Retry refresh повторює тільки читання|
|D15|Delete Node з ребрами блокується · BT/test_edges_crud.py test_node_with_edges_cannot_be_deleted|Delete item попереджає й каскадує. B removeSelected 610/649 → 609/646, Undo → 610/649|Redesigned|Високий, каскад|Вхідний, вихідний або прихований зв’язок, зокрема доданий під час діалогу → відмова до окремого видалення всіх ребер, повторна перевірка на сервері|
|D16|Типи з API · app/repositories/node_type.py і edge_type.py STANDARD_ORDER, BT/test_standard_graph_types.py|Item type / Connection type · B types, rels, без міграції|Unverified|Високий, несумісність|Звірити словник нижче з PO → старий export проходить import, edit, restore без втрати кодів, ID зв’язків зіставлено|
|D17|Node типу story · R handleCreateNode, handleUpdateNode|Story у Item type, Description → inspector, V IR-029|Preserved|Високий, текст|Search → Перша плівка, Лавка біля брами, Ще один ключ → весь текст збігається з Edit, 3/2/2 зв’язки доступні через scroll, перший відкривається|
|D18|Без автоматичного руху · R handleCreateEdge|після submitEdge → Move closer / Keep position, closer, V|New|Високий, ручні координати|Порівняти XY до вибору, після Keep, Esc і помилки → без руху. Лише Move closer змінює To в активному Layout, перевірити зайняту область, Undo окремо від Connection|

**Словник D16.** Чинні стандартні person, place, organization, skill, event, project, hobby, story мають однойменні Person, Place, Organization, Skill, Event, Project, Hobby, Story. Pet є дев’ятим у Final, його немає в STANDARD_ORDER. Це не доводить відсутність інших кодів у даних.

Для перевірки з PO можливі відповідники family → Family, works_at → Worked at, lives_in → Lived in, participates_in → Took part in, works_on → Worked on, located_in → Located in, leads_to → Led to. Час та зміст могли змінитися. Для knows, has_skill, pushed, shared немає доведеної взаємно однозначної заміни. Решта Final — Connected to, Met, Introduced me to, Met through, Told me about, Inspired me, Learned, Studied at. Не об’єднувати автоматично навіть схожі типи, зокрема на одній парі.

## Пошук, шляхи та вибір

|ID|Чинний шлях та доказ|Final|Статус|Ризик|Stage 26 · дія → результат|
|---|---|---|---|---|---|
|S01|Search → Search graph → Search / Enter · F/GraphSearchPanel, G/graphSearch|Search map → живий matches/results, All / Items / Connections|Redesigned|Середній, різна видача|Пошук імені, типу, опису, кінця або Details → окремі групи з кількістю й причиною збігу, стабільний порядок за назвою, явний порожній результат. Final додає також зв’язки знайдених Items|
|S02|Порожній запит → немає результатів · F/GraphSearchPanel|Search map або Mod+K → Try a place / Try a person / Explore 63 connections, results бере індекси 0,5,16|Redesigned|Високий, B TypeError на 0 і 1|Відкрити при 0, 1, 16, 17 Items і після видалення → жодних жорстко заданих індексів, підказки лише для наявних даних|
|S03|Точний ID, ключі й вкладені значення Node/Edge · G/graphSearch valueContainsSearch|matches/results тільки пласкі поля|Missing|Високий, неповний пошук|Шукати ID та кириличне значення в масиві → правильний Item і Connection|
|S04|Результати та селектори · F/useSearchResultNavigation, R handleSearchResult|entry → jump / choose, немає керування стрілками списку|Redesigned|Середній, клавіатура|↓ відкриває, ↑↓ лише фокус, Esc до поля, Enter/Space → показати вибір на карті, повернення без втрати запиту|
|S05|Search → Node type / All types · R applyTypeFilters, F/graphTypeOptions|Items фільтрує секцію списку, не тип|Missing|Високий, велика карта|Вибрати використаний тип → лише такі Items і допустимі кінці. All types повертає решту|
|S06|Search → Edge type / All types · R applyTypeFilters|Connections без фільтра типу карти|Missing|Високий, шум|Поєднати два фільтри → ребро видно лише за збігу типу й обох видимих кінців, скидання без зміни XY|
|S07|Navigation → Show free Nodes · R handleShowFreeNodes|Main → Unconnected items або Search map → Show unconnected items → All results|Redesigned|Середній, пропуск|Ізольований, тільки вхідний, тільки вихідний → лише перший у списку та Fit, при нулі повідомлення|
|S08|Search → Start Node / End Node → Find path · G/graphAlgorithms findDirectedPath, R handleHighlightPath|Paths або Connection → Find path, findPath, V|Preserved|Високий, напрямок|Ліра → Виставка у дворі → один найкоротший спрямований маршрут з 5 Items, альтернативи не змішуються|
|S09|Однакові кінці дають нуль кроків, дійсний запит без шляху очищає старий · R handleHighlightPath|findPath відхиляє рівні, при помилці лишає route|Redesigned|Середній, хибний шлях|Після успіху обернути напрямок без шляху → прибрати минулий результат. A→A → один Item без ребер, неповний запит → пояснення|
|S10|На карті підсвічено ID ребер · G/graphAlgorithms reconstructPath|pathRows → компактні нумеровані кроки з типом, focusStep → Show whole path|New|Середній, підміна типу|Вибрати крок паралельного зв’язку → правильний тип за edge ID замість першого E.find, повернути весь шлях без зміни XY|
|S11|Item → Navigation → Paths to start · G/graphAlgorithms findPathsToStart, R handleHighlightPathsToStart|Item → Paths to start, roots DFS лише до 24|Redesigned|Високий, неповні предки|25 різних коренів, спільні предки, окремий корінь → повне об’єднання всіх вхідних гілок і ребер незалежно від списку|
|S12|— · R без переліку маршрутів|Paths to start → First 24 paths, крок, Fit paths|New|Середній, межа|23/24/25 маршрутів → явна ознака наявності решти тільки за потреби, кроки від кореня до вибору, Fit усього підграфа|
|S13|— · S/shortcutHelp|Mod+K поза полем → searchOpen|New|Середній, втрата введення|Виклик з карти → фокус у Search, з модального вікна або редактора → без втрати чернетки|
|G01|Клік Node · R handleNodeClick обидва напрями першого рівня|draw підкреслює child лише вихідних, лінії обох напрямів, inspector → Connections|Redesigned|Високий, непомітний попередник|A→B→C→D, вибрати B → A і C відрізняються від D, видно напрямок і тип, без рекурсивного вибору|
|G02|Edge → кінці й постійний тип · R handleEdgeClick, F/adapter, MyWayEdge|wire → негайний hover, клік або список → тип, From / To, на mid стрілка зникає|Redesigned|Високий, нечитабельні перетини|На щільній ділянці та різних zoom → визначити напрямок і тип без точного наведення, перейти до обох кінців навіть за перекриття карткою|
|G03|Navigation → Select branch · R handleSelectBranch, G/graphAlgorithms findBranchNodeIds|Item → Select branch, walk, V 109|Preserved|Середній, неповна гілка|Вибрати школу фотографії → 109 разом з коренем, усі рівні, спільний нащадок один раз. Без Item або в ручній групі команда недоступна|
|G04|Convert to manual group · R setManualGroup|Selected branch → Convert to manual group|Preserved|Середній, зміна складу|Mod+клік до конвертації → без змін, після → той самий склад можна змінювати|
|G05|Лічильники visible/hidden · R visibleManualCount, FT/manualGroups.test.ts|лише загальна кількість, немає hidden від типів|Missing|Високий, непомітний рух|Приховати члена → показати обидва числа. Рух усієї групи зберігає взаємні відстані також прихованих, після All types звірити XY|
|G06|Mod+клік · R toggleGroupMember|pick(multi)|Preserved|Середній, зайвий член|Додати, прибрати, зняти останнього → точний склад, вихід із групи|
|G07|Shift+drag заміняє, Mod+Shift+drag додає · R handleRectanglePointerUp перетин видимих bounds|pointerup перевіряє центр, може перейти з branch у manual|Redesigned|Середній, інша вибірка|Зачепити край картки після zoom → включити, hidden не захопити. Додавання лишає старих, заміна прибирає, branch блокує рамку|
|G08|Drag члена, стрілки 10 / Shift+стрілки 50 · R groupKeyHandler, FT/manualGroups.test.ts|dragMove, keydown групи й Item|Preserved|Високий, розрив групи|Рухати гілку та manual → одна дельта всім членам, сторонні стоять, у полі стрілки рухають курсор|
|G09|Cancel branch selection / Clear group · R setBranchSelection, setManualGroup|Clear selection, Esc або Move|Redesigned|Середній, скидання контексту|Скасувати кожний вибір → рух більше не груповий, попередні XY збережені|
|G10|— · R fitNodeIds для інших сценаріїв|Fit selection, клік члена → focusStep|New|Низький, орієнтація|Член → Fit selection → у кадрі вся група, склад незмінний|
|G11|Drag Item, autoPanOnNodeDrag · R handleNodesChange|dragMove, abortDrag по Esc, blur чи pointercancel|Redesigned|Високий, зсув|Потягнути до краю → лінії слідують, доступний дальній край, Esc до відпускання відновлює початок, завершення змінює лише активний Layout|

## Layout, Arrange та історія

У L01–12 чинні джерела — F/layoutMenu, LayoutControls, usePersistentLayout і FT/persistentWorkspace.test.ts. У Final керування відкривається через Main → Manage layouts. Позначення XY стосується координат карти, окремо від камери.

|ID|Чинний шлях та доказ|Final|Статус|Ризик|Stage 26 · дія → результат|
|---|---|---|---|---|---|
|L01|Запуск · F/startupLayout, FT/workspaceTitle.test.ts · останній, default, порядок сервера|load(lastSaved), restoreLayout, інакше sample|Redesigned|Високий, інший простір|Увійти після видалення останнього переглянутого → коректний fallback свого акаунта, назва й координати до показу|
|L02|Layout → Save, верхній Save, Mod+S · R commands.save, F/layoutMenu|Unsaved → Save, Main → Save changes, Mod+S, save у localStorage|Redesigned|Високий, хибний Saved|Перше збереження і повторне → сервер приймає XY й Annotation разом, Saved лише після успіху. Clean, busy, gesture, protected → не дублювати запит|
|L03|Save Node / Save Edge окремо від Layout · R handleUpdateNode/Edge, F/graphShortcuts|Save changes форми змінює пам’ять, Mod+S у полі викликає requestSubmit навіть у Paths, верхній save відмовляє відкритій формі|Redesigned|Високий, два Save|Редагувати з dirty Layout → явно підтвердити запис даних, статус Layout незалежний, Mod+S не запускає неочікуваний CRUD|
|L04|Layout → Discard changes тільки активний dirty · F/usePersistentLayout discard|Main → Discard changes → Discard / Cancel, load(lastSaved) всієї карти|Redesigned|Високий, глобальний відкат|Зберегти ім’я, посунути Item й Annotation → Discard скидає лише XY та Annotation активного, Cancel лишає все|
|L05|Layout → Switch layout → Save and switch / Discard and switch / Cancel · F/LayoutControls|клік назви → switchLayout з mark без запиту|Missing|Високий, нечітка межа|Три виходи → відповідно записати перед відкриттям, відкинути локальне, лишитися. Збій завантаження не губить роботу|
|L06|Switch layout на чистому стані · F/usePersistentLayout switchTo|Manage layouts → інша назва, current/restoreLayout|Preserved|Високий, змішування|A↔B → окремі XY, горизонтальні області й Annotation, спільні Items та Connections. Активний не перемикати повторно|
|L07|Save as new layout… → Create layout / Cancel · F/LayoutControls|Layout name → Save as new, duplicate|Redesigned|Високий, перезапис|Скопіювати dirty → незалежна копія з анотаціями, оригінал цілий. Порожнє, дублікат, ліміт або Cancel → без копії|
|L08|Rename layout… → Rename / Cancel · F/LayoutControls|Layout name → Rename, renameLayout до 42|Redesigned|Середній, назва|Перейменувати кирилицею → той самий ID та вміст, конфлікт показати до закриття|
|L09|Layout → Set as default · F/usePersistentLayout setDefault|—|Missing|Високий, запуск|Призначити B → одна позначка default, повтор недоступний, новий профіль браузера відкриває B|
|L10|Delete layout… → Delete layout / Delete and discard changes / Cancel · canDelete|Delete this layout → Delete, deleteLayout відкриває перший, захищено лише останній|Redesigned|Високий, втрата Layout|Вибрати default або останній → видалення недоступне. Для dirty попередити, Cancel у фокусі, після підтвердження відкрити завантажений default, дані цілі|
|L11|Unsaved layout recovery found → Restore / Discard · R restoreRecovery, FT/layoutRecoveryStartup.test.ts, layoutRecoveryV2.test.ts|beforeunload попереджає, немає recovery|Missing|Високий, аварія|Перервати сесію → сумісний IndexedDB draft свого акаунта відновлюється повністю як dirty або видаляється на вибір. Чужий, застарілий чи пошкоджений не застосовується|
|L12|Error → Retry loading layout / Refresh graph · F/LayoutControls, layoutStatus|save catch радить Export з Main, фактично Nadia|Missing|Високий, помилковий успіх|Зірвати read, write і cleanup → видимий Error, повтор відповідної операції, baseline і чернетка цілі, не показувати Saved|
|L13|Камера окремо за scope й Layout · F/layoutViewport, FT/layoutViewport.test.ts|current.view у snapshot, pan не ставить dirty|Redesigned|Середній, орієнтація|Pan без редагування, switch, reload → правильний огляд кожного Layout або Fit, без запису координат іншого|
|L14|Arrange → Grid · R positionNodes 200×100|Arrange → Grid, arrange 300×105|Redesigned|Середній, геометрія|Викликати явно → передбачувана сітка без накладення довгих карток, Discard повертає XY|
|L15|Arrange → Circle · R positionNodes радіус max(250,25n)|Circle, max(230,42n)|Redesigned|Середній, масштаб|Для 1 та 500 → усі на колі, Fit доступний, інші Layouts сталі|
|L16|Arrange → Dagre · R positionNodes multigraph LR|Arrange in layers рахує рівні, без Dagre|Missing|Високий, підміна алгоритму|Викликати Dagre на розгалуженні з двома типами → зліва направо, обидва ребра й усі Items присутні|
|L17|— · R runLayout бере всі nodes|Arrange in layers, Grid/Circle/Layers для selected items|New|Високий, область дії|Явно обрати групу або всю карту → змінюється лише заявлений набір, не запускати під час CRUD, Fit чи входу|
|L18|Arrange → Fit to workspace, React Flow Controls Fit · R fitCamera|Arrange → Fit to workspace, Main → Fit map, кнопка Fit map|Preserved|Середній, втрата орієнтації|Fit при відкритій панелі та з фільтром → видимі Items у кадрі, XY, широкі області й dirty без змін|
|L19|— · R, F/graphShortcuts без загальної історії|Undo / Redo, Mod+Z / Mod+Shift+Z · mark, historyStep, V|New|Високий, зсув|Drag, Arrange, Move closer → окремі кроки розташування. Undo/Redo відновлюють точні XY, нова дія очищає Redo|
|L20|Annotation має Esc поточного жесту · F/useAnnotationWorkspace|mark для newNote, updateNote, drag, removeSelected|New|Високий, втрата оформлення|Створити, змінити, видалити, пройти назад і вперед → геометрія, текст, стиль, порядок та dirty точні, скасований жест не крок|
|L21|CRUD через API · R handleCreateNode, F/graphDeletion|спільний стек знімків до 40, у т.ч. CRUD, switch, Discard і Replace. B Undo каскаду|New|Високий, відродження даних|До рішення PO не переносити глобальний відкат даних. Викликати Undo після Save → звірити baseline, після Discard, switch, Restore або logout не відтворювати чужий стан. Порожні стеки disabled, у полі працює текстовий Undo|

## Анотації

Чинний вхід — Annotation → Annotations, у Final — Annotate → notePanel. Зміни належать одному Layout.

|ID|Чинний шлях та доказ|Final|Статус|Ризик|Stage 26 · дія → результат|
|---|---|---|---|---|---|
|T01|Select → клік або Select shape → Choose a shape · F/AnnotationControls|клік або список усіх notes → focusNote|Redesigned|Середній, дрібна ціль|Вибрати однойменну фігуру зі списку → потрібний ID доступний і при малому zoom, без зміни геометрії|
|T02|Rectangle / Ellipse → drag з preview у будь-який бік · FT/annotationInteraction.test.ts|newNote одразу вставляє в центр|Redesigned|Високий, позиція|Намалювати обидві знизу вгору → правильні межі, надто мала, Esc або pointercancel → без запису|
|T03|Select → Drag behavior → Pan canvas by default / Move annotations by default, Space інвертує · R annotationPan|drag фігури рухає її, фон панорамує|Missing|Високий, випадковий рух|Для обох режимів потягнути зі Space і без → рухається тільки камера або вибрана Annotation, blur скидає Space|
|T04|Select → Alt/Option+клік · F/useAnnotationWorkspace selectAt|немає циклу, доступний список|Missing|Середній, недоступний об’єкт|Накласти дві фігури й текст → послідовно досяжні всі цілі без переміщення|
|T05|Drag, 8 ручок, мінімум 20 · F/annotationInteraction RESIZE_HANDLES|dragMove, одна нижня права, інші мінімуми|Redesigned|Високий, геометрія|Змінити кожний край та кут → протилежна межа стала, широка горизонтальна область, стиль та UUID збережені після reload|
|T06|Select shape → стрілки 10 / Shift+стрілки 50 · R moveSelectedShape|keydown лише для Item і групи|Missing|Середній, точність|Вибрати Ellipse і Rectangle → зсув у координатах карти, Text і введення не зачеплені|
|T07|Фігура → Color, Fill none/light/medium, Border thin/normal/thick · F/AnnotationControls|Color та Opacity без Border|Redesigned|Високий, несумісність|Змінити кожний стиль → round-trip чинних значень зокрема none без втрати рамки, не переводити довільний колір мовчки|
|T08|Name 200, Description 2000 · G/annotations, F/AnnotationLayer, AnnotationTooltip|Name / Description → onchange, Done, annotations скорочує підпис і приховує при ширині ≤92 або висоті ≤25|Redesigned|Середній, орієнтири|Довгі підписи на обох фігурах → читабельні в межах, повні дані після 1 с hover у Select, drag прибирає tooltip, перевищення ліміту пояснити|
|T09|Text → клік, Edit text / подвійний клік, Enter новий рядок, blur commit, Esc cancel · F/AnnotationTextEditor|Text → однорядковий noteName, Done, drag і resize|Redesigned|Високий, текст|Ввести кілька рядків з IME до 2000 знаків → збережені переноси, порожнє або надмірне відхилено, Esc повертає початкове|
|T10|Text → Color, Size small/medium/large · F/AnnotationControls|Color, Description, немає Size|Redesigned|Середній, формат|Перенести Text і змінити колір → розмір і вміст сталі, усі три розміри доступні. Окремо погодити Description для Text|
|T11|F/annotations.css, AnnotationLayer · фігури нижче ліній і карток, Text вище, порядок збережений|draw додає всі notes перед wires і cards|Redesigned|Високий, перекриття|Накласти Text, Item, Connection і Rectangle → текст читається після Save, reload та export, порядок стабільний. Команд зміни шару не знайдено в обох|
|T12|Delete rectangle / ellipse / text, Delete або Backspace → AnnotationDeleteDialog · R requestDelete|Delete → Delete / Cancel, shortcut відсутній|Redesigned|Високий, видалення|Перевірити три види → фокус Cancel, стрілки, Esc без змін, підтвердження лише активного Layout, Discard відновлює|

## Доступ і контроль даних

Базові докази A01–17 — A/AuthGate, A/AccountSettings та A/AccountDialog. У Final Nadia → Account містить лише три локальні дії. Жодного підтвердження безпеки або переносимості через цей профіль немає.

|ID|Чинний шлях та доказ|Final|Статус|Ризик|Stage 26 · дія → результат|
|---|---|---|---|---|---|
|A01|Sign in → Email, Password · BT/test_auth_lifecycle.py|—|Missing|Високий, доступ|Хибні дані → без карти, правильні → лише власні дані. Перевірити A/B, прострочену сесію і повторний вхід|
|A02|Create account → Name, Email, Password · AuthGate register, Stage 24 acceptance B, API закритий|—|Missing|Високий, хибне очікування|За закритої реєстрації → пояснити режим до введення, API не створює акаунт. Не відкривати реєстрацію через редизайн|
|A03|Resend verification → Send email, посилання → Verify email and set password · BT/test_account_provisioning.py|—|Missing|Високий, активація|Запрошення → встановити пароль і увійти, невірне або повторне посилання → без доступу, доступний повтор запиту|
|A04|Forgot password? → Send email → Set password · AuthGate reset-password|—|Missing|Високий, відновлення|Запит → нейтральна відповідь, валідне посилання змінює пароль, прострочене → новий запит|
|A05|Try again при старті, Retry на банері · AuthGate validate|—|Missing|Високий, розрив|Втратити мережу під час роботи → карта не обнуляється, повтор перевіряє сесію, немає фальшивого успіху|
|A06|Account → Account Settings → Profile & Security / Your Data / Danger Zone → Back to workspace · A/AuthContext|Nadia відкриває лише Local prototype|Missing|Високий, керування|Перемкнути вкладки клавіатурою, Back або Esc → фокус повернувся, поля пароля очищені, busy захищає операцію|
|A07|Profile & Security → Plan & Usage · app/services/entitlements.py, BT/test_plan_enforcement.py|—|Missing|Високий, ліміти|Free 300 Items, 15 Annotation на Layout, 3 Layouts. Pro 15 Layouts, інші два без планової межі → перевірити межу й +1, UI та API, існуючий надлишок читабельний, Search та Edge доступні|
|A08|Password → Current / New → Change password and sign out · AuthGate|—|Missing|Високий, безпека|Невірний поточний або новий поза 15–128 → помилка. Успіх → вихід, старі сесії недійсні|
|A09|Session → Sign out, за dirty Save and sign out / Leave without saving / Cancel · AuthGate logout|—|Missing|Високий, чернетка|Перевірити всі виходи → запис до виходу, локальне recovery лише власнику або продовження. Збій Save не маскувати|
|A10|Your Data → Download my data (JSON) · A/dataExport, BT/test_data_export.py|Nadia → Export a copy, exportMap серіалізує локальний snapshot|Redesigned|Високий, хибна резервна копія|Експортувати A → лише серверні дані A, типи, Details, Layouts, XY, Annotation. Перевірити повторним імпортом, пояснити межу незбережених змін|
|A11|Your Data → Import into an empty account → Import data (JSON) · AuthGate importData, BT/test_data_import.py|—|Missing|Високий, перенесення|Валідний файл у порожній → кількості та оновлена карта. Непорожній, пошкоджений, busy чи понад ліміт → причина без часткового запису|
|A12|Restore / Replace workspace → Preview restore · A/dataImport, AuthGate restorePreview|Restore sample map без preview даних|Missing|Високий, знищення|Вибрати файл → ім’я, кількості п’яти сутностей, порушення плану, попередження про dirty, доступні Download current workspace (JSON) і Cancel без мутації|
|A13|Прапорець підтвердження → Replace workspace · AuthGate confirmRestore, BT/test_workspace_restore.py|—|Missing|Високий, незворотність|Без згоди чи eligibility → disabled. Успіх → перенумеровані посилання, інші вкладки оновлено, recovery очищено або попередження. Збій → rollback, інший акаунт цілий|
|A14|Danger Zone → Delete account → Current password → Schedule account deletion / Cancel · BT/test_account_deletion.py|—|Missing|Високий, акаунт|Cancel або хибний пароль → нічого. Успіх → усі сесії закриті, простір заблокований, повідомлено про 30 днів|
|A15|Sign in → Account scheduled for deletion → Cancel account deletion / Back to sign in · AuthGate pendingForm|—|Missing|Високий, втрата доступу|До завершення строку → правильний пароль скасовує планування, Back залишає його, після остаточного видалення немає доступу|
|A16|— · R порожня карта не замінює дані|Nadia → Start with an empty map → Replace / Cancel, resetDemo(true)|New|Високий, стирання|Лише в ізольованому демо → Cancel залишає приклад, Replace дає 0/0, Undo до reload, приватна карта не змінена|
|A17|— · A/dataImport не завантажує приклад|Nadia → Restore sample map → Replace / Cancel, resetDemo(false)|New|Високий, підміна Restore|У демо → підтвердження повертає приклад 610/649, Cancel нічого не робить, відкриття демо не торкається приватного сховища|

## Зворотний прохід і перше знайомство

|ID|Чинний шлях та доказ|Final|Статус|Ризик|Stage 26 · дія → результат|
|---|---|---|---|---|---|
|P01|Create your first node · R focusForm|Start with a person… → Add a person / Add a place / Add an event, Add item для решти|Redesigned|Середній, порожня карта|З 0 Items відкрити кожен варіант → правильний тип, Cancel повертає початок. Додати один Place → зникає підказка, не вимагається Person, Search працює|
|P02|Серійні Add Node / Add Edge · R focusAfterSubmit, docs/stage-23.md|submitItem відкриває Item, submitEdge завершує форму|Missing|Середній, швидке введення|Два записи поспіль → тип лишається, очищено тільки успішну форму, фокус Name / Source, запізніла відповідь не краде фокус у Search|
|P03|Новий Item праворуч, збережені позиції за ID · R previousById, G/persistentLayouts positionSnapshot|submitItem → vacant біля центру й однаковий початковий XY у всіх layouts|Redesigned|Високий, накладання|Додати Item на A, перейти на B з іншою геометрією → перевірити вільне місце в кожному, жодного автоматичного зсуву старих Items або горизонтальних зон|
|H01|До входу A/AuthGate і після S/applicationMenus без About|—|Unverified|Середній, пояснення|CP7 погодити About на вході та в Help → однакове пояснення призначення без вимоги створити акаунт|
|H02|Ті ж поверхні без Privacy|—|Unverified|Високий, довіра|CP7 погодити Privacy до входу й через Account / Help → доступна без сесії, описує дані та керування ними|
|H03|До входу лише дії доступу, після Help → Keyboard shortcuts · S/HelpDialog|Help лише в демо|Unverified|Середній, допомога|CP7 визначити Help до входу для доступу, після — для карти й Account → відкриття та повернення без втрати введення|
|H04|A/AuthGate, S/HelpDialog без відео|—|Unverified|Низький, навчання|CP7 погодити посилання на відео до входу й у Help → запуск за бажанням без передавання вмісту карти|
|H05|A/AuthGate, S/applicationMenus без публічного маршруту демо|автономний файл, Nadia, A16–17|Unverified|Високий, ізоляція|CP7 погодити відкриття демо без входу та з Help → лише синтетичні дані, після повернення приватний стан незмінний|

**Контроль зворотного проходу.** Header і zoom → N06–09, N13, S01–04, S13, L02, L18–21, A06. Main → N09, N12, S07, L01–13, L18. Nadia → A10, A16–17. Dock і порожня карта → N02–03, D01–06, S08–10, L14–18, T01–12, P01–03. Праві панелі та діалоги → D07–18, S01–12, G01–11, L04–10, T01–12. Жести та клавіатура звірені з обробниками, включно з командами поза Help.

**Що залишилось непідтвердженим.** D04 і D16 вимагають рішення щодо вкладеного створення та словників, H01–05 — навігації CP7. Окремо перед реалізацією звірити оригінал IR №003, збіги з CP2, а на інтегрованому Stage 26 повторити UI з API, два акаунти, конфлікти, фізичну українську розкладку, IME, Safari/Firefox, вузьку панель і щільну карту. Це сценарії перевірки, не результати проведеного користувацького тестування. Stage 28 залишається етапом тестування з людьми. Приймання CP6 і нових функцій залишається за Product Owner.
