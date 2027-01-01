import hashlib
import json
import os
import re

import pytest

from build_db import build, main
from validate import SCRIPTS, ContentError

JOINED = "\u0935\u093e\u0930\u094d\u200d\u092f\u093e"


def edit(root, name, old, new):
    path = root / "content" / "aartis" / name
    text = path.read_text(encoding="utf-8")
    assert old in text
    path.write_text(text.replace(old, new), encoding="utf-8")


def app_file(root, name, text):
    path = root / "app" / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def content(root):
    return json.loads((root / "dist" / "content.json").read_text(encoding="utf-8"))


def aartis(root):
    return {a["id"]: a for a in content(root)["aartis"]}


@pytest.fixture
def made(sample_root):
    def make(release=False):
        build(sample_root, release=release)
        return aartis(sample_root)
    return make


def verify(root, name):
    edit(root, name, "verified: false", "verified: true")


def add_override(root, script, verified, verses="[]"):
    path = root / "content" / "aartis" / "karpur-gauram.yaml"
    with path.open("a", encoding="utf-8") as handle:
        handle.write(f"\noverrides:\n  {script}:\n    verified: {verified}\n    verses: {verses}\n")


def test_content_json_shape(sample_root, made):
    marathi = made()["sample-marathi"]
    assert set(marathi) == {"id", "title", "roman_title", "aliases", "deity",
                            "language", "source", "festivals", "latin", "texts"}
    assert list(marathi["texts"]) == ["Deva"]
    assert marathi["texts"]["Deva"]["verses"] == [
        {"text": "नमूना ओळ एक", "refrain": True}, {"text": "नमूना ओळ दोन", "refrain": False}]
    assert marathi["texts"]["Deva"]["verified"] is False
    assert marathi["festivals"] == ["sample-festival"]
    orders = [d["sort_order"] for d in content(sample_root)["deities"]]
    assert orders == sorted(orders)
    assert re.fullmatch("[0-9a-f]{12}", content(sample_root)["version"])


def test_sanskrit_has_nine_scripts(made):
    assert sorted(made()["karpur-gauram"]["texts"]) == sorted(SCRIPTS)


def test_stored_text_keeps_joiners(sample_root, made):
    edit(sample_root, "sample-marathi.yaml", "नमूना ओळ एक", JOINED)
    assert made()["sample-marathi"]["texts"]["Deva"]["verses"][0]["text"] == JOINED


def test_release_leaves_out_unverified(sample_root, made):
    verify(sample_root, "sample-marathi.yaml")
    assert list(made(release=True)) == ["sample-marathi"]


def test_release_omits_unverified_sanskrit_script(sample_root, made):
    verify(sample_root, "karpur-gauram.yaml")
    path = sample_root / "content" / "aartis" / "karpur-gauram.yaml"
    path.write_text(re.sub("(?m)^source: .*$", "source: a checked book", path.read_text(encoding="utf-8")), encoding="utf-8")
    add_override(sample_root, "Gujr", "true")
    assert sorted(made(release=True)["karpur-gauram"]["texts"]) == ["Deva", "Gujr"]


def test_override_replaces_generated_text(sample_root, made):
    add_override(sample_root, "Taml", "false", "[{refrain: false, text: சோதனை}]")
    assert made()["karpur-gauram"]["texts"]["Taml"]["verses"] == [{"text": "சோதனை", "refrain": False}]


def test_release_with_nothing_verified_fails(sample_root):
    with pytest.raises(ContentError) as caught:
        build(sample_root, release=True)
    assert "nothing verified" in caught.value.errors[0]
    assert not (sample_root / "dist").exists()


def test_app_files_are_copied_and_stale_ones_removed(sample_root):
    app_file(sample_root, "js/app.js", "// one")
    build(sample_root)
    assert (sample_root / "dist" / "js" / "app.js").read_text() == "// one"
    (sample_root / "app" / "js" / "app.js").unlink()
    build(sample_root)
    assert not (sample_root / "dist" / "js" / "app.js").exists()


def test_version_changes_when_a_verse_or_app_file_changes(sample_root):
    app_file(sample_root, "index.html", "one")
    seen = []
    for change in (lambda: None, lambda: None,
                   lambda: edit(sample_root, "sample-marathi.yaml", "नमूना ओळ एक", "नमूना ओळ तीन"),
                   lambda: app_file(sample_root, "index.html", "two")):
        change()
        build(sample_root)
        seen.append(content(sample_root)["version"])
    assert seen[0] == seen[1]
    assert len(set(seen)) == 3


def test_sw_lists_every_built_file_with_relative_paths(sample_root):
    app_file(sample_root, "index.html", "page")
    app_file(sample_root, "fonts/a.ttf", "font")
    app_file(sample_root, "sw.js", 'const VERSION = "__VERSION__";\nconst FILES = __FILES__;\n')
    build(sample_root)
    text = (sample_root / "dist" / "sw.js").read_text(encoding="utf-8")
    assert content(sample_root)["version"] in text
    files = json.loads(text.split("const FILES = ")[1].rstrip(";\n"))
    assert sorted(files) == ["content.json", "fonts/a.ttf", "index.html"]
    for name, digest in files.items():
        assert digest == hashlib.sha256((sample_root / "dist" / name).read_bytes()).hexdigest()


def test_hidden_files_are_not_published(sample_root):
    app_file(sample_root, "index.html", "page")
    app_file(sample_root, ".DS_Store", "junk")
    app_file(sample_root, "js/.cache/x.js", "junk")
    build(sample_root)
    assert sorted(p.name for p in (sample_root / "dist").rglob("*") if p.is_file()) == ["content.json", "index.html"]


def test_failed_build_keeps_previous_dist(sample_root):
    build(sample_root)
    before = (sample_root / "dist" / "content.json").read_bytes()
    edit(sample_root, "sample-marathi.yaml", "deity: ganesha", "deity: nobody")
    with pytest.raises(ContentError):
        build(sample_root)
    assert (sample_root / "dist" / "content.json").read_bytes() == before


def test_locked_dist_changes_nothing(sample_root, monkeypatch, capsys):
    build(sample_root)
    before = (sample_root / "dist" / "content.json").read_bytes()
    edit(sample_root, "sample-marathi.yaml", "नमूना ओळ एक", "नमूना ओळ तीन")
    real = os.replace

    def replace(source, target):
        if os.path.basename(source) == "site":
            raise PermissionError("locked")
        real(source, target)

    monkeypatch.setattr(os, "replace", replace)
    assert main(["--root", str(sample_root)]) == 1
    assert "locked" in capsys.readouterr().err
    assert (sample_root / "dist" / "content.json").read_bytes() == before
    assert [p.name for p in sample_root.iterdir() if p.name.startswith(".build")] == []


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


def test_each_aarti_carries_its_words_in_english_letters_for_search(sample_root):
    build(sample_root)
    for aarti in content(sample_root)["aartis"]:
        assert aarti["latin"] and aarti["latin"].isascii()


def test_a_deity_may_have_a_marathi_name(sample_root):
    deities = sample_root / "content" / "deities.yaml"
    deities.write_text(deities.read_text(encoding="utf-8").replace("name: Shiva,", 'name: Shiva, mr: "शंकर",'), encoding="utf-8")
    build(sample_root)
    assert {d.get("mr") for d in content(sample_root)["deities"]} >= {"शंकर"}
