import os
import shutil
import unicodedata

import pytest

from build_db import build, main
from transliterate import to_script
from validate import SCRIPTS, ContentError, bad_characters, load_content, validate

MARATHI = "sample-marathi.yaml"


def aarti_path(root, name=MARATHI):
    return root / "content" / "aartis" / name


def edit(root, old, new, name=MARATHI):
    path = aarti_path(root, name)
    text = path.read_text(encoding="utf-8")
    assert old in text
    path.write_text(text.replace(old, new), encoding="utf-8")


def append(root, text, name=MARATHI):
    with aarti_path(root, name).open("a", encoding="utf-8") as handle:
        handle.write(text)


def problems(root, release=False):
    try:
        return validate(*load_content(root / "content"), release=release)
    except ContentError as error:
        return error.errors


def assert_reported(errors, *words):
    assert len(errors) == 1, errors
    for word in words:
        assert word in errors[0]


def test_repeated_key_is_reported(sample_root):
    append(sample_root, "verses:\n  - refrain: false\n    text: नमूना\n")
    assert_reported(problems(sample_root), MARATHI, "repeated key")


@pytest.mark.parametrize("name", ["extra.yml", "extra.yaml.txt"])
def test_unexpected_file_is_reported(sample_root, name):
    aarti_path(sample_root, name).write_text("x", encoding="utf-8")
    assert_reported(problems(sample_root), name)


@pytest.mark.parametrize("wrong", ["नम:", "नमूना ||", "नमूना |"])
def test_look_alike_punctuation_is_reported(sample_root, wrong):
    edit(sample_root, "नमूना ओळ एक", f'"{wrong}"')
    assert_reported(problems(sample_root), MARATHI, "use")


@pytest.mark.parametrize("key", ["title: नमूना आरती", "roman_title: Namuna Sample"])
def test_blank_title_is_reported(sample_root, key):
    edit(sample_root, key, key.split(":")[0] + ': ""')
    assert_reported(problems(sample_root), MARATHI, "empty")


def test_placeholder_source_blocks_release_of_verified_aarti(sample_root):
    edit(sample_root, "verified: false", "verified: true", "karpur-gauram.yaml")
    assert problems(sample_root) == []
    assert_reported(problems(sample_root, release=True), "karpur-gauram.yaml", "source")


def test_blank_override_verse_is_reported(sample_root):
    append(sample_root,
           "\noverrides:\n  Taml:\n    verified: true\n    verses: [{refrain: false, text: ''}]\n",
           "karpur-gauram.yaml")
    assert_reported(problems(sample_root), "karpur-gauram.yaml", "empty")


@pytest.mark.parametrize("script", [s for s in SCRIPTS if s != "Deva"])
def test_generated_text_is_nfc(script):
    out = to_script("शिवः ड़ ढ़", script)
    assert out == unicodedata.normalize("NFC", out)


def test_generated_tamil_visarga_and_candrabindu_are_allowed():
    assert bad_characters(to_script("नमः हँ", "Taml"), "Taml") == []


def test_unconvertible_sanskrit_character_is_reported(sample_root):
    edit(sample_root, "संसारसारं", "संसार\u0951सारं", "karpur-gauram.yaml")
    errors = problems(sample_root)
    assert errors and all("karpur-gauram.yaml" in e and "U+0951" in e for e in errors)


def test_duplicate_deity_is_reported(sample_root):
    with (sample_root / "content" / "deities.yaml").open("a", encoding="utf-8") as handle:
        handle.write("- {id: shiva, name: Again, sort_order: 3}\n")
    assert_reported(problems(sample_root), "deities.yaml", "shiva")


def test_id_must_match_file_name(sample_root):
    edit(sample_root, "id: sample-marathi", "id: Totally Different")
    assert_reported(problems(sample_root), MARATHI, "id")


@pytest.mark.parametrize("locked", ["content.db", "manifest.json", "content-1.db"])
def test_locked_output_changes_nothing(sample_root, monkeypatch, capsys, locked):
    build(sample_root)
    outputs = [sample_root / "dist" / "content-1.db", sample_root / "dist" / "manifest.json",
               sample_root / "app" / "assets" / "db" / "content.db"]
    before = [p.read_bytes() for p in outputs]
    edit(sample_root, "नमूना ओळ एक", "नमूना ओळ तीन")
    real = os.replace
    failed = []

    def replace(source, target):
        if os.path.basename(target) == locked and not failed:
            failed.append(target)
            raise PermissionError(f"locked: {target}")
        real(source, target)

    monkeypatch.setattr(os, "replace", replace)
    assert main(["--root", str(sample_root)]) == 1
    assert locked in capsys.readouterr().err
    assert [p.read_bytes() for p in outputs] == before
