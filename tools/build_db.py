"""Build content.db from the YAML files. See CLAUDE.md sections 7 and 8."""

import argparse
import hashlib
import json
import os
import shutil
import sqlite3
import sys
import tempfile
from contextlib import closing
from pathlib import Path

from transliterate import to_script
from validate import SCRIPTS, ContentError, Verse, load_content, validate

MIN_APP_VERSION = "1.0.0"

SCHEMA = """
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
"""


def searchable(text):
    """Joiners would split a word in two in the index, so drop them there."""
    return text.replace("\u200c", "").replace("\u200d", "")


def texts_for(aarti, release):
    """(script, title, verses, verified) for every script to be stored."""
    if release and not aarti.verified:
        return []
    texts = [(aarti.script, aarti.title, aarti.verses, aarti.verified)]
    if aarti.language != "sa":
        return texts
    for script in SCRIPTS:
        if script == aarti.script:
            continue
        override = aarti.overrides.get(script)
        verified = bool(override and override.verified)
        if release and not verified:
            continue
        verses = (override and override.verses) or [
            Verse(to_script(v.text, script), v.refrain) for v in aarti.verses]
        texts.append((script, to_script(aarti.title, script), verses, verified))
    return texts


def _insert_aarti(db, aarti, texts):
    db.execute(
        "INSERT INTO aarti VALUES (?, ?, ?, ?, ?, ?)",
        (aarti.id, aarti.deity, aarti.title, aarti.roman_title, aarti.language, aarti.source))
    for script, title, verses, verified in texts:
        text_id = db.execute(
            "INSERT INTO aarti_text (aarti_id, script, title, verified) VALUES (?, ?, ?, ?)",
            (aarti.id, script, title, int(verified))).lastrowid
        db.executemany(
            "INSERT INTO verse (aarti_text_id, seq, text, is_refrain) VALUES (?, ?, ?, ?)",
            [(text_id, seq, v.text, int(v.refrain)) for seq, v in enumerate(verses, 1)])
    for festival in dict.fromkeys(aarti.festivals):
        db.execute("INSERT OR IGNORE INTO festival VALUES (?, ?)", (festival, festival))
        db.execute("INSERT INTO aarti_festival VALUES (?, ?)", (aarti.id, festival))
    db.execute(
        "INSERT INTO aarti_search VALUES (?, ?, ?, ?)",
        (aarti.id,
         searchable("\n".join(title for _, title, _, _ in texts)),
         "\n".join([aarti.roman_title, *aarti.aliases]),
         searchable("\n".join(v.text for _, _, verses, _ in texts for v in verses))))


def write_db(path: Path, deities, aartis, release: bool) -> None:
    path.unlink(missing_ok=True)
    with closing(sqlite3.connect(path)) as db, db:
        db.executescript(SCHEMA)
        db.executemany(
            "INSERT INTO deity VALUES (?, ?, ?)",
            [(d.id, d.name, d.sort_order) for d in deities])
        for aarti in aartis:
            texts = texts_for(aarti, release)
            if texts:
                _insert_aarti(db, aarti, texts)


def _replace_all(work, moves):
    """Move every file into place, or leave all targets as they were."""
    backups = []
    for number, (_, target) in enumerate(moves):
        backup = work / f"backup-{number}" if target.exists() else None
        if backup:
            shutil.copy2(target, backup)
        backups.append(backup)
    done = []
    try:
        for (source, target), backup in zip(moves, backups):
            os.replace(source, target)
            done.append((target, backup))
    except OSError:
        for target, backup in reversed(done):
            if backup:
                os.replace(backup, target)
            else:
                target.unlink()
        raise


def build(root: Path, version: int = 1, release: bool = False) -> Path:
    deities, aartis = load_content(root / "content")
    errors = validate(deities, aartis, release)
    if not errors and not any(texts_for(a, release) for a in aartis):
        errors = ["nothing verified to release" if release else "no aartis found"]
    if errors:
        raise ContentError(errors)

    dist = root / "dist"
    assets = root / "app" / "assets" / "db"
    dist.mkdir(parents=True, exist_ok=True)
    assets.mkdir(parents=True, exist_ok=True)
    out = dist / f"content-{version}.db"
    # Everything is written beside its target first; a failed swap is rolled back.
    with tempfile.TemporaryDirectory(dir=dist) as work:
        work = Path(work)
        write_db(work / out.name, deities, aartis, release)
        manifest = {
            "version": version,
            "min_app_version": MIN_APP_VERSION,
            "file": out.name,
            "sha256": hashlib.sha256((work / out.name).read_bytes()).hexdigest(),
        }
        (work / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        shutil.copyfile(work / out.name, work / "content.db")
        _replace_all(work, [
            (work / "content.db", assets / "content.db"),
            (work / out.name, out),
            (work / "manifest.json", dist / "manifest.json"),
        ])
    return out


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Build the aarti content database.")
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--version", type=int, default=1)
    parser.add_argument("--release", action="store_true")
    args = parser.parse_args(argv)
    try:
        out = build(args.root, args.version, args.release)
    except ContentError as error:
        print("\n".join(error.errors), file=sys.stderr)
        return 1
    except OSError as error:
        print(f"could not write the outputs, nothing was changed: {error}", file=sys.stderr)
        return 1
    print(f"built {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
