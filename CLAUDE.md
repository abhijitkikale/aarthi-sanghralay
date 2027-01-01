# CLAUDE.md: Aarti App

## 1. What we are building

An offline-first web app, installable on Android and iOS phones, that stores Hindu aartis and shows each one in its proper regional script. It is hosted on GitHub Pages, like the owner's other apps.

The long-term aim is a complete collection. Version 1 starts with 20 to 30 popular aartis.

## 2. Rules that must never be broken

1. **No script conversion for non-Sanskrit aartis.** A Marathi aarti is always shown in Devanagari, a Gujarati one always in Gujarati script, and so on.
2. **Only Sanskrit follows the user.** Sanskrit texts appear in the script of the user's preferred or native language. The default is Devanagari.
3. **No conversion on the phone.** Sanskrit script versions are generated at build time and proofread.
4. **Never write aarti text from memory.** Text comes only from source files the owner supplies or approves. If text is missing, leave it missing and say so.
5. **Unicode text only.** No images of text and no legacy fonts such as Kruti Dev.
6. **Core features work with no network** after the first visit.
7. **No account, login, ads or tracking** in version 1.

## 3. Technology

| Part | Choice |
|---|---|
| App | Plain HTML, CSS and JavaScript (ES modules). No framework and no bundler |
| Offline and install | `manifest.webmanifest` and a service worker (`sw.js`) |
| Content | `content.json`, generated at build time |
| Favourites, history, settings | On the phone, in `localStorage`. Every key starts with `aarti.` |
| Content pipeline | Python 3.11+, `PyYAML`, `aksharamukha`, `pytest` |
| App tests | `node --test`, no packages |
| Hosting | GitHub Pages, published by GitHub Actions |

- Check current package documentation before adding a dependency, and pin versions.
- Every address inside the app is relative, because Pages serves it from a sub-folder.
- Set a strict Content-Security-Policy. No inline script or style, and nothing loaded from another site.
- The owner's apps share one web origin (`abhijitkikale.github.io`), so they share browser storage. Cache names start with `aarti-`, and the app deletes only its own caches.

## 4. Repository layout

```
aarti sanghralay/
  CLAUDE.md
  app/               # source of the web app
    index.html
    sw.js
    manifest.webmanifest
    css/
    js/
    fonts/
    icons/
  content/
    aartis/          # one YAML file per aarti
    deities.yaml
  tools/
    build_db.py
    transliterate.py
    validate.py
    tests/
  tests/             # JavaScript tests
  dist/              # built site, ready to publish (not committed)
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

- Ship the font files with the app. Do not load fonts from another site. Include their licence text.
- Set `lang` on each aarti's text, so that Hindi and Marathi letter forms render correctly.
- Suggest the phone's language on first launch. The user can change it in Settings.
- The interface is Marathi with English sub lines; a button on Home swaps which is the main one (`aarti.lang`). Keep all interface strings in one file, `app/js/strings.js`. Aarti text is never translated.
- The logo `app/img/logo.webp` is the one picture with text in it, made at the owner's request.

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

The repository is public, so anyone can read a committed file. Commit a content file only when its licence allows it and it has been proofread.

## 7. Content file

`content.json` is generated and read-only in the app.

```json
{ "version": "3f9a1c0b7d2e",
  "deities": [{ "id": "shiva", "name": "Shiva", "sort_order": 1 }],
  "aartis": [{
    "id": "shankar-lavthavti", "title": "...", "roman_title": "...",
    "aliases": [], "deity": "shiva", "language": "mr",
    "source": "...", "festivals": [],
    "texts": { "Deva": { "title": "...", "verified": true,
                         "verses": [{ "text": "...", "refrain": false }] } }
  }] }
```

A non-Sanskrit aarti has one entry in `texts`. A Sanskrit aarti has one for each supported script.

Favourites and history live only on the phone. A content update must never touch them.

## 8. Content pipeline

`python tools/build_db.py` does this:

1. Load and validate every YAML file.
2. Normalise text to Unicode NFC, keeping zero-width joiners.
3. For Sanskrit, generate each script with `aksharamukha`, then apply overrides.
4. Copy `app/` to `dist/` and write `dist/content.json`.
5. Stamp a version, taken from a hash of the files, into `content.json` and `sw.js`.

Validation fails on: a duplicate id, an unknown deity or language, empty verses, characters from the wrong script, a missing source, or `licence: unknown` in a release build.

A release build (`--release`) includes only verified texts. An unverified Sanskrit script falls back to Devanagari.

Tamil needs special care, because its basic script lacks several Sanskrit sounds. Use marked or extended letters and have a reader check them.

## 9. Screens

1. **Onboarding:** choose preferred language. Explain that it changes Sanskrit texts only.
2. **Home:** search box, deity and festival filters, aarti list. Each row shows title, deity and language.
3. **Reader:** title, verses, refrain highlighted, A− and A+ buttons, favourite, auto-scroll. Keep the screen awake while reading.
4. **Favourites:** the user's own playlists (`aarti.playlists`; the old `aarti.favourites` is read once and left in place), drag to reorder, shared as a link `#/shared/<ids>/<name>` that asks before adding. Swiping in the reader turns to the next or previous aarti of the list it was opened from. Calendar is shown as "Soon"; Music was dropped.
5. **Settings:** preferred language, text size, content version, sources and licences.

Search matches native script, Roman title and aliases, so `sukhkarta` finds सुखकर्ता. It normalises the query to NFC and ignores zero-width joiners.

## 10. Look and feel

The owner's layout: deep navy with gold, a lamp and temple picture on Home, and aarti text on a cream card. There is one theme.

| Token | Value |
|---|---|
| Background | `#06153A` to `#0B2466` |
| Card | `#122E6E` |
| Gold (icons, lines, current item) | `#F6C453` |
| Text | `#F6F1E4` |
| Muted text | `#B8C4E4` |
| Reading card | `#F5EAD3`, text `#2A1A12` |
| Refrain | `#9A3412` |

- Card radius 14, chips pill-shaped, touch targets at least 44.
- Reader text is centred, default size 21, range 17 to 31, line height 1.9.
- Respect the system text size.
- On opening, the home lamp's flames flicker, the buttons drop into place and a shankh sounds (switch beside the title, `aarti.sound`). The app offers to add itself to the home screen, as the gym app does.
- Features not built yet show as "Soon" and cannot be tapped.

## 11. Updates

- The service worker saves every file of one version together, and serves from that copy.
- A new version downloads in the background. The app then offers **Update now** or **Later**, as the gym app does.
- If any file fails to download, the current version stays.
- If the saved copy has been cleared, the app fetches it again when online.

## 12. Testing

- Python: validation rules, transliteration snapshots, the built `content.json`.
- JavaScript: script selection (Sanskrit follows preference, others do not), search for words with vowel signs, stored settings, service worker install and clean-up.
- In a browser: the reader in every bundled script, 320 px width, large text.
- Manual: one real Android phone, offline, with large system text.

## 13. Milestones

| Step | Deliverable | Done when |
|---|---|---|
| 1 | Pipeline | The build and tests pass with sample files (done) |
| 2 | Home and reader in Devanagari | An aarti opens offline on a phone |
| 3 | Onboarding and Sanskrit scripts | Changing language changes only Sanskrit texts |
| 4 | Search, filters, favourites, auto-scroll, settings | Roman and native searches both work |
| 5 | Updates | A bad or partial download leaves the app working |
| 6 | Release | Only verified texts included |

Audio with line highlighting comes after version 1, and only with licensed recordings.

## 14. How to work in this repository

- Before each milestone, give a short plan and wait for approval.
- Work on one milestone at a time, with tests.
- Run `pytest` and `node --test` before calling a step done.
- Keep files small and code simple. Add no dependency without saying why.
- Ask when a requirement is unclear.

## 15. Open questions for the owner

- The app is "Aarthi Sanghralay" (from the owner's layout). The GitHub repository name?
- Which 20 to 30 aartis come first?
- May the texts from the supplied Marathi PDF be published? It carries a copyright line from its publisher.
