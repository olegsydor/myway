# Документація My Way

Почніть із [ідентичності продукту](product/product-identity.md). Тут зібрано актуальні рішення, робочі завдання, експлуатаційні інструкції та історію розробки. Якщо джерела суперечать одне одному, керуйтеся останнім явним рішенням Product Owner і зафіксуйте розбіжність.

## Продукт і граф

- [Ідентичність продукту](product/product-identity.md) описує призначення My Way, межі продукту та гіпотези для перевірки.
- [Правила репозиторію](../AGENTS.md) фіксують чинні інваріанти. Карта спрямована й ациклічна. Цикли та зв’язки елемента із самим собою відхиляються. Незв’язані елементи дозволені, а ручні позиції й окремі розкладки зберігаються.
- [Graph API](stage-4.md) і [перевірка DAG та переміщення гілок](stage-10.md) пояснюють історичні рішення щодо моделі графа. Поточну реалізацію й поведінку API звіряйте з кодом і тестами.
- [Затверджена айдентика In My Hand v1.1](design/brand/v1.1/README.md) містить основний логотип 05, монограму MW C2, favicon, палітру й варіанти експорту. [Походження летерингу](design/brand/v1.1/typography.md) описує історичні джерела. Проміжні варіанти та прийнятий прототип CP5 зберігаються в тематичному архіві.

## Stage 26 · Реалізація Concept C

[Загальне ТЗ](stages/stage-26/stage-26-assignment.md) · [Аудит CP1](stages/stage-26/cp1-frontend-audit.md) · [Оболонка CP2](stages/stage-26/cp2-concept-c-shell-report.md) · [Карта CP3](stages/stage-26/cp3-concept-c-map-report.md)

26.12.2026 Product Owner прийняв CP4 разом з обома коригуваннями. [Чинні правила редагування](product/item-connection-editing.md) · [ТЗ CP4](stages/stage-26/cp4-item-connection-assignment.md) · [Amendment №01](stages/stage-26/cp4-amendment-01.md) · [Amendment №02](stages/stage-26/cp4-amendment-02.md) · [Фінальний звіт CP4](stages/stage-26/cp4-item-connection-report.md).

27.12.2026 Product Owner прийняв CP5 разом з Amendment №01. [Пошук, фільтри та маршрути](product/search-paths.md) · [ТЗ CP5](stages/stage-26/cp5-search-paths-assignment.md) · [Amendment №01](stages/stage-26/cp5-amendment-01.md) · [Фінальний звіт CP5](stages/stage-26/cp5-search-paths-report.md).

28.12.2026 Product Owner прийняв і закрив CP6 разом з Amendment №01. [Layout та впорядкування](product/layout-arrangement.md) · [ТЗ CP6](stages/stage-26/cp6-layout-arrangement-assignment.md) · [Edge Alignment](stages/stage-26/cp6-amendment-01.md) · [Фінальний звіт CP6](stages/stage-26/cp6-layout-arrangement-report.md).

29.12.2026 Product Owner остаточно прийняв CP7 · Annotations. [Продуктові правила](product/annotations.md) · [Фінальний звіт, демо й передача CP9–CP10](stages/stage-26/cp7-annotations-report.md). CP7 закрито локально.

29.12.2026 Олег особисто перевірив і прийняв CP8 · Authentication, Profile & Account Settings. [Продуктові правила](product/authentication-account.md) · [ТЗ CP8](stages/stage-26/cp8-authentication-account-assignment.md) · [Фінальний звіт](stages/stage-26/cp8-authentication-account-report.md) · [Беклог на розгляд CP10](stages/stage-26/stage-26-cp10-backlog-addendum.md). CP8 закрито локально. Stage 26 триває.

31.12.2026 Product Owner остаточно прийняв CP9 · Help, About, Privacy & Demo. [Продуктові рішення](product/help-about-privacy-demo.md) · [Англійські тексти](product/help-about-privacy-demo-en.md) · [ТЗ](stages/stage-26/cp9-help-about-privacy-demo-assignment.md) · [Звіт, тексти та сценарії](stages/stage-26/cp9-help-about-privacy-demo-report.md) · [Особиста перевірка](stages/stage-26/cp9-personal-test.md). CP9 закрито локально.

01.01.2027 Product Owner прийняв CP10.1 · Integration Audit та погодив рекомендації PM. [Закриття та передача](stages/stage-26/cp10-1-closure.md) · [ТЗ](stages/stage-26/cp10-1-integration-audit-assignment.md) · [Звіт](stages/stage-26/cp10-1-integration-audit-report.md) · [Знахідки](stages/stage-26/cp10-1-findings.md) · [113 ID до виправлень](stages/stage-26/cp10-1-coverage.tsv). PO остаточно прийняв [CP10.2A разом з Amendment №01](stages/stage-26/cp10-2a-closure.md). [Звіт](stages/stage-26/cp10-2a-data-integrity-reliability-report.md).

02.01.2027 Product Owner остаточно прийняв **CP10.2B · UX Polish разом з Amendment №01 v2**. [Закриття та база для CP10.3](stages/stage-26/cp10-2b-closure.md) · [ТЗ](stages/stage-26/cp10-2b-ux-polish-assignment.md) · [Amendment №01](stages/stage-26/cp10-2b-amendment-01.md) · [Звіт](stages/stage-26/cp10-2b-ux-polish-report.md).

02.01.2027 Product Owner остаточно прийняв **CP10.3 · Final Regression** та особисто пройшов усі 10 кроків. [Фінальний звіт і база огляду](stages/stage-26/cp10-3-completion-report.md) · [Матриця v2](stages/stage-26/cp10-3-coverage-v2.tsv).

02.01.2027 **CP10.4 та CP10 закрито.** Product Owner прийняв [Independent Review №005](stages/stage-26/independent-review-005.md) з висновком **READY WITH CONDITIONS**. [Рішення й умови до запрошень](stages/stage-26/cp10-closure.md). Stage 26 триває. Feature Freeze чинний. CP11 не розпочато.

## Stage 25 · Дизайн прийнято 24.12.2026

| Документ | Роль |
|---|---|
| [CP2 · Graph Semantics](product/graph-semantics.md) | Погоджені типи Items і Connections та правила прочитання напрямку |
| [CP6 · Завдання аудиту](stages/stage-25/cp6-assignment.md) | Межі й метод |
| [CP6 · Матриця покриття](stages/stage-25/cp6-coverage.md) | Спостереження, прогалини й перевірки |
| [CP6 · Рішення](stages/stage-25/cp6-decisions.md) | Прийнятий Product Owner результат аудиту від 23.12.2026 |
| [CP7 · Завдання на фінальний дизайн](stages/stage-25/cp7-assignment.md) | Підготувати специфікацію Concept C для Stage 26 з урахуванням прийнятого CP5 Final і рішень CP6 |
| [CP7 · Прийнятий прототип Revision 03](stages/stage-25/cp7-revision-03.html) | Відкрити локально для перегляду Concept C на синтетичних даних |
| [CP7 · Актуальна специфікація](stages/stage-25/cp7-final-design.md) | Цільова поведінка, включно з уточненнями Product Owner від 24.12.2026 |
| [Independent Review №004](stages/stage-25/independent-review-004.md) | Оригінальний висновок READY WITH CONDITIONS |
| [Stage 25 · Підсумок та передача вимог](stages/stage-25/stage-25-closure.md) | Версії CP1–CP7, статус умов і перевірки для Stage 26 |

Product Owner прийняв Revision 01–03 та погодив рекомендації рев’ю. 24.12.2026 Product Owner остаточно прийняв CP7 і Stage 25 загалом. Загальне приймання Stage 26 потребує окремого рішення.

## Історія розробки

| Етапи | Історичні джерела |
|---|---|
| Stage 2–5 | [Модель і користувачі](stage-2.md), [CRUD](stage-3.md), [Graph API](stage-4.md), [вибір візуалізації](stage-5.md) |
| Stage 6–11 | [Редагування графа](stage-6.md), [стабільність](stage-7.md), [навігація](stage-8.md), [інтерфейс](stage-9.md), [DAG](stage-10.md), [ручні групи](stage-11.md) |
| Stage 12–16 | [Збережені розкладки](stage-12.md), [відновлення](stage-13.md), [гарячі клавіші](stage-14.md), [анотації](stage-15.md), [оболонка застосунку](stage-16.md) |
| Stage 17–20 | [Робочий контекст](stage-17.md), [візуальні зміни](stage-18.md), [автентифікація](stage-19.md), [перенесення даних](stage-20.md) |
| Stage 21–23 | [Фігури анотацій](stage-21.md), [тарифні права](stage-22-plans-and-entitlements.md) і [ліміти розкладок](stage-22-layout-limits-addendum.md), [приймання Stage 23](stage-23.md) і [специфікація створення та пошуку](stage-23-create-search-workspace-flow-spec.md) |

## Production і експлуатація · Stage 24

- **Архітектура та розгортання.** [Карта експлуатації Stage 24](stage-24.md), [runbook CP2](stage-24-checkpoint-2-runbook.md) та [підсумкове приймання production](stage-24-production-acceptance.md). Історичні [підготовка сервера CP1](stage-24-checkpoint-1.md) і [специфікація CP2](stage-24-checkpoint-2-spec.md) пояснюють вихідні вимоги. [Звіт CP2](stage-24-checkpoint-2-report.md) фіксує подальші результати.
- **Резервування й аварійне відновлення.** [Інструкція оператора](stage-24-cp5-operator.md) описує чинний порядок. [Специфікація CP5](stage-24-cp5-backup-disaster-recovery-spec.md) і [приймання CP5](stage-24-cp5-acceptance.md) містять вимоги й підтверджені результати. Для стану ключів і носіїв див. [запис про зберігання ключів](stage-24-cp5-key-custody.md). [Архітектура шифрування CP5.3](stage-24-cp5-3-1-encryption-architecture.md) та [специфікація комплекту відновлення](stage-24-cp5-3-encryption-recovery-kit-spec.md) зберігають контекст рішень і кваліфікації.
- **Моніторинг.** [Приймання Stage 24 CP6](stage-24-cp6-acceptance.md) фіксує перевірені сигнали й межі. [Операційна документація CP6](../ops/cp6/README.md) описує підготовку та перевірки.
- **Локальний запуск.** [Кореневий README](../README.md) описує середовище розробки. Приватні журнали, облікові дані та історичні операційні пакети зберігаються поза Git.
