# My Way — Stage 23: Create & Search Workspace Flow

Технічне завдання<br>
Baseline: `e00e27e` — `Unify deletion dialog keyboard navigation`<br>
Дата: 23 листопада 2026

## 1. Мета

Розділити дві різні задачі, які зараз одночасно знаходяться в панелі `Tools`:

- створення Node та Edge;
- пошук, фільтрація і навігація графом.

Нова організація повинна зробити призначення кожного входу очевидним, але не погіршити швидке серійне наповнення графа. Create і Search використовують одну фізичну ліву панель, проте ніколи не показуються одним довгим екраном одночасно.

Stage 23 є UI/UX та frontend-architecture етапом. Запланований Billing and Public Launch Infrastructure переноситься на Stage 24.

## 2. Виявлений стан baseline

На `e00e27e`:

- `ToolsPanel` містить Create Node, Create Edge, Search, type filters, path/navigation controls, manual-group controls та contextual edit forms;
- на широкому viewport панель docked, на вузькому — overlay;
- збережена preference визначає open/closed, а перший desktop visit відкриває панель автоматично;
- `Create → New Node`, `Create → New Edge`, shortcuts `N` і `E` відкривають панель, scroll до форми та focus першого control;
- після успішного створення панель уже залишається відкритою;
- Node Type та Edge Type уже зберігаються між submit;
- після Node creation очищаються Name, Description і Properties;
- після Edge creation очищаються Source, Target, Description і Properties;
- після успішного submit focus не повертається до першого поля наступного запису;
- create feedback відображається внизу Search/navigation блоку, далеко від активної форми;
- закриття панелі не unmount-ить children, тому form/search state уже може зберігатися;
- `ToolsPanel` має лише один спільний scroll position;
- у Annotation mode ця сама панель містить annotation tools;
- Stage 22 node entitlement уже вимикає Node creation через спільний command state.

Stage 23 повинен перевикористати ці надійні механізми, а не переписувати CRUD або search algorithms.

## 3. Межі етапу

### Включаємо

- заміну змішаного `Tools` entry point на окремі Create і Search flows;
- одну спільну side panel із явним active view;
- Create Node / Create Edge subviews;
- Search & Navigate view;
- Annotation view для чинних annotation controls;
- серійне створення без повторного відкриття меню;
- керування focus після submit і при перемиканні views;
- збереження незавершених Create/Search states;
- окремі scroll positions для views;
- адаптивність, keyboard navigation та accessibility;
- міграцію локальної UI preference;
- frontend unit/integration tests і ручне приймання.

### Не включаємо

- backend, PostgreSQL або Alembic changes;
- зміни API-контрактів;
- bulk create/import UI;
- автоматичне перенесення попереднього Edge target у наступний source;
- нові Node/Edge fields;
- нові search algorithms або search syntax;
- редизайн Node/Edge edit workflow;
- нові shortcuts;
- зміни Stage 22 entitlement rules;
- зміни graph, layouts, annotations, local recovery або data portability behavior;
- Billing, checkout або subscription UI.

## 4. Інформаційна архітектура

### 4.1. Application bar

У Graph mode:

- чинне меню `Create` зберігається;
- `Create → New Node` відкриває Create panel у Node subview;
- `Create → New Edge` відкриває Create panel у Edge subview;
- shortcuts `N` і `E` виконують ті самі команди;
- кнопка `Tools` замінюється на кнопку `Search`;
- `Search` відкриває або активує `Search & Navigate` view.

Поведінка кнопки `Search`:

- closed panel → відкрити Search & Navigate;
- open Create panel → переключити на Search & Navigate;
- open Search & Navigate → закрити panel;
- не змінювати graph selection або query при закритті.

У Annotation mode кнопка в тому самому місці має label `Annotations` і відкриває/закриває Annotation view. Перехід `Graph → Annotation` автоматично відкриває Annotation view, оскільки annotation tools є необхідною частиною цього режиму.

Меню `View` більше не використовує формулювання `Show/Hide tools panel`. Воно отримує контекстний пункт:

- Graph mode, panel closed: `Open Search panel`;
- будь-який open view: `Close side panel`;
- Annotation mode, panel closed: `Open Annotation panel`.

### 4.2. Спільна фізична панель

Перейменувати presentation abstraction із `ToolsPanel` на нейтральну `WorkspacePanel` або `SidePanel`. Назва компонента не є користувацьким label.

Panel views:

```text
create-node
create-edge
search
annotations
```

У Graph mode останній graph view (`create-node`, `create-edge` або `search`) зберігається при тимчасовому переході в Annotation mode та відновлюється після повернення в Graph.

Усі view bodies залишаються mounted і перемикаються через `hidden`. Це потрібно для збереження React state, drafts, search results та selection state.

### 4.3. Заголовок панелі

Panel header відображається і в docked, і в overlay presentation.

| View | Заголовок |
| --- | --- |
| `create-node` | Create Node |
| `create-edge` | Create Edge |
| `search` | Search & Navigate |
| `annotations` | Annotations |

Header містить доступну кнопку `Close`. У Create views під заголовком розташовується компактний tablist:

```text
[ Node ] [ Edge ]
```

Tabs перемикають view без очищення жодної форми.

## 5. State model

Рекомендований controller state:

```ts
type GraphPanelView = "create-node" | "create-edge" | "search";
type PanelView = GraphPanelView | "annotations";

interface WorkspacePanelState {
  open: boolean;
  view: PanelView;
  lastGraphView: GraphPanelView;
}
```

Controller повинен надавати семантичні actions, а не загальний `toggle`:

```text
openCreateNode(invoker?)
openCreateEdge(invoker?)
openSearch(invoker?)
openAnnotations(invoker?)
close()
restoreGraphView()
```

Це не дозволить ApplicationBar, shortcuts і menus реалізувати різні transition rules.

### 5.1. State transitions

| Поточний стан | Action | Результат |
| --- | --- | --- |
| closed Graph | Search | open `search` |
| open `search` | Search | close panel |
| open Create | Search | open `search` |
| будь-який Graph view | N | open `create-node`, focus Name |
| будь-який Graph view | E | open `create-edge`, focus Source |
| Create Node | Edge tab | open `create-edge`, preserve Node draft |
| Create Edge | Node tab | open `create-node`, preserve Edge draft |
| Graph → Annotation | mode switch | open `annotations`, remember graph view/open preference |
| Annotation → Graph | mode switch | restore last graph view та graph open preference |
| будь-який open view | Close/backdrop | close without clearing state |

## 6. Create session

### 6.1. Загальне правило

Create panel є довготривалою session для багаторазового введення. Успішний submit не закриває panel, не змінює active Create subview і не змушує користувача повторно відкривати верхнє меню.

### 6.2. Node creation

Після успішного `Add Node`:

- Node Type залишається вибраним;
- Name очищається;
- Description очищається;
- Properties очищаються;
- panel залишається у `create-node`;
- success feedback показується біля Node form;
- після завершення graph refresh focus повертається в `Name`;
- користувач може одразу вводити наступну ноду.

Якщо backend повернув validation, entitlement або network error:

- усі введені поля зберігаються;
- panel і view не змінюються;
- error показується біля Node form через accessible live region;
- для локальної validation focus переходить у перше некоректне поле;
- Stage 22 limit response оновлює plan usage і вимикає submit як зараз.

### 6.3. Edge creation

Після успішного `Add Edge`:

- Edge Type залишається вибраним;
- Source очищається;
- Target очищається;
- Description очищається;
- Properties очищаються;
- panel залишається у `create-edge`;
- success feedback показується біля Edge form;
- focus повертається в Source Node search control.

Не переносити автоматично попередній Target у Source і не зберігати Source між submits у цьому етапі.

При помилці поля зберігаються, а local validation фокусує перший invalid control.

### 6.4. Повторне використання наявної логіки

Не дублювати Node/Edge forms. Чинні handlers і controlled state залишаються джерелом істини. Потрібно лише:

- рознести existing forms у views;
- додати post-success focus request;
- перенести feedback до відповідної форми;
- зберегти Type state, як уже реалізовано.

## 7. Search & Navigate view

До `Search & Navigate` переходять без функціональних змін:

- `GraphSearchPanel`;
- Node type filter;
- Edge type filter;
- From/To path search;
- Select branch;
- manual group information/actions;
- Convert to manual group;
- Cancel branch selection;
- Paths to start;
- Show free Nodes;
- чинні contextual Node/Edge edit forms.

Edit workflow у Stage 23 не перепроєктовується. Він залишається contextual частиною graph exploration/selection flow. Його API, confirmation dialogs і CRUD behavior не змінюються.

Під час переходу Search → Create → Search зберігаються:

- query;
- submitted query;
- open results;
- filters;
- path endpoints;
- graph/manual selections;
- contextual edit state;
- scroll position Search view.

Вибір search result продовжує виділяти та fit-ити відповідні graph elements за чинною логікою.

## 8. Annotation mode

Annotation controls не змішуються з Graph Create/Search views.

При вході в Annotation mode:

- відкривається `annotations` view;
- зберігаються selected annotation, tool, draft/editor і accepted workspace snapshot;
- Graph Create/Search states залишаються mounted і незмінними;
- Create commands залишаються disabled, як зараз;
- Graph search не стає доступним усередині Annotation mode.

Закриття/відкриття Annotation panel не змінює annotation selection, tool або dirty state.

## 9. Scroll, persistence та lifecycle

### 9.1. Окремий scroll для views

Замість одного `scrollTop` panel зберігає окрему позицію для кожного view:

```text
create-node
create-edge
search
annotations
```

При поверненні у view відновлюється його scroll position після render/layout без visible jump.

Після успішного Create focus першого поля має пріоритет над відновленням старого scroll: поле повинно бути видиме через `scrollIntoView({ block: "nearest" })`.

### 9.2. UI preference

Запровадити versioned key, наприклад:

```text
myway:workspace-panel:v2
```

Зберігати лише presentation preference, а не form/search data:

```json
{"open":true,"graphView":"search"}
```

Міграція з `myway:tools-panel:v1`:

- `open` → `{open:true, graphView:"search"}`;
- `closed` → `{open:false, graphView:"search"}`;
- invalid/missing → чинна first-visit policy: open на width ≥1200, closed на меншому viewport;
- storage error не повинен блокувати startup.

Annotation auto-open не перезаписує збережену Graph open/closed preference.

### 9.3. Account та component lifecycle

Drafts живуть лише в mounted authenticated workspace. Після logout, account switch, restore/remount або повного reload вони не переносяться в інший account і не додаються до local recovery format.

Це відповідає чинній поведінці form state і не розширює scope recovery.

## 10. Focus та accessibility

- Create Node/Edge tabs використовують `role="tablist"`, `role="tab"`, `role="tabpanel"`, `aria-selected`, `aria-controls` і roving `tabIndex`;
- Arrow Left/Right, Home та End працюють у tablist;
- `Search`/`Annotations` launcher має коректні `aria-controls` та `aria-expanded`;
- panel `aria-label` і title відповідають active view, а не загальному `Tools panel`;
- Close button доступна в docked і overlay modes;
- overlay backdrop зберігає чинне pointer blocking/dismissal behavior;
- close повертає focus реальному invoker, якщо він ще доступний;
- для shortcut, викликаного з canvas, fallback focus повертається на graph canvas;
- відкриття Search фокусує search input;
- N фокусує Node Name, а не Type select;
- E фокусує Source Node input;
- успішний submit повертає focus для наступного запису;
- errors і success messages мають окремі `role="alert"` / `role="status"` біля active form;
- hidden views не потрапляють у tab order або accessibility tree;
- modal/delete dialog завжди має пріоритет і блокує panel focus actions, як зараз.

## 11. Responsive behavior

Зберегти чинні thresholds, якщо ручна перевірка не виявить потреби змінити їх:

- width ≥1100: docked panel шириною 360 px;
- width <1100: overlay panel `min(360px, 100%)` із backdrop;
- first visit width ≥1200: panel open у Search view;
- first visit width <1200: panel closed.

На вузькому viewport:

- header і Close завжди залишаються видимими;
- scroll відбувається лише у body panel;
- Create success не закриває overlay;
- переключення Node/Edge або Search не закриває overlay;
- inputs, NodeSearchSelect results, buttons і feedback не мають horizontal overflow;
- application bar може wrap за чинними правилами.

## 12. Stage 22 integration

Stage 23 не змінює entitlement API або limits.

- Node limit disabled reason залишається у Create menu;
- Create Node view показує чинне limit message;
- досягнення node limit не вимикає Edge creation або Search;
- plan refresh після create/delete/limit error зберігається;
- grandfathered workspace behavior не змінюється;
- layout та annotation limits не належать до цього panel refactor.

## 13. Рекомендовані точки зміни коду

### Shell

- `src/shell/ToolsPanel.tsx` → `WorkspacePanel.tsx` або еквівалентний refactor;
- `src/shell/useToolsPanel.ts` → view-aware controller;
- `src/shell/toolsPanelState.ts` → v2 preference і v1 migration;
- `src/shell/useCreateFormFocus.ts` → general panel focus requests або create-specific adapter;
- `src/shell/ApplicationBar.tsx` → Search/Annotations launcher;
- `src/shell/applicationMenus.ts` → contextual View item, незмінні Create commands;
- `src/shell/shell.css`, `calmCanvas.css` → header, tabs, hidden views і responsive styles.

### Workspace

- `src/react-flow/ReactFlowGraph.tsx` → view composition, local feedback і post-success focus;
- `src/react-flow/workspaceCommands.ts` → зберегти command policy, змінити лише semantic handler до panel controller;
- `src/react-flow/GraphSearchPanel.tsx` → expose search input ref/focus contract без зміни search behavior;
- за потреби новий малий `CreatePanelTabs.tsx` або `workspacePanelModel.ts` для чистих state transitions.

Не переносити CRUD/business logic у shell components.

## 14. Тестовий план

### 14.1. Pure state/controller tests

- v1 open/closed preference мігрує у v2 Search state;
- corrupt/missing/storage failure використовує safe first-visit defaults;
- resize змінює docked/overlay, але не active view або explicit preference;
- Search launcher transition matrix;
- N/E відкривають правильний Create view;
- Annotation auto-open і Graph restore;
- closing panel не очищає view state;
- кожен view має незалежний scroll position.

### 14.2. Create session tests

- Node success залишає Node Type, очищає інші поля та фокусує Name;
- Node error зберігає всі поля;
- Edge success залишає Edge Type, очищає Source/Target/Description/Properties та фокусує Source;
- Edge error зберігає всі поля;
- success/error feedback знаходиться у відповідній form live region;
- кілька послідовних creates не вимагають повторного menu action;
- node limit після create вимикає лише Node creation;
- switching Node ↔ Edge ↔ Search зберігає обидві create drafts.

### 14.3. Search/navigation tests

- query/results зберігаються після Create round trip;
- filters і path endpoints зберігаються;
- result selection викликає чинну graph navigation;
- manual group/branch state не змінюється через panel switching;
- contextual edit state не губиться;
- відкриття Search фокусує query input.

### 14.4. Keyboard/accessibility tests

- Create menu, N та E використовують один controller path;
- N/E не працюють у Annotation mode, locked/busy/form/modal states за чинними правилами;
- Node/Edge tab keyboard navigation;
- close focus return для Search button, Create menu та canvas shortcut;
- hidden panels відсутні у tab order;
- overlay backdrop consumes pointer dismissal;
- correct labels, expanded/selected relationships та live regions.

### 14.5. Regression tests

- усі наявні frontend tests;
- TypeScript build;
- lint;
- Stage 22 node-limit UI;
- annotation selection/tool/snapshot invariants;
- layout save protection while a form is active;
- delete dialogs;
- graph shortcuts;
- local recovery та layout dirty state;
- account switch/logout isolation.

## 15. Ручне приймання

### Desktop

1. First visit відкриває Search & Navigate без Create forms.
2. `Create → New Node` відкриває лише Node form.
3. Створити три Nodes поспіль, не відкриваючи меню повторно.
4. Переконатися, що Type зберігається, а focus повертається в Name.
5. Переключити Node → Edge, створити кілька Edges поспіль.
6. Переконатися, що Edge Type зберігається, а focus повертається в Source.
7. Залишити незавершені Node та Edge drafts, перейти в Search і повернутися — drafts збережені.
8. Перевірити query/results, filters, path, branch, group і free nodes.
9. Перевірити contextual Node/Edge edit без регресії.
10. Закрити/reopen panel і перевірити view та scroll restoration.
11. Перейти в Annotation, перевірити auto-open, tools, selection, edit і повернення у попередній Graph view.
12. Перевірити Node limit state та доступність Search/Edge.

### Narrow viewport

1. Panel відкривається як overlay з правильним dynamic title.
2. Backdrop і Close працюють, focus повертається invoker.
3. Node/Edge/Search switching не закриває overlay.
4. Серійне створення не закриває overlay.
5. Немає horizontal overflow.
6. Search results і NodeSearchSelect options доступні клавіатурою.

## 16. Реалізаційні checkpoints

1. **Panel model and shell** — view-aware controller, preference migration, dynamic launcher/header, independent scroll.
2. **Create session** — Node/Edge views, tabs, local feedback, repeated-submit focus.
3. **Search and Annotation integration** — existing controls in isolated views, preserved state, mode transitions.
4. **Accessibility and responsive acceptance** — keyboard/focus/ARIA, desktop/narrow manual verification, regression suite.

Кожен checkpoint повинен залишати застосунок runnable та не змінювати backend behavior.

## 17. Критерії завершення

Stage 23 завершений, коли:

- Create і Search мають окремі зрозумілі входи;
- панель не показує Create forms і Search/navigation одночасно;
- користувач може створювати багато Nodes/Edges поспіль без повторного відкриття меню;
- Type зберігається, створені дані очищаються, focus повертається для наступного запису;
- незавершені Create drafts і Search state зберігаються при перемиканні views;
- N/E та Create menu використовують однакову поведінку;
- Annotation controls залишаються повністю доступними й ізольованими;
- desktop і narrow viewport не мають overflow або focus traps;
- Stage 22 limits, graph, layouts, annotations, edit/delete, recovery та account isolation не регресують;
- frontend tests, build і lint проходять;
- результат задокументований окремо, а Billing залишається Stage 24.
