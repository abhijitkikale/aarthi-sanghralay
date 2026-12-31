# Milestone 2: Home and Reader Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A published web app that lists the aartis and opens one in Devanagari on a phone with no network.

**Architecture:** `tools/build_db.py` copies `app/` to `dist/` and writes `dist/content.json`. Plain ES modules render two views chosen by the URL hash. A service worker saves each version as a whole.

**Tech Stack:** HTML, CSS, ES modules, service worker, Python 3.11+, pytest, `node --test`, GitHub Actions.

**Spec:** `CLAUDE.md`

## Global Constraints

- No framework, bundler or JavaScript package. No inline script or style.
- All addresses relative. Cache names start with `aarti-`, storage keys with `aarti.`.
- Never write or "correct" aarti text. Do not commit a content file that is not cleared (spec 6).
- Colours, radius 14, pill buttons, touch targets 44, reader size 21 (17 to 31), line height 1.9 (spec 10).
- Every aarti text element has `lang` set to the aarti's language.

## Not in this milestone

Search, filters, favourites, history, auto-scroll, Settings, onboarding, other scripts' fonts.

## Review Focus

1. Another app on the same origin clears all caches: the next online open saves the files again.
2. A new version is half downloaded: the old one keeps working.
3. A long Marathi line on a 320 px screen with large system text: it wraps, with no sideways scroll.
4. A link to an aarti id that no longer exists: the home list, not a blank page.
5. Storage blocked, or a stored text size that is not a number: size 21, and the reader still works.

---

### Task 1: Build writes the site instead of a database

**Files:**
- Modify: `tools/build_db.py`, `.gitignore`
- Test: `tools/tests/test_build_db.py`, `tools/tests/test_review_fixes.py`

**Interfaces:**
- Consumes: `load_content(content_dir)`, `validate(deities, aartis, release)`, `texts_for(aarti, release)`
- Produces: `build(root: Path, release: bool = False) -> Path` (returns `dist/`); `content.json` as in spec 7, deities sorted by `sort_order`; in `dist/sw.js`, `__VERSION__` becomes a 12-character hash and `__FILES__` a JSON list of relative paths

- [ ] **Step 1: Replace the database tests** with `content.json` tests: `test_content_json_shape`, `test_release_leaves_out_unverified`, `test_version_changes_when_a_verse_or_app_file_changes`, `test_sw_lists_every_built_file_with_relative_paths` (no entry starts with `/`), `test_failed_build_keeps_previous_dist`. Keep the validation tests.
- [ ] **Step 2:** Run `.venv\Scripts\python -m pytest`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** `build`. Write to a temporary folder, then swap it in as `dist/`. Remove SQLite, `--version` and `manifest.json`.
- [ ] **Step 4:** Run the tests. Expected: all PASS.
- [ ] **Step 5: Commit** `feat: build the static site and content.json`

### Task 2: Home and reader

**Files:**
- Create: `app/index.html`, `app/js/{content,prefs,strings,app}.js`
- Test: `tests/content.test.mjs`, `tests/prefs.test.mjs`
- Create: `.claude/launch.json` (serves `dist/` with `python -m http.server`)

**Interfaces:**
- Consumes: `content.json`
- Produces: `route(hash, content) -> {view: "home"} | {view: "reader", aarti}`; `textOf(aarti) -> text` (the only entry, or `Deva` for Sanskrit); `readSize(storage) -> number`; `stepSize(size, +1|-1) -> number` (step 2, held to 17 to 31)

- [ ] **Step 1: Write the failing tests:** `#/aarti/<known>` gives the reader; unknown id, empty and junk hashes give home; `textOf` for Marathi and Sanskrit; `readSize` gives 21 for missing, `"abc"`, `999` and a storage that throws; `stepSize` stops at 17 and 31.
- [ ] **Step 2:** Run `node --test`. Expected: FAIL.
- [ ] **Step 3: Implement** the modules. Home rows show title, deity and language. The reader has title, verses, refrain in the accent colour, A− and A+, a back link, and a screen wake lock. Build text with `textContent`, never `innerHTML`. If there are no aartis, say so.
- [ ] **Step 4:** Run `node --test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: home list and reader`

### Task 3: Look and font

**Files:**
- Create: `app/css/app.css`, `app/fonts/` (Noto Serif Devanagari regular and bold, with `OFL.txt`)

**Interfaces:**
- Consumes: the markup from Task 2

- [ ] **Step 1:** Ask the owner before downloading the font, naming the files, source (the Noto project on GitHub) and size.
- [ ] **Step 2: Style** to spec 10, with a dark theme through `prefers-color-scheme`. Sizes in `rem`, so system text size applies.
- [ ] **Step 3: Check in the browser** at 320 px and 390 px, light and dark, root font size 200%. Expected: no sideways scroll; conjuncts such as `क्र` and `ह्म` render in the Noto font.
- [ ] **Step 4: Commit** `feat: theme and Devanagari font`

### Task 4: Offline and install

**Files:**
- Create: `app/sw.js`, `app/manifest.webmanifest`, `app/icons/` (192 and 512 px, drawn for this app)
- Modify: `app/index.html` (CSP, manifest link, registration)
- Test: `tests/sw.test.mjs` (runs `sw.js` with stand-in `self`, `caches` and `fetch`)

**Interfaces:**
- Consumes: `__VERSION__`, `__FILES__` from Task 1
- Produces: cache `aarti-<version>`

- [ ] **Step 1: Write the failing tests:** install fetches every file with `cache: "reload"`; one failed file rejects the install; activate deletes old `aarti-` caches and leaves `small-tools-v14`; a request missing from the cache is fetched and saved again; other origins are not handled.
- [ ] **Step 2:** Run `node --test`. Expected: FAIL.
- [ ] **Step 3: Implement** `sw.js`, cache first, without `skipWaiting`. CSP: `default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'`.
- [ ] **Step 4:** Run `node --test`, then in the browser: load, stop the server, reload. Expected: tests PASS; the reader still opens; no console errors.
- [ ] **Step 5: Commit** `feat: installable and offline`

### Task 5: Publish and try on a phone

**Files:**
- Create: `.github/workflows/pages.yml` (pytest, `node --test`, `build_db.py --release`, deploy `dist/`)

**Needs from the owner first:** one aarti proofread and set to `verified: true` with a licence you accept; the repository name; a yes to create the public repository and push.

A release build with nothing verified fails on purpose.

- [ ] **Step 1: Write the workflow.**
- [ ] **Step 2: Commit** it with the cleared content file, then push after the owner's yes.
- [ ] **Step 3:** Open the Pages address on an Android phone, add it to the home screen, switch on aeroplane mode, open the aarti. Expected: it opens. This is the milestone's "done when".
