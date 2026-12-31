import pytest

from validate import ContentError, load_content, validate


def edit(root, name, old, new):
    path = root / "content" / "aartis" / name
    text = path.read_text(encoding="utf-8")
    assert old in text
    path.write_text(text.replace(old, new), encoding="utf-8")


def errors_for(root, release=False):
    return validate(*load_content(root / "content"), release=release)


def assert_one_error(errors, *words):
    assert len(errors) == 1, errors
    for word in words:
        assert word in errors[0]


def test_samples_are_valid(sample_root):
    assert errors_for(sample_root) == []


def test_duplicate_id(sample_root):
    edit(sample_root, "sample-marathi.yaml", "id: sample-marathi", "id: karpur-gauram")
    errors = errors_for(sample_root)
    assert any("sample-marathi.yaml" in e and "duplicate" in e for e in errors), errors


@pytest.mark.parametrize(
    "old, new, word",
    [
        ("deity: ganesha", "deity: nobody", "deity"),
        ("language: mr", "language: xx", "language"),
        ("script: Deva", "script: Gujr", "script"),
        ('source: "Test fixture"', 'source: ""', "source"),
        ("नमूना ओळ एक", "नमूना ओळ a", "character"),
        ("licence: public-domain", "licence: free", "licence"),
    ],
)
def test_single_mistake_is_reported(sample_root, old, new, word):
    edit(sample_root, "sample-marathi.yaml", old, new)
    assert_one_error(errors_for(sample_root), "sample-marathi.yaml", word)


def test_empty_verses(sample_root):
    path = sample_root / "content" / "aartis" / "sample-marathi.yaml"
    head = path.read_text(encoding="utf-8").split("verses:")[0]
    path.write_text(head + "verses: []\n", encoding="utf-8")
    assert_one_error(errors_for(sample_root), "sample-marathi.yaml", "verses")


def test_unknown_licence_fails_only_in_release(sample_root):
    edit(sample_root, "sample-marathi.yaml", "licence: public-domain", "licence: unknown")
    assert errors_for(sample_root) == []
    assert_one_error(errors_for(sample_root, release=True), "sample-marathi.yaml", "licence")


def test_danda_allowed_in_bengali(sample_root):
    path = sample_root / "content" / "aartis" / "sample-bengali.yaml"
    path.write_text(
        "id: sample-bengali\ntitle: নমুনা\nroman_title: Namuna\naliases: []\n"
        "deity: shiva\nlanguage: bn\nscript: Beng\nfestivals: []\n"
        "source: Test fixture\nlicence: public-domain\nverified: false\n"
        "verses:\n  - refrain: false\n    text: নমুনা। নমুনা॥\n",
        encoding="utf-8",
    )
    assert errors_for(sample_root) == []


@pytest.mark.parametrize(
    "old, new",
    [
        ("verses:", "verses: ["),
        ("title: नमूना आरती\n", ""),
        ("verified: false", "verified: maybe"),
        ("  - refrain: true\n    text", "  - refrain: true\n    words"),
    ],
)
def test_broken_file_names_the_file(sample_root, old, new):
    edit(sample_root, "sample-marathi.yaml", old, new)
    with pytest.raises(ContentError) as caught:
        load_content(sample_root / "content")
    assert_one_error(caught.value.errors, "sample-marathi.yaml")


def test_text_is_normalised_to_nfc_and_keeps_joiners(sample_root):
    # U+0958 decomposes under NFC; U+200D must survive.
    edit(sample_root, "sample-marathi.yaml", "नमूना ओळ एक", "\u0958 \u0930\u094d\u200d\u092f")
    _, aartis = load_content(sample_root / "content")
    text = next(a for a in aartis if a.id == "sample-marathi").verses[0].text
    assert text == "\u0915\u093c \u0930\u094d\u200d\u092f"
