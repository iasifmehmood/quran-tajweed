# Comparison of Words — الفاظ کا تقابلی جائزہ

Search the *Comparative Study of Words* database by Arabic word, root, reference,
Urdu/English word or explanation, study each word group, and download the
**Comparison of Words** Excel report in the same format as
`reference/Comparison_of_Words_Formatted.xlsx`.

Stack: React (Vite) · Node.js (Express) · SQLite (`node:sqlite`) · Docker.

## Run with Docker

```bash
docker compose up -d --build
```

Open http://localhost:9000.

## Updating the data

The spreadsheet is the source of truth:
`data/Comparative Study of Words Database.xlsx`.

### From the app (Update data)

1. Click **Update data** (top right) and choose the updated workbook.
2. Enter the upload key: `UPLOAD_KEY` in the `.env` file next to
   `docker-compose.yml`. Change it there and run `docker compose up -d` to
   apply. If it is empty, the button is hidden and uploads are disabled.
3. **Check file** validates the workbook and shows the current and new group
   and word counts. Nothing is changed yet.
4. **Replace all data** deletes all current groups and words and saves the
   uploaded ones, in one step. If anything fails, the old data stays.

- The uploaded file becomes the new
  `data/Comparative Study of Words Database.xlsx`.
- The previous workbook is kept in `data/backups/`.
- The first sheet must keep the same header row (`Serial#`, `Word English`, …,
  `Translation English`). Any number of groups and rows is fine.
- Report selections made before an upload are cleared, because group numbering
  changes.

### By replacing the file

1. Replace `data/Comparative Study of Words Database.xlsx` (same name).
2. Restart: `docker compose restart`.

On startup the server re-imports whenever the workbook has changed. To force an
import without restarting:

```bash
docker compose exec app npm run import
```

### Data is kept exactly as entered

- Every cell is stored as the text Excel displays: spaces, spellings, harakat,
  `-` references and other inconsistencies are kept as they are.
- References that Excel saved as times (`14:24`, `12:27`) are stored as
  displayed.
- Every non-empty cell of each row, including stray columns such as K, is kept
  in `raw_json` and shown under "Study explanations".
- Search uses separate normalized columns, so `اعوذ` finds `أَعُوذُ` and `عوذ`
  finds root `ع و ذ`. The original text is never changed.

## Search types

| Type | Example | Matches |
|---|---|---|
| Arabic word | `اعوذ` | Arabic word, with or without harakat |
| Root | `ع و ذ` / `عوذ` | Root, ignoring spaces |
| Reference | `2:67`, `2` | Exact ayah, or a whole surah |
| Urdu word / English word | `پناہ` / `Refuge` | The group's headword |
| Explanation | `Shelter` | Inside the Urdu/English explanations |

A search returns whole groups, so every word being compared is shown together.
Click an Arabic word, root or reference in a card to search for it.

## Report

Tick **Add to report** on the groups you want (or **Add all to report**), set the
date, and press **Download Excel**. Groups appear in the order you picked them and
are numbered 1..n, like the sample.

## Local development (without Docker)

Requires Node 22.5+.

```bash
cd server && npm install && npm run dev      # API on :3000
cd client && npm install && npm run dev      # UI on :5173 (proxies /api)
```

## Layout

```
data/                 workbook (source of truth) + generated words.db
reference/            the formatted report used as the visual spec
server/src/import.js  xlsx → SQLite import
server/src/upload.js  "Update data" upload endpoint
server/src/report.js  Excel report generator
server/src/repo.js    search queries
server/src/index.js   Express API + static client
client/src/           React UI
```
