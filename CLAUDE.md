# CLAUDE.md: Aarti App

## 1. What we are building

An offline-first mobile app (Android and iOS) that stores Hindu aartis and shows each one in its proper regional script.

The long-term aim is a complete collection. Version 1 starts with 20 to 30 popular aartis.

## 2. Rules that must never be broken

1. **No script conversion for non-Sanskrit aartis.** A Marathi aarti is always shown in Devanagari, a Gujarati one always in Gujarati script, and so on.
2. **Only Sanskrit follows the user.** Sanskrit texts appear in the script of the user's preferred or native language. The default is Devanagari.
3. **No conversion on the phone.** Sanskrit script versions are generated at build time and proofread.
4. **Never write aarti text from memory.** Text comes only from source files the owner supplies or approves. If text is missing, leave it missing and say so.
5. **Unicode text only.** No images of text and no legacy fonts such as Kruti Dev.
6. **Core features work with no network.**
7. **No account, login, ads or tracking** in version 1.

## 3. Technology

| Part | Choice |
|---|---|
| App | Flutter (stable channel), Dart |
| State | Riverpod |
| Content database | SQLite with FTS5, using `drift` |
| Settings | `shared_preferences` |
| Favourites and history | A separate `user.db` |
| Content pipeline | Python 3.11+, `PyYAML`, `aksharamukha`, `pytest` |
| Content hosting | Static files (GitHub Pages) |

- Check current package documentation before adding a dependency, and pin versions.
- The SQLite build must include FTS5. Do not assume the phone's system SQLite has it.
- On Windows you can build and test Android. iOS builds need macOS and Xcode.

## 4. Repository layout

```
aarti-app/
  CLAUDE.md
  app/
    lib/
      main.dart
      core/          # theme, fonts, settings, script mapping
      data/          # databases, repositories, updater
      features/
        onboarding/
        home/
        reader/
        favourites/
        settings/
    assets/
      db/content.db
      fonts/
    test/
  content/
    aartis/          # one YAML file per aarti
    deities.yaml
  tools/
    build_db.py
    transliterate.py
    validate.py
    tests/
  dist/              # generated content packs and manifest.json
```

## 5. Languages and scripts

| Preferred language | Code | Script for Sanskrit | Font |
|---|---|---|---|
| Hindi | hi | Devanagari | Noto Serif Devanagari |
| Marathi | mr | Devanagari | Noto Serif Devanagari |
| Gujarati | gu | Gujarati | Noto Serif Gujarati |
| Bengali | bn | Bengali | Noto Serif Bengali |
| Punjabi | pa | Gurmukhi | Noto Serif Gurmukhi |
| Odia | or | Odia | Noto Serif Oriya |
| Tamil | ta | Tamil | Noto Serif Tamil |
| Telugu | te | Telugu | Noto Serif Telugu |
| Kannada | kn | Kannada | Noto Serif Kannada |
| Malayalam | ml | Malayalam | Noto Serif Malayalam |

- Bundle the font files in the app. Do not download fonts at run time. Include their licence text.
- Set the text locale for each aarti, so that Hindi and Marathi letter forms render correctly.
- Suggest the phone's language on first launch. The user can change it in Settings.
- The interface is in English in version 1. Keep all interface strings in localisation files.

## 6. Source content format

One file per aarti, `content/aartis/<id>.yaml`:

```yaml
id: karpur-gauram          # stable slug, never renamed
title: कर्पूरगौरं
roman_title: Karpur Gauram
aliases: [karpur gauram karunavataram]
deity: shiva
language: sa               # original language
script: Deva               # script of the master text
festivals: []
source: "[fill in: book or page the text was checked against]"
licence: public-domain     # public-domain | permission | unknown
verified: false            # true only after the owner proofreads
verses:
  - refrain: false
    text: |
      कर्पूरगौरं करुणावतारं
      संसारसारं भुजगेन्द्रहारम्।
  - refrain: false
    text: |
      सदावसन्तं हृदयारविन्दे
      भवं भवानीसहितं नमामि॥
```

Sanskrit files may add reviewed corrections for a generated script:

```yaml
overrides:
  Taml:
    verified: false
    verses: []             # replaces the generated text when filled
```

## 7. Database

`content.db` is generated and read-only in the app.

```sql
CREATE TABLE deity (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL
);

CREATE TABLE aarti (
  id TEXT PRIMARY KEY,
  deity_id TEXT NOT NULL REFERENCES deity(id),
  title TEXT NOT NULL,
  roman_title TEXT NOT NULL,
  language TEXT NOT NULL,
  source TEXT NOT NULL
);

CREATE TABLE aarti_text (
  id INTEGER PRIMARY KEY,
  aarti_id TEXT NOT NULL REFERENCES aarti(id),
  script TEXT NOT NULL,
  title TEXT NOT NULL,
  verified INTEGER NOT NULL DEFAULT 0,
  UNIQUE (aarti_id, script)
);

CREATE TABLE verse (
  id INTEGER PRIMARY KEY,
  aarti_text_id INTEGER NOT NULL REFERENCES aarti_text(id),
  seq INTEGER NOT NULL,
  text TEXT NOT NULL,
  is_refrain INTEGER NOT NULL DEFAULT 0,
  UNIQUE (aarti_text_id, seq)
);

CREATE TABLE festival (id TEXT PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE aarti_festival (
  aarti_id TEXT NOT NULL REFERENCES aarti(id),
  festival_id TEXT NOT NULL REFERENCES festival(id),
  PRIMARY KEY (aarti_id, festival_id)
);

CREATE VIRTUAL TABLE aarti_search USING fts5(
  aarti_id UNINDEXED,
  title, roman, body,
  tokenize = "unicode61 remove_diacritics 0 categories 'L* N* M* Co'"
);
```

The `M*` category matters. Without it, FTS5 splits Indian words at vowel signs.

A non-Sanskrit aarti has one `aarti_text` row. A Sanskrit aarti has one for each supported script.

`user.db` holds `favourite(aarti_id, added_at)` and `history(aarti_id, opened_at)`. Content updates must never touch it.

## 8. Content pipeline

`python tools/build_db.py` does this:

1. Load and validate every YAML file.
2. Normalise text to Unicode NFC, keeping zero-width joiners.
3. For Sanskrit, generate each script with `aksharamukha`, then apply overrides.
4. Build `content.db` and the search index.
5. Write `dist/content-<version>.db` and `dist/manifest.json`.
6. Copy the database into `app/assets/db/`.

Validation fails on: a duplicate id, an unknown deity or language, empty verses, characters from the wrong script, a missing source, or `licence: unknown` in a release build.

A release build (`--release`) includes only verified texts. An unverified Sanskrit script falls back to Devanagari.

Tamil needs special care, because its basic script lacks several Sanskrit sounds. Use marked or extended letters and have a reader check them.

## 9. Screens

1. **Onboarding:** choose preferred language. Explain that it changes Sanskrit texts only.
2. **Home:** search box, deity and festival filters, aarti list. Each row shows title, deity and language.
3. **Reader:** title, verses, refrain highlighted, A− and A+ buttons, favourite, auto-scroll. Keep the screen awake while reading.
4. **Favourites**
5. **Settings:** preferred language, text size, theme, content version, sources and licences.

Search matches native script, Roman title and aliases, so `sukhkarta` finds सुखकर्ता.

## 10. Look and feel

| Token | Light theme |
|---|---|
| Background | `#FBF7F2` |
| Card | `#FFFFFF` |
| Text | `#2A1A12` |
| Muted text | `#6B5448` |
| Accent (buttons, refrain) | `#9A3412` |
| Card border | `#EADCCD` |

- Card radius 14, buttons pill-shaped, touch targets at least 44.
- Reader text is centred, default size 21, range 17 to 31, line height 1.9.
- Add a dark theme with the same contrast care.
- Respect the system text size.

## 11. Content updates

`manifest.json`:

```json
{ "version": 2, "min_app_version": "1.0.0",
  "file": "content-2.db", "sha256": "..." }
```

The app checks over HTTPS, downloads to a temporary file, verifies the hash and schema, then swaps it in. On any failure it keeps the current database.

## 12. Testing

- Python: validation rules, transliteration snapshots, search for words with vowel signs.
- Dart: script selection (Sanskrit follows preference, others do not), repositories, updater failure cases.
- Widget and golden tests: the reader in every bundled script.
- Manual: one real Android phone, offline, with large system text.

## 13. Milestones

| Step | Deliverable | Done when |
|---|---|---|
| 1 | Pipeline and schema | `build_db.py` and tests pass with sample files |
| 2 | Home and reader in Devanagari | An aarti opens offline on a phone |
| 3 | Onboarding and Sanskrit scripts | Changing language changes only Sanskrit texts |
| 4 | Search, favourites, settings | Roman and native searches both work |
| 5 | Content updates | A bad download leaves the app working |
| 6 | Release | Only verified texts included |

Audio with line highlighting comes after version 1, and only with licensed recordings.

## 14. How to work in this repository

- Before each milestone, give a short plan and wait for approval.
- Work on one milestone at a time, with tests.
- Run `flutter analyze`, `flutter test` and `pytest` before calling a step done.
- Keep files small and code simple. Add no dependency without saying why.
- Ask when a requirement is unclear.

## 15. Open questions for the owner

- App name?
- Which 20 to 30 aartis come first, and from which sources?
- Android first, or both platforms together?
