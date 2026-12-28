# 💰 Budget Tracker

A personal finance tracker for managing expenses and income with **credit card import**, **visual analytics**, and a list of **recurring charges**.  
Built with **React + Firebase**.

---

## ✨ Features
- 📂 **Credit Card Import (Isracard / Max)** – automatically converts Excel statements into monthly transactions.
- 🏷️ **Quick sorting** – choose a category once per merchant, with suggestions. It is remembered for the next imports.
- ➕ **Manual Transactions** – add custom expenses or income.
- 🏠 **One month at a glance** – what was spent, on what, and how much is left. It says so when a card statement is missing.
- 📊 **Analytics** for any period: spending by category, and income against spending by month.
- 🔁 **Recurring Charges** – subscriptions that could be cancelled, apart from fixed costs such as rent.
- 🔎 **Search & Filter** by text, date and category.
- 🌙 **Dark mode** – light, dark, or like the device.
- 🔐 **User Authentication** via Firebase Auth.

---

## 🖼️ Screenshots

### Dashboard
![Dashboard](./screenshots/dashboard.png)

### Transactions (Actions Page)
![Transactions](./screenshots/actions.png)

### Categories Page
![Categories](./screenshots/categories.png)

### Analytics Page
![Analytics](./screenshots/analysis.png)

---


---

## 🚀 Setup

**Requirements:** Node 18+ and a Firebase project (Auth with Email/Password + Google, and Firestore).

```bash
npm install
npm start          # dev server on http://localhost:3000
npm run build      # production build into ./build
npm test           # unit and component tests
npm run test:rules # Firestore rules tests, in the emulator
```

Firebase web config lives in `src/firebase.js`. Replace it with your own project's values and
update `.firebaserc`. Deploy with `firebase deploy --only hosting` after `npm run build`.

> The app queries Firestore directly from the browser, so **Firestore security rules must
> restrict every document to its owner** (`uid == request.auth.uid`). They are in `firestore.rules`.

## 🗂️ Data model (Firestore)

| Collection | Fields |
|---|---|
| `transactions` | `uid`, `date` (`YYYY-MM-DD`), `type` (`הכנסה` / `הוצאה`), `amountAgorot` (positive integer, 1 ILS = 100 agorot, max 1,000,000,000), `amount` (ILS number derived from `amountAgorot`; older documents only have this field), `category`, `merchant`, `source` (`isracard`/`max`), `originalDate`, `chargeDate`, `notes`, `description` (optional free text on manual entries; `merchant` is only for imported ones, because the import rules and the recurring charges use it as a key) |
| `categories` | `uid`, `name` |
| `merchantCategories` | `uid`, `merchant`, `merchantNormalized`, `category` (doc id: `<uid>_<merchant>`) |

## 📂 Credit card import

Transactions → "ייבוא קובץ אשראי", choose **Max** or **Isracard**, then upload the `.xlsx` statement
exported from the card's website. Column positions are hard-coded for the current export formats.
Importing adds only transactions that are not saved yet and never changes saved ones, so the same file, or a newer file
of the same statement, can be imported again. Rows that were deleted in the app come back. Rows with a zero or out-of-range amount are skipped.
Only `.xlsx` files up to 10 MB are accepted; the extension and the zip signature are checked before anything is parsed.

### Why `xlsx` is installed from cdn.sheetjs.com

The `xlsx` package on the npm registry stopped at 0.18.5, which has known vulnerabilities
(prototype pollution, CVE-2023-30533, fixed in 0.19.3, and a ReDoS, CVE-2024-22363, fixed in 0.20.2).
SheetJS publishes fixed releases only on its own CDN, so `package.json` points at
`https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` and `package-lock.json` pins its integrity hash.
**Do not switch it back to the npm registry** (`"xlsx": "^0.18.5"`). To upgrade, use a newer
`https://cdn.sheetjs.com/xlsx-<version>/xlsx-<version>.tgz` URL and run `npm test`: `src/lib/xlsxReader.test.js`
pins the sheet rows and parser output for a set of fixture workbooks.

## 🧠 Optional ML service

`src/category_api.py` (Flask) and `src/smart_reclassify.py` are standalone helper scripts, not part of the web app.

## 🧮 Migration: amountAgorot (done)

All `transactions` documents now have the integer `amountAgorot` (1 ILS = 100 agorot). The migration is done and
the temporary legacy fallback in `firestore.rules` has been removed: every create **and every update** of a
transaction must leave a valid `amountAgorot` (integer, 1 to 1,000,000,000). A document without it can still be read
and deleted, but it cannot be updated until it is given a valid `amountAgorot`.

The old `amount` field (ILS number) is still written alongside `amountAgorot` and is derived from it. The app reads
`amountAgorot` and only falls back to `amount` for display of documents that lack it.

The one-off script is kept for reference or for fixing stragglers. It only writes `amountAgorot`, lists documents it
skips (zero, negative, NaN, missing or out-of-range amounts), is idempotent, and is a dry run unless `--apply` is given:

```bash
export GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json
npm run migrate:amount-agorot -- --project <project-id>            # dry run
npm run migrate:amount-agorot -- --project <project-id> --apply    # write
```

Requires Node 22+. See the header of `scripts/migrate-amount-agorot.mjs` for all options.
