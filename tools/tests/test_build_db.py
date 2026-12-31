import hashlib
import json
import sqlite3

import pytest

from build_db import build, main, write_db
from validate import SCRIPTS, ContentError, load_content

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


def test_sanskrit_has_nine_text_rows(make_db):
    assert sorted(scripts(make_db(), "karpur-gauram")) == sorted(SCRIPTS)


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


def verify(root, name):
    edit(root, name, "verified: false", "verified: true")


def test_manifest_hash_matches_file(sample_root):
    out = build(sample_root, version=2)
    manifest = json.loads((sample_root / "dist" / "manifest.json").read_text(encoding="utf-8"))
    assert out == sample_root / "dist" / "content-2.db"
    assert manifest == {
        "version": 2, "min_app_version": "1.0.0", "file": "content-2.db",
        "sha256": hashlib.sha256(out.read_bytes()).hexdigest()}


def test_database_copied_to_app_assets(sample_root):
    out = build(sample_root)
    copy = sample_root / "app" / "assets" / "db" / "content.db"
    assert copy.read_bytes() == out.read_bytes()


def test_release_excludes_unverified_aarti(sample_root, make_db):
    verify(sample_root, "sample-marathi.yaml")
    db = make_db(release=True)
    assert db.execute("SELECT id FROM aarti").fetchall() == [("sample-marathi",)]
    assert search(db, "namunaa") == ["sample-marathi"]
    assert search(db, "karpur") == []


def test_release_with_nothing_verified_fails(sample_root):
    with pytest.raises(ContentError) as caught:
        build(sample_root, release=True)
    assert "nothing verified" in caught.value.errors[0]
    assert not (sample_root / "dist" / "manifest.json").exists()


def test_failed_build_keeps_previous_outputs(sample_root):
    build(sample_root)
    outputs = [sample_root / "dist" / "content-1.db", sample_root / "dist" / "manifest.json"]
    before = [p.read_bytes() for p in outputs]
    edit(sample_root, "sample-marathi.yaml", "deity: ganesha", "deity: nobody")
    with pytest.raises(ContentError):
        build(sample_root)
    assert [p.read_bytes() for p in outputs] == before
    assert sorted(p.name for p in (sample_root / "dist").iterdir()) == ["content-1.db", "manifest.json"]


def test_empty_content_fails(tmp_path):
    (tmp_path / "content" / "aartis").mkdir(parents=True)
    (tmp_path / "content" / "deities.yaml").write_text("[]\n", encoding="utf-8")
    with pytest.raises(ContentError):
        build(tmp_path)


def test_command_line_reports_errors(sample_root, capsys):
    assert main(["--root", str(sample_root)]) == 0
    edit(sample_root, "sample-marathi.yaml", "deity: ganesha", "deity: nobody")
    assert main(["--root", str(sample_root)]) == 1
    assert "sample-marathi.yaml" in capsys.readouterr().err


def add_override(root, script, verified, verses="[]"):
    path = root / "content" / "aartis" / "karpur-gauram.yaml"
    with path.open("a", encoding="utf-8") as handle:
        handle.write(f"\noverrides:\n  {script}:\n    verified: {verified}\n    verses: {verses}\n")


def stored(db, script):
    return db.execute(
        "SELECT v.text, t.verified FROM verse v JOIN aarti_text t ON t.id = v.aarti_text_id "
        "WHERE t.aarti_id = 'karpur-gauram' AND t.script = ? ORDER BY v.seq", (script,)).fetchall()


def test_override_replaces_generated_text(sample_root, make_db):
    add_override(sample_root, "Taml", "false", "[{refrain: false, text: சோதனை}]")
    assert stored(make_db(), "Taml") == [("சோதனை", 0)]


def test_empty_override_verifies_generated_text(sample_root, make_db):
    add_override(sample_root, "Gujr", "true")
    db = make_db()
    assert [flag for _, flag in stored(db, "Gujr")] == [1, 1]
    assert [flag for _, flag in stored(db, "Beng")] == [0, 0]


def test_search_sanskrit_in_gujarati_script(make_db):
    assert search(make_db(), "કરુણાવતારં") == ["karpur-gauram"]


def test_release_omits_unverified_sanskrit_script(sample_root, make_db):
    verify(sample_root, "karpur-gauram.yaml")
    add_override(sample_root, "Gujr", "true")
    db = make_db(release=True)
    assert sorted(scripts(db, "karpur-gauram")) == ["Deva", "Gujr"]
    assert search(db, "করুণাবতারং") == []
