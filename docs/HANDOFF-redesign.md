# Handoff: visual redesign of Budget Tracker

## 0. Phase 2: UX improvements (current work, read this first)

Started 2026-12-27 on branch `redesign-phase-2`, on top of the finished visual redesign (sections 1 to 8
below, which describe the state **before** that redesign; where they disagree with this section, this
section wins). The user approved the direction and the decisions here.

### Status

| Step | State |
|---|---|
| 1. Design tokens and shared components | done |
| 2. Bugs: failed save closes the missing-category dialog; category corrections ignored for Max | done |
| 3. Add-expense dialog | done, approved |
| 4. Transactions list: purchase date, compact mobile rows, inline search, undo delete | done, approved |
| 5. Home screen | done, approved |
| 6. Navigation and mobile bottom bar | done |
| 7. Import dialog, categories, analytics, login, app icon | done, waiting for the user's final review |

### Rules for this phase

- One commit per step on the branch. **No merge, push or deploy.**
- **Emulators only; never write to the real Firebase project.** `src/firebase.js` points at the real one, so
  browser checks run from a copy of the repo outside it, whose `src/firebase.js` uses a demo project with
  `connectAuthEmulator` and `connectFirestoreEmulator`. Use ports other than 8185, which `npm run test:rules`
  needs. Build with `BUILD_PATH=<somewhere else>` so the user's `build/` folder, which is what they deploy,
  keeps its last build.
- No new dependencies and no schema changes without asking.
- After each step: `CI=true npm test`, `npm run test:rules`, `CI=true npm run build`, and a browser check at
  1280px and 375px. Update this section at the end of each step.
- Reply to the user in Hebrew. Code and comments in English.

### Decisions

- **Colour means money** (changed by the user, 2026-12-28): expenses are red (`expense`), income and what is left are
  blue (`income`), and actions are a darker ink blue (`primary`). Refunds and the amounts inside a breakdown stay in
  ink. A sign, a label or an icon always says the same as the colour. Bars of spending are red too.
- **Dark theme** (the user's request, 2026-12-28): light, dark or like the device, chosen above the sign-out button and
  kept on the device (`lib/theme.js`, `components/ThemeChoice.jsx`). Light until a choice is made. A script in
  `public/index.html` applies it before the first paint. Every colour token has a dark value in `src/index.css`, so
  use tokens and never `text-white` or hex: buttons have dark text on a light fill there (`text-primary-foreground`).
- **"Left" is this month's income minus this month's expenses.** With no income recorded this month, show the
  amount spent and an "add income" action, never a zero or negative "left". When a card statement is missing,
  mark the number itself as partial. The 3-month average is a neutral reference: never say a partial month is
  "less than usual".
- **Undo delete** waits about 6 seconds before the real delete. It has to survive navigation and several
  deletes in a row, and totals change at once and come back on undo.
- **The optional description** of a manual entry is saved in its own field, `description`, and never in
  `merchant`. Free text in `merchant` would write rules to `merchantCategories` when the entry is edited (and
  the import would follow them), and would stop a monthly entry such as rent from being recognised as a fixed
  charge. The user approved the new field; search already read it.
- **`originalDate`** (the purchase date) is shown and sorted by, with the year when it differs from the
  displayed month's year, and falls back to `date`.
- **Savings suggestions** (approved with changes, done for recurring charges): see "Recurring charges" below.
  Rent and utility bills are fixed costs and are shown apart from subscriptions that could be cancelled.
- **Refunds** (approved, done): a credit on a card statement (`type` income and a `source`) is a refund. It
  lowers the spending of the category and month it appears in and is not income. Calculation only: nothing is
  written. Every screen gets it from `summarizeTransactions` and `isRefund` in `src/lib/summaries.js`. A
  category or month can therefore net to zero or below; `rankCategories` keeps those out of bars and shares.
- **Max category names** wait for Phase 3, together with merging categories.

### Fixed bugs

- The missing-category dialog stays open, with the typed text and a Hebrew error, when the write fails.
- `parseMaxSheet` now receives `merchantCategoryMap`, like `parseIsracardSheet`. For Max the order is the
  user's saved category for the merchant, then the category on the statement. (Max gets no keyword rules:
  its own category names wait for Phase 3.) Importing the same file again no longer undoes a correction.

- Opened without a connection, the app said "no transactions yet" to a user who has some: Firestore's first answer
  is then an empty list from its own memory. `DataContext` now says that there is no connection, and shows the data
  when the server answers. (An old bug, found while checking step 6.) Each list has its own state and error, and
  the listeners ask for metadata changes: without them Firestore reports nothing when the server confirms that a
  list is empty, and most users who only import have no saved categories.
- Nothing is read before the address is verified. Somebody who signed in too early used to be left with "loading
  failed" also after verifying, until a reload.

### Design tokens and shared components

- `src/index.css` holds the values (colours, radii, card and section spacing, hero size) and
  `tailwind.config.js` names them: `text-title`, `text-section`, `text-hero`, `text-xs` (the 13px label size),
  `p-card`, `space-y-section`, `size-touch`/`h-touch` (44px), `bg-danger-soft`,
  `text-warning`, `bg-warning-soft`, `bg-de-emphasis`. `src/tokens.test.js` fails if a pair drops below AA.
- `CHART_COLORS` in `src/constants.js` points at the `--chart-*` tokens, which differ by theme.
- `Button` and `Input` are at least 44px high on phones in every size.
- `DialogContent` is a bottom sheet on phones and a centred panel from `sm` up, with one width for all
  dialogs. It returns focus to whatever opened it (`useReturnFocus`); Radix alone only does that for a
  `DialogTrigger`.
- `ConfirmDialog` is now built on the same Radix dialog: focus stays inside, Escape cancels, and the confirm
  button says "מחיקה".
- `ui/choice.jsx` (`ChoiceGroup`) is one choice out of a few, as chips or as a segmented bar. It uses native
  radio buttons: one Tab stop, arrow keys inside, Enter submits the form.
- `ui/toast.jsx`: `useToast()` returns `showToast({ message, actionLabel, onAction })`. The provider is in
  `index.js`, above the router, so a message survives navigation. Messages stack and stay for 6 seconds. Meant
  for undo delete in step 4 as well.
- `Button size="icon"` for icon-only buttons, and `Input inputSize="xl"` for the one field a form is about.

### Adding and editing a transaction

- `TransactionDialog` is self-contained: `open`, `onOpenChange` and an optional `transaction` to edit. It
  replaced the two-step form and its state in `TransactionsPage`.
- `MainLayout` renders the one for adding and opens it from the sidebar button, the + button in the bottom bar on
  phones and the N key (by physical key, so it works in the Hebrew layout).
  `TransactionsPage` renders its own for editing.
- Defaults: expense, today, cursor in the amount, and chips for the six most used categories of the type
  (`frequentCategories`: manual entries rank before card charges).
- The amount is a text field with `inputmode="decimal"`. A number field changes the amount on an arrow key and
  silently drops mistyped characters.
- `saveTransaction` now returns `{ id, newCategory }` (or `false`), and `undoAdd(saved)` removes the
  transaction and the category that adding it created, unless another transaction uses that category by now.
  It checks `getTransactions()` from `DataContext`, because an undo runs seconds after the render it came from.
- The chosen date is spelled out in Hebrew (`formatLongDate`) next to the date field, which the browser draws in
  its own language.
- The rules in the repo accept `description` (covered in `tests/rules`): they check only the owner, the verified
  email and `amountAgorot`. Nothing has to be deployed for it.
- Without a connection Firestore holds the write and gives no answer, so after 4 seconds the dialog explains
  that it is waiting.
- For an imported transaction the form shows the merchant, the card and the purchase date at the top, and the date
  field is only the date it counts in. The other type is called "זיכוי".
- Delete is in the form too, and is undoable like everywhere.

### Transactions list

- `lib/transactions.js` has the facts about one transaction: `monthOf` (the month it counts in, from `date`),
  `purchaseDay` (`originalDate`, else `date`), `sortByPurchaseDay`, `isRefund`, `transactionName` (merchant, else
  description, else category). `lib/months.js` handles months as "YYYY-MM" strings.
- The month view is oldest purchase first, like a statement. Text or a date range searches every month, newest
  first; the range goes by the purchase date. A category only narrows the chosen month. Search results are drawn
  100 at a time, because the first letter can match thousands; the totals above them are about all of them.
- `MonthContext` holds the chosen month for the list and the home screen. `MonthStepper` is its control.
- `TransactionRow` is a one-button row up to `lg` (pressing it opens the form) and a table row from there. Between
  `md` and `lg` the sidebar leaves no room for a table: the names had no width at all. The card column starts at `xl`.
- **Undo delete:** `deleteTransaction(tx)` in `useTransactions` hides the transaction through `setHidden` in
  `DataContext`, so every page and total changes at once, and deletes the document in the `onTimeout` of the
  undo message. Both live above the router, so it survives navigation, and each delete has its own message and
  time. Ctrl+Z presses the newest undo. Closing the tab within the 6 seconds leaves the transaction in place.
  Signing out first does the deletes that are still waiting (`useFinishToasts`).
- The missing-category dialog is gone: "לא מסווג" (`UNCATEGORIZED`) on a row opens the form, which suggests
  categories, keeps what was typed when a save fails, and remembers the choice for the merchant.
- `Bidi` wraps names of merchants and categories, so "IKEA ראשון לציון" reads in the right order.

### Navigation

- Phones (below `md`) have a bottom bar: home, transactions, the add button, analytics, and "עוד", a sheet with the
  categories page and the account. From `md` up there is the sidebar. Both are in `layouts/MainLayout.jsx`. The
  brand row on phones is no longer sticky.
- The spacing token `bar` is the height of the bar and `above-bar` is what has to stay clear of it: the end of
  `<main>`, the undo messages, and `scroll-padding-bottom` in `index.css`, so that what gets the focus with the Tab
  key is not behind the bar. Dialogs are on `z-50`, the bar on `z-40`.
- `hooks/usePageChange.js`: a new page opens at its top with the focus on `<main>`. Back and forward return to where
  the page was left. The positions are kept by history entry, because the browser restores them while the page being
  left is still on the screen, and lost the place when that one was shorter. A reload forgets them.
- `hooks/usePageTitle.js` names the tab ("פעולות · מעקב תקציב"). Every page calls it.
- "דילוג לתוכן" is the first stop of the Tab key.

### Home screen

- `lib/monthOverview.js` works out one month: `spent` (net of refunds, can be zero or negative), `income`, `left`
  (`null` without income, so nothing misleading is shown), `missing`, `average` and the ranked categories.
  `spendingByMonth` gives the six months of the chart.
- `lib/statements.js` knows which statements were imported. `missingStatements` lists what a month still lacks: no
  file for a card that is in use, or a file exported before its charge date. It goes by the charge date, because
  the user can edit the date.
- **A card that is not used any more** (the user's rule): three full months in a row without a charge mean the
  card was not used in them, so they are not missing anything. The current month is not over and does not count.
  A shorter break is taken for files that were not imported. From its next charge the card is expected again.
- `MonthSummary` marks the numbers themselves when something is missing: "לפחות" before what was spent, "עד" before
  what is left, and "חלקי" next to the number. The average covers up to three earlier months that lack nothing,
  and is only a reference: no "more" or "less".
- `CategoryBars` links to the list with the category in the router state; the month is shared through
  `MonthContext`, so the list adds up to the same number.
- `SpendingByMonth` and the category bars are plain HTML. Recharts is only used for the ring on the analytics page.
- The all-time totals are gone. So is the month bucketing by `Date` in `summaries.js`, and the timezone issue with
  it: every screen compares "YYYY-MM" strings now.

### Recurring charges

`src/insights/recurringCharges.js` (`findRecurringCharges`), shown by `components/RecurringCharges.jsx`. The rules,
each with a test:

- One charge a month at a merchant, on three statements of the same card in a row. A statement that was never
  imported is skipped, not counted as a gap.
- **Similar amount:** up to 5% or 2 ILS from the charge before it is the same price. One bigger step of up to
  30% is a price change: it does not hide the subscription, and the old price is shown.
- **Regular day:** about a month after the last one, up to 6 days off. Without this a fuel station visited once
  a month looked like a subscription.
- **Installments** are left out: every payment carries the date of the purchase, so the same `originalDate` on
  several statements, or one from two or more months before the statement, is an installment. The importer saves
  no other sign of installments, and there is no real statement file in the repo to check this against. Rows
  imported before March 2026 have no `originalDate`, so installments among them cannot be recognised.
- **Still active:** it has to be on the latest statement of its card that was already charged. A statement that
  is missing or still open (its charge date has not passed) does not count against it. It goes away with a
  card that is not used any more, by the same three-month rule.
- Manual entries go by category and calendar month, on any day.
- Fixed costs: the built-in categories "חשבונות" (utilities) and "ביטוח", and rent, mortgage and loans by name.

### Import

- `components/ImportDialog.jsx` is one form: the card, the file, import. The button waits for both and everything is
  locked while it runs. It says what it is doing, and after 8 seconds without an answer that there may be no
  connection. Closing it does not stop the import; the outcome then comes as a message.
- `lib/importStatement.js` turns the workbook into documents. **The ids must not change** (a test pins them), or a
  statement that is already saved would come in twice.
- Without a connection nothing is imported: the categories the user corrected could not be read, and the file would
  be written over them.
- A file with nothing in it for the chosen card is read once more as the other card, to say "you chose Max, but this
  looks like an Isracard statement".
- **Only new rows are written** (the user's decision, 2026-12-28): `splitSavedRows` in `lib/savedRows.js` leaves out
  the rows that are saved already, so an import never changes a saved transaction. A row is recognised by its id, or
  by what it says when it moved in a newer file: card, statement month, purchase date, merchant, type and amount. They
  are counted, so two identical purchases stay two. Rows that were deleted in the app come back.
- **Remaining gap:** a row that moved after its amount or type was edited comes in again. Closing it needs a new field
  with the original amount. Duplicates that older versions saved are still there.
- Nothing is imported until the saved transactions are loaded: every row would look new.

- A charge of 0 (a card fee that was waived) is left out without a warning. Other unusable amounts are reported.

### Merchants without a category

- Isracard shows the line of business on its site but leaves it out of the file, so its rows depend on the merchant's
  name. (Checked against a real file, 2026-12-28.)
- `components/CategorizeDialog.jsx` lists every merchant without a category once, the most expensive first, ten at a
  time. It opens from a strip on the transactions page and from the result of an import. Saving
  (`categorizeMerchants` in `useTransactions`) fills in all the transactions of the merchant that have no category,
  never those that have one, and writes `merchantCategories` for the next imports.
- `lib/categorySuggestions.js` makes the guesses, in this order: the same merchant, a branch of it (without the
  city at the end: the same first two words, or one name is the beginning of the other), then keywords by line of business. These keywords are looser
  than `RULES` in `lib/categorize.js`, so an import never applies them: the user confirms them in the dialog.
- Not built: sorting with an AI service (merchant names would leave the app), and fetching from the Isracard site.

### Categories

- `categoryTotals` in `lib/summaries.js` lists every category the transactions use, with its total over all months:
  spending net of refunds, and income apart. Saved categories without transactions come apart, and only they can
  be deleted, because a category goes on existing as long as a transaction has it.

### Analytics

- A period (`lib/analytics.js`) starts on the first day of a month and lasts to the end of this one, where the card
  charges of the month are dated. "טווח אחר" goes by the same date, not by the purchase date like the list.
- **Colours** (`lib/categoryColors.js`): the six biggest categories of all time have one each and the rest are grey.
  It never looks at the chosen period, and it goes by the name, so categories that change places keep theirs. A
  category that enters the biggest six takes the colour that became free. Every pair of the six and the grey was checked
  for colour-blind readers. None is red or blue, because those mean expenses
  and income.
- `MonthlyTotals` writes the name and the amount of every bar, so nothing needs hovering. The ring has no animation.
  A month without any transaction is listed when its card statement is missing, and then the totals say they are
  partial.

### Login

- One form with three uses: signing in, signing up, and asking for a link to choose a new password
  (`sendPasswordReset`, Firebase's own email). An address without an account gets the same answer as one with.
- What is missing or malformed is said next to the field before anything is sent.
- `auth.languageCode = 'he'` makes Firebase write its emails and pages in Hebrew.

### For the Phase 3 proposals (do not build yet)

- Bills that come every two months (water, electricity) are not found as recurring.
- The other suggestion kinds (spikes, big one-off charges, fees) need a rework before they come back. Spikes
  compared every pair of months in the history, partial months included; big one-off charges were mostly the rent;
  fees went by category name only. The old code was deleted: `git show 231c5da:src/insights/useSuggestions.js`.
- Two subscriptions with the same merchant name (Apple, Google) are two charges a month, so neither is found. The
  same goes for two fixed costs entered by hand in one category.
- A card is known only by its company, so two cards of the same company share one "latest statement". One or two
  months in which a card was not used look the same as statements that were not imported, so they are marked
  partial. The other way round, three months of statements that were not imported look like an unused card.
- Refunds imported before March 2026. Those rows have no `source`, so they still count as income. Marking them
  needs a new field and the user's confirmation, for example for incomes whose category also has expenses.

### Facts to remember for the next steps

- Before commit `56d1c86` (2026-03-16) the importer saved no `source` and no `merchant`, and put the merchant
  name in `category` for Isracard. A refund imported back then cannot be told apart from real income.

### Test hooks

- Changed since section 4: `.text-expense`, `.text-income` and `button.text-warning` in
  `TransactionRow`; `ConfirmDialog` renders in a portal, so look for it in `document`.

---

Written for a new Claude Code session. Facts were checked against the repo at commit `d2b3ca5`
("Replace xlsx 0.18.5 with SheetJS 0.20.3 from cdn.sheetjs.com (F15)"). If `git log` shows newer
commits, re-check anything you rely on.

Your job is a **visual redesign only**: styling and layout. Read sections 4 and 5 before touching
a file.

---

## 1. Project summary

**What it is.** A personal budget tracker web app: manual income/expense entry, credit-card
statement import (Isracard and Max `.xlsx` files), search, charts, saving suggestions. The UI is
**Hebrew, right-to-left**.

**Stack** (from `package.json`):
- React 18.2, Create React App (`react-scripts` 5.0.1), Tailwind CSS 3.4 (PostCSS + autoprefixer),
  react-router-dom 7.
- Firebase 11: Auth (email/password with required email verification, and Google) and Firestore.
- Recharts 3 for charts, lucide-react for icons, `@radix-ui/react-dialog` for dialogs, dayjs for dates.
- SheetJS `xlsx` 0.20.3 installed from `https://cdn.sheetjs.com` (see the README note; never switch it
  back to the npm registry).
- Hosting: Firebase Hosting (`firebase.json` serves `build/` with a single-page-app rewrite;
  `.firebaserc` default project `budget-tracker-13f97`).
- `public/index.html` has `<html lang="he" dir="rtl">`.

**Routes** (`src/App.js`): `/login` (public), `/dashboard`, `/transactions`, `/categories`,
`/analytics` (all behind `RequireAuth` and inside `MainLayout`); `/` and `*` redirect to `/login`.

**HEAD at the time of writing:** `d2b3ca5`. Tests at that point: 30 suites / 497 tests (`npm test`),
113 rules tests (`npm run test:rules`), and `CI=true npm run build` compiles with no warnings.

**Main areas of work completed so far** (all committed, see `git log`):
- **Security:** owner-only Firestore rules that also require a verified email (F1), email
  verification enforced in the route guards and signup flow (F2), rules tests that run in the
  emulator (`tests/rules/`).
- **Money:** integer-agorot storage (`amountAgorot`) with shared helpers in `src/lib/money.js`,
  validated writes, rules requiring a valid integer on create/update, and a one-off migration
  script (`scripts/migrate-amount-agorot.mjs`, dry-run by default).
- **Importer fixes:** local-date handling, saved merchant categories before keyword rules,
  idempotent batched import with deterministic transaction ids, parsers split into
  `src/lib/statementParsers.js`, precompiled keyword rules (F13).
- **Architecture:** `useTransactions` hook and component split (F16), one shared `DataProvider`
  for the Firestore listeners (F17), single-pass memoised summaries (F27), constants module (F25),
  one category normaliser (F23).
- **Features and quality:** real search/filter on the transactions page (F7), loading/error/empty
  states and an import result message (F31), Hebrew auth and write error messages (F14, F22),
  accessibility labels and a real login form (F30), listener-leak fix, auth snapshot fix (F28),
  subscription detection per merchant (F11), dev-only logging (F32).
- **Import hardening:** size/type check and a Hebrew read error before parsing; SheetJS replaced by
  0.20.3 from its CDN with frozen fixture tests (F15).

---

## 2. Architecture map

```
public/                 index.html (lang=he dir=rtl), favicons, manifest
screenshots/            README screenshots of the old UI (dashboard, actions, categories, analysis)
scripts/                migrate-amount-agorot.mjs, lib/amountMigration.mjs (one-off migration; do not touch)
tests/rules/            firestore.rules.test.js (node --test, needs the Firestore emulator)
firestore.rules         security rules (DO NOT CHANGE)
tailwind.config.js, postcss.config.js
src/
  index.js              mounts AuthProvider > DataProvider > App (React.StrictMode); imports index.css
  App.js                Router and routes
  firebase.js           Firebase init (do not touch)
  constants.js          TYPE, SOURCE, UNCATEGORIZED, CHART_COLORS, IMPORT_COLUMNS
  index.css             @tailwind directives + a few leftover element styles (see section 3)
  App.css               NOT imported anywhere (dead file)
  pages/                Login, Dashboard, TransactionsPage, CategoriesPage, AnalyticsPage
  layouts/MainLayout.jsx    sidebar + mobile menu around the pages
  components/
    PageState.jsx           loading / error / empty text states
    RouteGuards.jsx         RequireAuth, PublicRoute (logic only)
    TransactionRow.jsx      one transaction as a mobile card or a table row
    TransactionDialog.jsx   add/edit dialog (+ its trigger button)
    ConfirmDialog.js + .css delete confirmation (plain CSS, not Tailwind)
    Suggestions.jsx         saving-suggestions card (Dashboard)
    TransactionList.css     NOT imported anywhere (dead file)
    ui/                     button, card, dialog, input, label (small shadcn-style components)
  contexts/
    AuthContext.js          auth state (an immutable user snapshot) and sign-in/up/out functions
    DataContext.js          one transactions + one categories Firestore listener per user;
                            exposes { transactions, categories, categoryDocs, loading, error }
  hooks/useTransactions.js  write operations (save, delete, category update, batched import)
  insights/useSuggestions.js  pure suggestion logic (subscriptions, month-over-month, big one-offs)
  lib/
    money.js            integer-agorot helpers, formatMoney (THE way to display money)
    summaries.js        single-pass totals, per-category and per-month sums, grouping by day
    filterTransactions.js   pure search filter used by the transactions page
    categories.js       case-insensitive category helpers
    categorize.js       merchant normalisation and keyword categorisation
    statementParsers.js Isracard and Max sheet parsers
    importDates.js, amounts.js, transactionId.js   import date/amount parsing and deterministic ids
    importFile.js       size/type checks before parsing; importReport.js builds the import result text
    authErrors.js       Firebase auth error code -> Hebrew message
    devLog.js           console.log only outside production
    utils.js            cn() class joiner (a plain filter/join, NOT tailwind-merge)
    __fixtures__/       xlsx fixture workbooks + frozen expected results
  *.py                  category_api.py, smart_reclassify.py (unused ML helpers; not part of the web app)
```

### Presentational vs logic

**Presentational (safe to restyle, but keep the behaviour and attributes in section 4):**
`src/components/ui/*`, `PageState.jsx`, `ConfirmDialog.js` + `.css`, `Suggestions.jsx`,
`TransactionRow.jsx`, `TransactionDialog.jsx`, `layouts/MainLayout.jsx`, the JSX/markup of
`pages/*`, `tailwind.config.js`, `index.css`, `public/index.html` (font link only).

**Logic: do not touch** (this includes the logic inside the page components):
- Everything in `src/lib/`, `src/contexts/`, `src/hooks/`, `src/insights/`, `src/constants.js`
  (except you may *read* `CHART_COLORS`; changing the chart colour values is a styling change, but
  never change `TYPE`, `SOURCE` or `UNCATEGORIZED`).
- `src/firebase.js`, `firestore.rules`, `tests/rules/`, `scripts/`, `RouteGuards.jsx`, `App.js` routes.
- Inside pages: state, effects, handlers (`handleSave`, `handleProcessImport`, the search state, the
  `useMemo` derivations), the import flow, and the Firestore calls in `CategoriesPage`.
  Move markup around freely; do not move or rewrite the logic.

---

## 3. Current UI inventory

All styling is Tailwind utility classes in JSX, except the three small CSS files below. There is no
design system yet: colours are scattered (`text-green-600`, `bg-gray-50`, hex values in places).

**`tailwind.config.js`:** only three tokens, added in F19: `primary` `#16a34a` (green-600),
`input` `#d1d5db` (gray-300), `background` `#ffffff`. No fonts, no radius or spacing scale, no dark
mode. The tokens exist because `ui/` components use shadcn-style names (`border-input`,
`bg-background`, `bg-primary`).

**CSS files:**
- `src/index.css`: the three `@tailwind` directives, plus leftover global styles from the original
  template: `body { font-family: 'Arial'; background-color: #f6f8fa }`, a `.container` rule (500px
  centred white box) and a global `h1 { text-align: center; color: #333 }`. The `h1` rule affects
  the Dashboard title; check before removing.
- `src/components/ConfirmDialog.css`: plain CSS for the delete confirmation. This one **is**
  imported. `ConfirmDialog.test.js` and the TransactionsPage test use the `.confirm` class.
- `src/App.css` and `src/components/TransactionList.css`: **not imported anywhere** (dead). Delete
  them only as part of a styling step, and say so in the commit message.

**Components and pages** (what each shows):
- **`layouts/MainLayout.jsx`:** left/right sidebar (it renders on the right in RTL) with a "Balance"
  title, four nav links with lucide icons (home, transactions, categories, analytics), the user's
  email and a red logout button. On mobile there is a top bar with a menu button
  (`aria-label="תפריט"`, `aria-expanded`) that toggles the sidebar as a full-width block. The logout
  button uses an inline `style={{...}}` object with hard-coded colours instead of classes.
- **`pages/Login.jsx`:** a centred `w-80` white card on a gray full-height background, with a heading,
  email and password inputs inside a real `<form>`, inline error/info text (`role="alert"` /
  `role="status"`), a resend-verification link-button, submit button, mode toggle and a Google button.
- **`pages/Dashboard.jsx`:** title, three balance cards (balance, income, expenses), a 6-month income
  vs expense Recharts bar chart, an expense pie (fixed `width={300} height={300}`) next to a scrolling
  category list with colour dots, the five most recent transactions, and the `Suggestions` card.
- **`pages/TransactionsPage.jsx`** (largest file, 553 lines): header with the Search dialog trigger, the
  Add dialog (`TransactionDialog`) and the Import dialog; a search-active banner; a month picker; then
  transactions grouped by day, rendered as cards on mobile (`md:hidden`) and tables on desktop
  (`hidden md:block`) through `TransactionRow`. Also the delete `ConfirmDialog` and the
  "missing category" dialog.
- **`components/TransactionRow.jsx`:** card and table variants, coloured amount and type text
  (`text-green-600` / `text-red-500`), a "!" button for a missing category, edit/delete icon buttons
  (lucide `Trash2`).
- **`components/TransactionDialog.jsx`:** two steps (choose income/expense, then date/category/amount
  form with inline amount error and save error).
- **`pages/CategoriesPage.jsx`:** list of categories with delete buttons, an add field, inline errors,
  `ConfirmDialog`.
- **`pages/AnalyticsPage.jsx`:** date-range filters, an expense pie with legend list, an income vs
  expense bar chart.
- **`components/PageState.jsx`:** plain gray text for loading ("טוען נתונים…"), empty states, and red
  text for errors. No skeletons, no illustrations. It is used inside each page.
- **`components/ConfirmDialog.js`:** plain-CSS modal (`role="alertdialog"`), separate from the Radix
  dialog used elsewhere.
- **`components/ui/*`:** `button.jsx` (variants `default` = primary background unless the caller passes a
  `bg-*` class, and `outline`), `card.jsx`, `dialog.jsx` (Radix dialog), `input.jsx`, `label.jsx`.
- **Charts:** colours come from `CHART_COLORS` in `src/constants.js`: `palette`
  (`#FF6384 #36A2EB #FFCE56 #4CAF50 #FF9800 #9C27B0 #795548 #00BCD4`), `income` `#22c55e`,
  `expense` `#ef4444`. The pie legend dots use inline `style={{ backgroundColor }}` from the same array.
  Recharts is mocked in the page tests, so chart markup is not covered by tests.

**Known visual issues I am aware of** (not exhaustive; do your own review in step 8a):
- **RTL / physical classes still in markup:** `mr-2` on the month label and `text-left` on a table
  header (`TransactionsPage.jsx`), `pr-4` and `ml-2` in the Dashboard category list, hard
  `text-right` in several places. Use logical equivalents (see section 4).
- **`dir="rtl"` is on `<html>`.** Earlier, the sidebar flipped to the left because layout code had
  assumed `dir` was set lower down: fixed in `b409c8f` by using `md:flex-row` (the first child sits on
  the right in RTL) and the logical `md:border-e`. Keep that in mind when restructuring the layout:
  do not add `flex-row-reverse` or physical borders.
- **Dialog close button** uses the logical `end-4 top-4` (fixed in `cca866d`). The dialog content
  itself is centred with `left-1/2 ... -translate-x-1/2`, which is correct for centring.
- **Tokens from F19 are minimal** and the rest of the app does not use them (it uses raw Tailwind
  colours), so the palette is not centralised.
- **`ui/card.jsx`:** `CardTitle` has an `eslint-disable-next-line jsx-a11y/heading-has-content` because
  the heading content arrives through props. Keep it if you keep the pattern.
- **Plain-text states:** loading, empty and error states are unstyled gray/red text.
- **Mixed dialog systems:** Radix `Dialog` (ui/dialog.jsx) and the hand-written `ConfirmDialog` with its
  own CSS look different.
- **Logout button** is styled with an inline style object.
- **Fixed pie size** (300x300) on the Dashboard; `ResponsiveContainer width="100%"` elsewhere.
- **Typography:** system `Arial`; no Hebrew-tuned font, little hierarchy between page titles.
- **`cn()`** only joins strings, so conflicting Tailwind classes are not merged; `Button` works around
  this by checking whether the caller passed a `bg-*` class.

---

## 4. Rules the redesign must respect

1. **Styling and layout only.** Do not change logic, data handling, `firestore.rules`, money storage
   (`amountAgorot` and the legacy `amount` field), importer parsing and ID logic, or routes.
2. **RTL:** use logical properties: `ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`,
   `text-start`/`text-end`, `border-s`/`border-e`, `rounded-s-*`/`rounded-e-*`. Do not use
   `left`/`right`-based classes for anything that should mirror in RTL. (Centring with
   `left-1/2 -translate-x-1/2` is fine.) Check every new layout with the document in RTL.
3. **Keep accessibility and test hooks.** Keep all existing `aria-*` attributes, `role`s, label
   associations (`htmlFor`/`id`), `name` attributes, `type` attributes and the Hebrew user-facing
   strings that tests rely on. Tests also select by some class names, so changing them can break a test:
   `.confirm` (ConfirmDialog), `.text-green-600` / `.text-red-500` (amount/type colours in
   `TransactionRow`), `button.text-amber-600` (missing-category button), `.font-semibold` (the merchant name in the `TransactionRow` card), the
   `underline` class on the login resend button, `bg-green-600` (the save button in the
   `TransactionDialog` test), and the
   `bg-primary` / `border-input` / `bg-background` classes asserted in `ui/button.test.js`. Other tests
   use ids such as `#selected-month` and `#search-text`, `form`, `input[name=...]` and table structure
   (`tbody tr td:first-child`).
   If a test must change because markup changed, change **only the selector**, never the behaviour
   assertion, and explain it in the commit message.
4. **Comments in English only. No Hebrew inside code** (identifiers, comments, test data). Hebrew is
   fine in user-facing strings. The stored values in `src/constants.js` (`TYPE.INCOME`, `TYPE.EXPENSE`,
   `UNCATEGORIZED`) are Hebrew strings written to Firestore and **must stay unchanged**.
5. **Money display always goes through `formatMoney` in `src/lib/money.js`.** Never format agorot or
   shekels by hand in markup.
6. **`CI=true npm run build` must pass with no warnings** (CI turns lint warnings into errors). Also keep
   `npm test` and `npm run test:rules` green.
7. If you add a dependency (for example a font package), say so before you do, and report any
   unrelated `package-lock.json` change.

---

## 5. Working agreements with the user

- **The user writes in Hebrew and wants replies in Hebrew, right-aligned (RTL).** Code comments stay
  in English only.
- **One commit per finding or step.** Before each commit run `npm test`, `npm run test:rules` and
  `CI=true npm run build`. Commit messages end with the attribution line the harness gives you.
- **Do not deploy and do not touch production data.** The user deploys manually:
  `npm run build && firebase deploy --only hosting`.
- **Stop and ask before any change that is not styling.**
- **One session per directory.** Do not run two Claude sessions in this folder at the same time (an
  earlier session saw another session's uncommitted work appear in the tree). Run `git status` and
  `git log --oneline -5` before you start and confirm the tree is clean.
- When a task has a "plan first" step, wait for approval before implementing.

---

## 6. Commands

| Command | Purpose |
|---|---|
| `npm start` | Dev server on http://localhost:3000 (uses the real Firebase project from `src/firebase.js`; sign-in is required to see the app) |
| `npm test` | Jest through react-scripts. Use `CI=true npm test` for a single non-watch run. Tests run with `TZ=Asia/Jerusalem` (see `src/jestGlobalSetup.js`) |
| `npm run test:rules` | Firestore rules tests. Starts the Firestore emulator through `firebase-tools` (a dev dependency) on port 8185 and runs `node --test tests/rules/*.test.js` |
| `CI=true npm run build` | Production build; must compile with no warnings |

---

## 7. Open items that are NOT part of the redesign

List only. Do not work on these unless the user asks.

- **Cleanups:** F33 (restrict the Firebase API key), F34 (move the Python files to `/ml`), F36 (README
  is out of date, for example it still says there are no tests and that the rules are not in the repo),
  F37, and old pre-F6 duplicate transactions in existing data.

---

## 8. The redesign task

The user thinks the app looks unattractive and wants a visual redesign.

**The user may attach screenshots of the current UI and inspiration. If they are missing, ask for them
before step (b).** (`screenshots/` in the repo has four old README screenshots; they may be out of date.)

### Required process

**(a) Review the current UI.** Look at every page (Login, Dashboard, Transactions including its three
dialogs and the import result, Categories, Analytics) and list weaknesses: spacing, typography, colours,
hierarchy, contrast, mobile layout, charts, empty/loading/error states. Use the screenshots if you have
them; you cannot see the running app yourself unless you can run it.

**(b) Propose TWO design directions.** For each, give:
- Tailwind colour tokens (names and values; extend `tailwind.config.js`, keep `primary`, `input`,
  `background` working),
- a Hebrew-friendly font, for example **Heebo** or **Assistant**, and how it loads without breaking the
  build. Options: a `<link>` to Google Fonts in `public/index.html` (no dependency change), or a
  self-hosted package such as `@fontsource/heebo` (a new dependency: ask first and report the lockfile
  diff). Add a system-font fallback stack,
- a spacing and border-radius scale, card style, button style (and the `Button` variants),
- a chart palette (that is `CHART_COLORS` in `src/constants.js`; it needs enough contrast between slices
  and distinct income/expense colours, and should work with colour-blind viewers),
- the look of the sidebar, the dashboard and the transaction list (cards on mobile, table on desktop),
- optionally a dark-mode proposal if it is cheap (Tailwind `darkMode`, tokens as CSS variables).

**(c) WAIT for the user's choice.** Do not implement before they pick a direction.

**(d) Implement in small commits**, in this order:
1. Design tokens and font (`tailwind.config.js`, `index.css`, `public/index.html`).
2. Base `ui/` components (button, card, input, label, dialog) and `ConfirmDialog`.
3. Layout and sidebar (`MainLayout`, including the logout button and the mobile menu).
4. Login.
5. Dashboard and charts.
6. Transactions page, `TransactionRow` and `TransactionDialog`.
7. Categories and Analytics.
8. Loading, error and empty states (`PageState`; the states described in section 3).

After each step:
- run `npm test`, `npm run test:rules` and `CI=true npm run build`,
- **tell the user which pages and viewport sizes to check by eye**, because tests cannot verify
  appearance. For example: "Dashboard at 375 px, 768 px and 1280 px, in RTL; open the Add dialog; check
  the loading state by throttling the network". Be explicit about what could not be verified without a
  browser.
