# Milestone 1: Content Pipeline and Schema

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `python tools/build_db.py` turns YAML aarti files into a searchable SQLite database and a manifest.

**Architecture:** Three small modules: `validate.py` loads and checks content, `transliterate.py` converts Sanskrit, `build_db.py` writes the outputs. No app code in this milestone.

**Tech Stack:** Python 3.11+ (3.13.14 on this PC), PyYAML 6.0.5, aksharamukha 2.3, pytest 9.2.0, SQLite FTS5.

**Order:** regional aartis first (Tasks 1 to 4), then Sanskrit conversion (Task 5).

**Spec:** `CLAUDE.md` (sections 4 to 8 and 12)

## Global Constraints

- Never write aarti text from memory. Tests use dummy lines, or the Karpur Gauram sample in `CLAUDE.md` section 6.
- Only `language: sa` is converted to other scripts.
- Text is normalised to NFC and keeps zero-width joiners.
- The schema is exactly the SQL in `CLAUDE.md` section 7.
- Dependencies are pinned in `tools/requirements.txt`.
- The repository root is this folder (it stands for `aarti-app/` in the spec).

## Decisions this plan adds (please check)

1. **Joiners and search:** zero-width joiners stay in the stored text but are removed from the search index. Otherwise words such as Marathi eyelash-ra forms split in two and can't be found. The app must remove them from queries too.
2. **Verifying a generated script:** it counts as verified only when the file has `overrides.<script>.verified: true`. An empty `verses` list then means "the generated text was proofread as it is".
3. **Unverified master text:** a release build leaves out the whole aarti.
4. **Search for Sanskrit:** one search row per aarti, covering every script included in the build.
5. **Sample content:** it lives in `tools/tests/fixtures/`, so `content/` holds only real aartis.

## Review Focus

1. A word with a zero-width joiner is found by search (Task 3).
2. Danda `।` and `॥` are accepted in Bengali, Gurmukhi and other scripts, although they sit in the Devanagari block (Task 2).
3. Broken YAML or a missing field reports the file name, not a traceback (Task 2).
4. A release build with nothing verified fails instead of publishing an empty database (Task 4).
5. A failed build leaves the previous outputs untouched (Task 4).

---

### Task 1: Project setup

**Files:** Create `.gitignore`, `tools/requirements.txt`, `tools/tests/conftest.py`, `tools/tests/fixtures/content/deities.yaml`, `tools/tests/fixtures/content/aartis/karpur-gauram.yaml`, `tools/tests/fixtures/content/aartis/sample-marathi.yaml`

**Produces:** pytest fixture `sample_root(tmp_path) -> Path`, a temporary copy of the fixtures laid out as a repository root.

- [ ] Run `git init`. Ignore `.venv/`, `dist/`, `__pycache__/`, `app/assets/db/`.
- [ ] Pin the three packages, then run `python -m venv .venv` and `.venv\Scripts\pip install -r tools/requirements.txt`. Expected: all install on Python 3.13. If `aksharamukha` does not, stop and report.
- [ ] `deities.yaml` is a list of `{id, name, sort_order}` with `shiva` and `ganesha`.
- [ ] `karpur-gauram.yaml` is copied from the spec. `sample-marathi.yaml` uses `language: mr`, `deity: ganesha` and dummy lines such as `नमूना ओळ एक`.
- [ ] Commit: `chore: set up content pipeline`

### Task 2: Load and validate

**Files:** Create `tools/validate.py`, `tools/tests/test_validate.py`

**Produces:**
- Dataclasses `Deity(id, name, sort_order)`, `Verse(text, refrain)`, `Override(verified, verses)`, and `Aarti` with every field of spec section 6 plus `overrides: dict[str, Override]`
- `SCRIPTS = ("Deva","Gujr","Beng","Guru","Orya","Taml","Telu","Knda","Mlym")`
- `load_content(content_dir: Path) -> tuple[list[Deity], list[Aarti]]`, raising `ContentError(errors: list[str])`
- `validate(deities, aartis, release: bool) -> list[str]`

Rules: `sa` uses master script `Deva`, `hi` and `mr` use `Deva`, and every other language code uses its own script from spec section 5. Allowed characters are the script's Unicode block, `।॥`, U+200C, U+200D, whitespace, ASCII digits and punctuation. Tamil also allows `²³⁴`.

- [ ] Write failing tests. Each changes one thing in `sample_root` and asserts that one error names the file:
  `test_samples_are_valid`, `test_duplicate_id`, `test_unknown_deity`, `test_unknown_language`, `test_empty_verses`, `test_wrong_script_character` (a Latin letter in Marathi), `test_script_does_not_match_language`, `test_missing_source`, `test_unknown_licence_fails_only_in_release`, `test_danda_allowed_in_bengali`, `test_broken_yaml_names_file`
- [ ] Run `.venv\Scripts\pytest tools/tests/test_validate.py`. Expected: FAIL.
- [ ] Implement. Normalise all text to NFC while loading, and report all errors together.
- [ ] Run again. Expected: PASS.
- [ ] Commit: `feat: load and validate aarti files`

### Task 3: Database and search, regional aartis

**Files:** Create `tools/build_db.py`, `tools/tests/test_build_db.py`

**Consumes:** `load_content`, `validate`

**Produces:** `write_db(path: Path, deities, aartis, release: bool) -> None`

- [ ] Write failing tests:
  - `test_marathi_has_one_text_row`
  - `test_sanskrit_has_devanagari_row_only` (Task 5 adds the other scripts)
  - `test_search_word_with_vowel_signs`
  - `test_search_word_with_zero_width_joiner`
  - `test_search_roman_alias`
  - `test_stored_text_keeps_joiners`
- [ ] Run. Expected: FAIL.
- [ ] Implement the spec schema. `roman` holds the Roman title and aliases. Festival ids and names come from the values used in the files.
- [ ] Run. Expected: PASS.
- [ ] Commit: `feat: build content database with search`

### Task 4: Release build and outputs

**Files:** Modify `tools/build_db.py`, `tools/tests/test_build_db.py`

**Produces:**
- `build(root: Path, version: int = 1, release: bool = False) -> Path`
- CLI: `python tools/build_db.py [--root PATH] [--version N] [--release]`
- Manifest keys: `version`, `min_app_version` (`"1.0.0"`), `file`, `sha256`

- [ ] Write failing tests:
  - `test_manifest_hash_matches_file`
  - `test_database_copied_to_app_assets`
  - `test_release_excludes_unverified_aarti`
  - `test_release_with_nothing_verified_fails`
  - `test_failed_build_keeps_previous_outputs`
- [ ] Run. Expected: FAIL.
- [ ] Implement. Build into a temporary file, then move it into place with `os.replace`. Exit code 1 with the error list on failure.
- [ ] Run `.venv\Scripts\pytest tools/tests` and `.venv\Scripts\python tools/build_db.py --root <temporary copy of the fixtures>`. Expected: all pass, and `dist/content-1.db` and `dist/manifest.json` exist.
- [ ] Commit: `feat: add release build and manifest`

### Task 5: Sanskrit scripts

**Files:** Create `tools/transliterate.py`, `tools/tests/test_transliterate.py`. Modify `tools/build_db.py`, `tools/tests/test_build_db.py`

**Produces:** `to_script(text: str, script: str) -> str`, where `script` is one of `SCRIPTS`.

- [ ] Check the current aksharamukha documentation for the Tamil options that mark the missing sounds (spec section 8).
- [ ] Write failing tests: `test_deva_is_unchanged`, `test_output_stays_in_target_script` (all eight other scripts, using `validate`'s character rule), `test_tamil_keeps_sound_distinctions` (क ख ग घ give four different outputs), `test_snapshots` (Karpur Gauram in each script).
- [ ] Run. Expected: FAIL.
- [ ] Implement over `aksharamukha.transliterate.process`.
- [ ] Run. Expected: PASS. Snapshots record current output, they do not prove it is correct. A reader still has to proofread each script.
- [ ] Write failing database tests, then make `write_db` add the other eight scripts: `test_sanskrit_has_nine_text_rows` (replaces the Devanagari-only test), `test_override_replaces_generated_text`, `test_search_sanskrit_in_gujarati_script`, `test_release_omits_unverified_sanskrit_script`.
- [ ] Commit: `feat: convert Sanskrit text to regional scripts`

## Not in this milestone

Flutter is not installed on this PC, so it has to be set up before milestone 2. `flutter analyze` and `flutter test` do not apply until then.
