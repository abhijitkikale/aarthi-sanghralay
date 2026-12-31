"""Build content.db from the YAML files. See CLAUDE.md sections 7 and 8."""

import sqlite3
from contextlib import closing
from pathlib import Path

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
    return [(aarti.script, aarti.title, aarti.verses, aarti.verified)]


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
