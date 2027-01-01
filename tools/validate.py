"""Load the YAML content and check it. See CLAUDE.md sections 6 and 8."""

import re
import string
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path

import yaml

from transliterate import to_script

SCRIPTS = ("Deva", "Gujr", "Beng", "Guru", "Orya", "Taml", "Telu", "Knda", "Mlym")
LANGUAGE_SCRIPTS = {
    "sa": "Deva", "hi": "Deva", "mr": "Deva", "gu": "Gujr", "bn": "Beng", "pa": "Guru",
    "or": "Orya", "ta": "Taml", "te": "Telu", "kn": "Knda", "ml": "Mlym",
}
LICENCES = ("public-domain", "permission", "unknown")
_BLOCKS = {
    "Deva": ((0x0900, 0x097F), (0x1CD0, 0x1CFF), (0xA8E0, 0xA8FF)),
    "Beng": ((0x0980, 0x09FF),),
    "Guru": ((0x0A00, 0x0A7F),),
    "Gujr": ((0x0A80, 0x0AFF),),
    "Orya": ((0x0B00, 0x0B7F),),
    "Taml": ((0x0B80, 0x0BFF),),
    "Telu": ((0x0C00, 0x0C7F),),
    "Knda": ((0x0C80, 0x0CFF),),
    "Mlym": ((0x0D00, 0x0D7F),),
}
# Danda, double danda and the zero-width joiners are shared by every script.
_SHARED = set("\u0964\u0965\u200c\u200d" + string.digits + string.punctuation + string.whitespace)
_EXTRA = {"Taml": set("\u00b2\u00b3\u2074\u02bc\ua789\u02ee")}
# A colon typed for visarga, or a bar typed for a danda.
_LOOKALIKE = re.compile(r"(?<=[\u0900-\u0d7f]):|\|")


@dataclass
class Deity:
    id: str
    name: str
    sort_order: int
    mr: str = ""


@dataclass
class Verse:
    text: str
    refrain: bool


@dataclass
class Override:
    verified: bool
    verses: list


@dataclass
class Aarti:
    id: str
    title: str
    roman_title: str
    aliases: list
    deity: str
    language: str
    script: str
    festivals: list
    source: str
    licence: str
    verified: bool
    verses: list
    overrides: dict = field(default_factory=dict)
    file: str = ""


class ContentError(Exception):
    def __init__(self, errors):
        super().__init__("\n".join(errors))
        self.errors = errors


def nfc(text):
    return unicodedata.normalize("NFC", text).strip()


def bad_characters(text, script):
    """Characters in text that do not belong to script, without repeats."""
    allowed = _SHARED | _EXTRA.get(script, set())
    return sorted({
        ch for ch in text
        if ch not in allowed and not any(lo <= ord(ch) <= hi for lo, hi in _BLOCKS[script])
    })


def _typed(data, key, kind):
    if not isinstance(data, dict) or key not in data:
        raise ValueError(f"missing field '{key}'")
    if not isinstance(data[key], kind):
        raise ValueError(f"field '{key}' must be a {kind.__name__}")
    return data[key]


def _verses(items):
    return [Verse(nfc(_typed(v, "text", str)), _typed(v, "refrain", bool)) for v in items]


def _aarti(data, file):
    text = {k: nfc(_typed(data, k, str)) for k in (
        "id", "title", "roman_title", "deity", "language", "script", "source", "licence")}
    overrides = data.get("overrides") or {}
    if not isinstance(overrides, dict):
        raise ValueError("field 'overrides' must be a dict")
    return Aarti(
        **text,
        aliases=[nfc(str(a)) for a in _typed(data, "aliases", list)],
        festivals=[str(f) for f in _typed(data, "festivals", list)],
        verified=_typed(data, "verified", bool),
        verses=_verses(_typed(data, "verses", list)),
        overrides={
            script: Override(_typed(o, "verified", bool), _verses(_typed(o, "verses", list)))
            for script, o in overrides.items()
        },
        file=file,
    )


class _StrictLoader(yaml.SafeLoader):
    """safe_load keeps only the last of two equal keys, which loses verses."""

    def construct_mapping(self, node, deep=False):
        keys = [key.value for key, _ in node.value]
        repeated = sorted({k for k in keys if keys.count(k) > 1})
        if repeated:
            line = node.start_mark.line + 1
            raise yaml.YAMLError(f"repeated key '{repeated[0]}' in the block at line {line}")
        return super().construct_mapping(node, deep)


def _read_yaml(path):
    return yaml.load(path.read_text(encoding="utf-8-sig"), Loader=_StrictLoader)


def load_content(content_dir: Path):
    errors, deities, aartis = [], [], []
    try:
        for d in _read_yaml(content_dir / "deities.yaml") or []:
            deities.append(Deity(
                _typed(d, "id", str), nfc(_typed(d, "name", str)), _typed(d, "sort_order", int), nfc(str(d.get("mr", "")))))
    except (OSError, ValueError, TypeError, yaml.YAMLError) as error:
        errors.append(f"deities.yaml: {error}")
    for path in sorted((content_dir / "aartis").glob("*")):
        if path.name.startswith("."):
            continue
        if path.suffix != ".yaml" or not path.is_file():
            errors.append(f"{path.name}: unexpected file, aarti files end in .yaml")
            continue
        try:
            aartis.append(_aarti(_read_yaml(path), path.name))
        except (OSError, ValueError, TypeError, yaml.YAMLError) as error:
            errors.append(f"{path.name}: {error}".replace("\n", " "))
    if errors:
        raise ContentError(errors)
    return deities, aartis


def _check(aarti, deity_ids, release):
    if aarti.file != f"{aarti.id}.yaml":
        yield f"id '{aarti.id}' must match the file name"
    if not aarti.title or not aarti.roman_title:
        yield "empty title or roman_title"
    if release and aarti.verified and aarti.source.startswith("[fill in"):
        yield "source is still the template placeholder"
    if aarti.deity not in deity_ids:
        yield f"unknown deity '{aarti.deity}'"
    expected = LANGUAGE_SCRIPTS.get(aarti.language)
    if expected is None:
        yield f"unknown language '{aarti.language}'"
    elif aarti.script != expected:
        yield f"script must be {expected} for language '{aarti.language}'"
    if not aarti.source:
        yield "missing source"
    if aarti.licence not in LICENCES:
        yield f"unknown licence value '{aarti.licence}'"
    elif release and aarti.licence == "unknown":
        yield "licence 'unknown' is not allowed in a release build"
    override_verses = [v for o in aarti.overrides.values() for v in o.verses]
    if not aarti.verses or not all(v.text for v in [*aarti.verses, *override_verses]):
        yield "empty verses"
    if aarti.overrides and aarti.language != "sa":
        yield "overrides are only for Sanskrit (language: sa)"
    if expected is None:
        return
    texts = {expected: [aarti.title] + [v.text for v in aarti.verses]}
    for script, override in aarti.overrides.items():
        if script not in SCRIPTS or script == "Deva":
            yield f"unknown override script '{script}'"
        else:
            texts.setdefault(script, []).extend(v.text for v in override.verses)
    for script, parts in texts.items():
        joined = "\n".join(parts)
        if _LOOKALIKE.search(joined):
            yield f"use visarga and danda characters, not ':' or '|' ({script} text)"
        bad = bad_characters(joined, script)
        if bad:
            yield f"character not in {script} script: {_codes(bad)}"
    if aarti.language != "sa" or bad_characters("".join(texts["Deva"]), "Deva"):
        return
    # Converted text is checked too. A full override replaces the converted verses.
    for script in SCRIPTS[1:]:
        override = aarti.overrides.get(script)
        parts = [aarti.title]
        if not (override and override.verses):
            parts += [v.text for v in aarti.verses]
        bad = bad_characters("\n".join(to_script(p, script) for p in parts), script)
        if bad:
            yield f"cannot convert to {script} script: {_codes(bad)}"


def _codes(characters):
    return " ".join(f"U+{ord(ch):04X}" for ch in characters)


def validate(deities, aartis, release: bool):
    deity_ids = {d.id for d in deities}
    errors, seen = [], set()
    for deity in deities:
        if [d.id for d in deities].count(deity.id) > 1:
            message = f"deities.yaml: duplicate id '{deity.id}'"
            if message not in errors:
                errors.append(message)
    for aarti in aartis:
        if aarti.id in seen:
            errors.append(f"{aarti.file}: duplicate id '{aarti.id}'")
        seen.add(aarti.id)
        errors.extend(f"{aarti.file}: {message}" for message in _check(aarti, deity_ids, release))
    return errors
