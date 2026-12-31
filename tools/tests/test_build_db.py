import sqlite3

import pytest

from build_db import write_db
from validate import load_content

JOINED = "\u0935\u093e\u0930\u094d\u200d\u092f\u093e"


def edit(root, name, old, new):
    path = root / "content" / "aartis" / name
    text = path.read_text(encoding="utf-8")
    assert old in text
    path.write_text(text.replace(old, new), encoding="utf-8")


@pytest.fixture
def make_db(sample_root):
    opened = []

    def make(release=False):
        path = sample_root / "content.db"
        write_db(path, *load_content(sample_root / "content"), release=release)
        opened.append(sqlite3.connect(path))
        return opened[-1]

    yield make
    for connection in opened:
        connection.close()


def search(db, query):
    rows = db.execute(
        "SELECT aarti_id FROM aarti_search WHERE aarti_search MATCH ?", (f'"{query}"',))
    return [r[0] for r in rows]


def scripts(db, aarti_id):
    rows = db.execute("SELECT script FROM aarti_text WHERE aarti_id = ?", (aarti_id,))
    return [r[0] for r in rows]


def test_marathi_has_one_text_row(make_db):
    assert scripts(make_db(), "sample-marathi") == ["Deva"]


def test_sanskrit_has_devanagari_row_only(make_db):
    assert scripts(make_db(), "karpur-gauram") == ["Deva"]


def test_verses_and_festivals_are_stored(make_db):
    db = make_db()
    rows = db.execute(
        "SELECT v.seq, v.text, v.is_refrain FROM verse v JOIN aarti_text t "
        "ON t.id = v.aarti_text_id WHERE t.aarti_id = 'sample-marathi' ORDER BY v.seq").fetchall()
    assert rows == [(1, "नमूना ओळ एक", 1), (2, "नमूना ओळ दोन", 0)]
    assert db.execute("SELECT * FROM aarti_festival").fetchall() == [
        ("sample-marathi", "sample-festival")]


def test_search_word_with_vowel_signs(make_db):
    assert search(make_db(), "नमूना") == ["sample-marathi"]


def test_search_word_with_zero_width_joiner(sample_root, make_db):
    edit(sample_root, "sample-marathi.yaml", "नमूना ओळ एक", JOINED)
    db = make_db()
    assert search(db, JOINED.replace("\u200d", "")) == ["sample-marathi"]


def test_stored_text_keeps_joiners(sample_root, make_db):
    edit(sample_root, "sample-marathi.yaml", "नमूना ओळ एक", JOINED)
    texts = [r[0] for r in make_db().execute("SELECT text FROM verse")]
    assert JOINED in texts


def test_search_roman_alias(make_db):
    assert search(make_db(), "namunaa") == ["sample-marathi"]


def test_rebuilding_replaces_the_database(make_db):
    make_db().close()
    assert make_db().execute("SELECT count(*) FROM aarti").fetchone() == (2,)
