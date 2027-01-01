# My Way · Stage 25 · CP2 — Graph Semantics

## Чинне правило Stage 26 · CP10.2A · Amendment №01

Єдиний порядок для API, редакторів, пошуку й фільтрів визначають стабільні коди. Числові ID чинних записів зберігаються. Назва відповідає коду з пробілами замість підкреслень і великою першою літерою.

- Item · person, place, organization, skill, event, project, hobby, story, pet.
- Connection · connected_to, family, met, introduced_me_to, met_through, told_me_about, inspired_me, worked_at, worked_on, took_part_in, learned, studied_at, lived_in, located_in, led_to. Початковий вибір — Connected to.

01.01.2027 PO остаточно прийняв Clean Dictionary Baseline. Рішення замінило вимогу підтримувати старі типи. Міграція відмовляє за наявності будь-яких посилань на вилучувані коди. Дозвіл очищення стосувався лише одноразового локального переходу. Нижче збережено матеріали Stage 25 для історії.

22 грудня 2026 · CP2 завершено. Product Owner погодив продуктові рішення. Цільовий словник містить 9 типів елементів і 15 типів зв’язків. Реалізація поза Stage 25.

## Що показує локальний граф

Джерело — агрегований результат stage-25-cp2.sql, наданий власником. 610 елементів, 649 зв’язків, 89 комбінацій типів. Усі 8 типів елементів і 11 типів зв’язків використано. 610 із 649 зв’язків (94,0%) мають принаймні один кінець Person. Це один граф, тому його пропорції корисні для тестування щільності, але недостатні для визначення загальних пріоритетів продукту.

Обидві гістограми охоплюють по 610 елементів. Зважена сума кожної становить 649. Суми комбінацій збігаються з кількістю ребер кожного типу.

| Напрямок | Нуль | Один | Два і більше | Медіана | Максимум |
| --- | ---: | ---: | ---: | ---: | ---: |
| Вхідні | 8 | 561 | 41 | 1 | 4 |
| Вихідні | 451 | 84 | 75 | 0 | 63 |

П’ять людей не мають жодного зв’язку. Отже, серед пов’язаних елементів лише три не мають вхідних зв’язків, а 446 не мають вихідних. Для CP4–CP5 перевірити, чи видно вибрану лінію серед 63 вихідних, чи можна прочитати її в обох напрямках та знайти окрему людину без зв’язків. Агрегати не показують конкретних шляхів.

## Елементи

У майбутньому інтерфейсі зберігаємо вісім чинних типів. За рішенням Product Owner додано дев’ятий тип **Pet** — конкретний домашній улюбленець, наприклад собака Луна. Команда **Add a pet**. Луну можна пов’язати з людиною, місцем, подією чи історією через Connected to. Власник тварини не обов’язково є автором карти. Окремого типу зв’язку для Pet поки не потрібно.

Нижче — фактичні дані до зміни словника. Pet у цій версії застосунку ще не існував.

| Назва | Кількість | Частка | Ізольовано | Значення й межі |
| --- | ---: | ---: | ---: | --- |
| Person | 502 | 82.30% | 5 | Людина, зокрема сам автор. Зберегти Person без спеціального статусу. |
| Organization | 38 | 6.23% | 0 | Установа чи спільнота, наприклад кіностудія. Відрізняти від її адреси. |
| Event | 31 | 5.08% | 0 | Подія, наприклад перший показ. Опис пережитого може бути окремою Story. |
| Place | 12 | 1.97% | 0 | Простір, наприклад будівля кінотеатру. Зберегти окремо від оператора. |
| Project | 11 | 1.80% | 0 | Спільна чи особиста робота з метою, наприклад короткометражний фільм. |
| Hobby | 8 | 1.31% | 0 | Заняття заради інтересу, наприклад фотографія. Може включати кілька навичок. |
| Story | 6 | 0.98% | 0 | Розповідь автора, наприклад спогад про першу зйомку. Зберегти відмінність від Event. |
| Skill | 2 | 0.33% | 0 | Конкретне вміння, наприклад проявлення плівки. Мала кількість не доводить зайвості. |

## Погоджені типи зв’язків

Connected to — нейтральний вибір за замовчуванням. Його можна залишити або уточнити пізніше. Довідник фіксований, довільних назв немає. Автор може додати опис. Дати залишаються необов’язковими. Дії описуємо в минулому часі без перемикача часу. Запис про минулий досвід сам собою не встановлює дати завершення.

Приклади ілюструють значення типів. Вони не обмежують допустимі пари елементів і не вимагають генерації речень в інтерфейсі.

| Тип | Що фіксує автор | Приклад прочитання |
| --- | --- | --- |
| Connected to | Зв’язок без уточнення | Luna is connected to this story. |
| Family | Родинний зв’язок | Alex and Sam are family. |
| Met | Факт знайомства, іноді з місцем зустрічі | I met Sam in Lviv. |
| Introduced me to | Одна людина особисто познайомила автора з іншою | Alex introduced me to Sam. |
| Met through | Контекст, завдяки якому автор познайомився з людиною | I met Sam through the club. |
| Told me about | Хтось розповів автору про щось або когось | Alex told me about Sam. |
| Inspired me | Поштовх до ідеї чи дії | Alex inspired me to try photography. |
| Worked at | Робота в конкретній організації | Sam worked at Studio North. |
| Worked on | Робота над проєктом | Sam worked on the film. |
| Took part in | Участь у заході, заняттях клубу чи секції | Sam took part in the club’s activities. |
| Learned | Набуття навички, зокрема в певному місці | I learned to swim at this pool. |
| Studied at | Навчання в закладі | Sam studied at this school. |
| Lived in | Проживання людини в певному місці | Sam lived in Lviv. |
| Located in | Розташування, зокрема одного місця в іншому | The park is located in Lviv. |
| Led to | Одне дало початок іншому | A trip led to a new hobby. |

Для роботодавця в англійському інтерфейсі обрано Worked at. Worked in частіше описує середовище, підрозділ або галузь. Started working at і Was born in до нового списку не входять. Met доречний, коли йдеться про знайомство. Сам факт проживання з нього не випливає.

## Напрямок і DAG

Стрілка може показувати шлях історії. Підпис позначає зміст зв’язку. Механічне читання зліва направо іноді поміняє ролі місцями.

| Запис на карті | Природне прочитання |
| --- | --- |
| Organization → Worked at → Person | Людина працювала в цій організації. |
| Project → Worked on → Person | Людина працювала над цим проєктом. |
| Place → Learned → Skill | Автор набув цієї навички в цьому місці. |
| Organization → Met through → Person | Автор познайомився з людиною завдяки цій організації. Працевлаштування не випливає зі зв’язку. |
| Person A → Introduced me to → Person B | A познайомила автора з B. З боку B це читається як I met B through A. |

Для підрядника додаємо другу компанію і пов’язуємо працівника через Worked at з фактичним роботодавцем. Зв’язок між компаніями можна позначити Connected to. Автор може бути звичайним Person або залишитися за межами карти. Слово me завжди стосується автора.

Заборона циклів діє для всіх типів. Зворотне прочитання не створює другого ребра. Наприклад, за наявного шляху B → … → A додавання A → Introduced me to → B створило б цикл. Ролі не можна міняти місцями заради обходу обмеження. Обставини знайомства можна записати в описі чи Story. Це ілюстрація, а не виявлений у вибірці конфлікт.

## Інтерфейс і межі роботи

- На полотні зберігаємо лінії без постійних підписів. При наведенні показуємо назву типу навіть без опису і властивостей. За наявності додаємо опис і властивості.
- За кодом ea3ffc5 у MyWayEdge.tsx підказка зараз з’являється лише для опису або властивостей і не показує тип. Перевірено за кодом, без браузерного тесту.
- Чинний спосіб створення зв’язку залишається. Створення одним рухом і контекстні рекомендації відкладаємо. Окремий показ типу при виділенні не включено до погоджених змін.

| Внутрішній термін | Англійський інтерфейс | Приклад |
| --- | --- | --- |
| Node | Item або назва типу | Add a person, Add a pet, Show unconnected items |
| Edge | Connection | Create a connection, Explore connections |
| Graph | Map | Search map |
| Layout | Layout | Save layout |
| Annotation | Annotation | Annotations, Text, Rectangle, Ellipse |
| Properties | Details | Person details |

Це словник інтерфейсу. Він не потребує перейменування класів, таблиць чи API.

## Наявні тестові дані

Власник готовий вручну уточнити будь-яку кількість зв’язків у тестовому середовищі. Складну автоматичну перекласифікацію не плануємо. На етапі реалізації старі записи мають залишатися доступними для редагування. Зміна словника не є дозволом на видалення даних. У Stage 25 дані, схему, API і production не змінюємо.

У парі Organization / Person для Works at є 167 записів від організації та 11 від людини. Автор пояснив, що попередній тип іноді залишався у формі або вибирався перший доступний. Частота старого підпису не визначає попиту на його значення.

## Чинні зв’язки у вибірці до зміни словника

| Чинний тип | Кількість | Частка | Орієнтир для ручного перегляду |
| --- | ---: | ---: | --- |
| Works at | 207 | 31.90% | Worked at для працівника, Met through для обставин знайомства. |
| Knows | 206 | 31.74% | Met, Met through чи Connected to залежно від наміру. |
| Participates in | 117 | 18.03% | Took part in для участі. Спільне захоплення не обов’язково означає знайомство через нього. |
| Works on | 54 | 8.32% | Worked on для роботи над проєктом. |
| Leads to | 18 | 2.77% | Led to для наслідку. Якщо відомий лише порядок, можна використати Connected to з описом. |
| Family | 13 | 2.00% | Family зберігається. |
| Pushed | 11 | 1.69% | Inspired me для поштовху до дії, навіть якщо дію не виконано. |
| Lives in | 10 | 1.54% | Lived in для проживання. Неоднозначні випадки уточнити вручну. |
| Located in | 5 | 0.77% | Located in зберігається. |
| Shared | 5 | 0.77% | Told me about для інформації, Introduced me to для знайомства, Connected to для причетності до історії. |
| Has skill | 3 | 0.46% | Learned, якщо йдеться про набуття навички. |

## Додаток · Усі спостережені комбінації

| Source | Relationship | Target | Кількість |
| --- | --- | --- | ---: |
| organization | works_at | person | 167 |
| person | knows | person | 107 |
| organization | knows | person | 52 |
| organization | participates_in | person | 48 |
| hobby | participates_in | person | 27 |
| person | works_on | event | 14 |
| person | family | person | 13 |
| hobby | works_at | person | 11 |
| organization | works_on | person | 11 |
| person | knows | organization | 11 |
| person | works_at | organization | 11 |
| event | participates_in | person | 9 |
| project | knows | person | 8 |
| place | lives_in | person | 7 |
| person | participates_in | hobby | 6 |
| project | participates_in | person | 6 |
| project | works_on | person | 6 |
| person | knows | place | 5 |
| person | participates_in | story | 5 |
| person | works_on | person | 5 |
| person | works_on | project | 5 |
| place | works_at | person | 5 |
| organization | knows | organization | 4 |
| organization | participates_in | event | 4 |
| person | knows | hobby | 4 |
| person | participates_in | event | 4 |
| place | knows | person | 4 |
| event | works_on | person | 3 |
| hobby | knows | person | 3 |
| organization | leads_to | person | 3 |
| organization | leads_to | project | 3 |
| person | leads_to | event | 3 |
| person | lives_in | person | 3 |
| person | works_at | person | 3 |
| project | works_at | person | 3 |
| project | works_on | organization | 3 |
| event | knows | person | 2 |
| event | leads_to | event | 2 |
| event | works_at | person | 2 |
| organization | pushed | organization | 2 |
| person | knows | project | 2 |
| person | pushed | organization | 2 |
| person | pushed | place | 2 |
| person | pushed | skill | 2 |
| place | participates_in | person | 2 |
| project | participates_in | organization | 2 |
| event | leads_to | hobby | 1 |
| event | leads_to | person | 1 |
| hobby | works_at | event | 1 |
| hobby | works_on | project | 1 |
| organization | has_skill | skill | 1 |
| organization | leads_to | organization | 1 |
| organization | leads_to | story | 1 |
| organization | located_in | organization | 1 |
| organization | located_in | person | 1 |
| organization | works_on | organization | 1 |
| person | has_skill | person | 1 |
| person | knows | event | 1 |
| person | knows | skill | 1 |
| person | leads_to | person | 1 |
| person | leads_to | place | 1 |
| person | located_in | person | 1 |
| person | participates_in | organization | 1 |
| person | participates_in | person | 1 |
| person | participates_in | skill | 1 |
| person | pushed | project | 1 |
| person | pushed | story | 1 |
| person | shared | hobby | 1 |
| person | shared | person | 1 |
| person | shared | place | 1 |
| person | shared | story | 1 |
| person | works_at | place | 1 |
| person | works_at | project | 1 |
| person | works_on | organization | 1 |
| person | works_on | place | 1 |
| place | leads_to | place | 1 |
| place | located_in | organization | 1 |
| place | located_in | person | 1 |
| place | shared | person | 1 |
| place | works_on | organization | 1 |
| place | works_on | person | 1 |
| project | knows | place | 1 |
| project | participates_in | event | 1 |
| project | works_at | organization | 1 |
| project | works_at | place | 1 |
| project | works_on | project | 1 |
| skill | has_skill | organization | 1 |
| skill | knows | organization | 1 |
| story | pushed | project | 1 |
