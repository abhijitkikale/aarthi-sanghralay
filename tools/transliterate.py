"""Convert Sanskrit text from Devanagari. Only for language 'sa' (CLAUDE.md section 2)."""

import re
import unicodedata

from aksharamukha import transliterate

_NAMES = {
    "Gujr": "Gujarati", "Beng": "Bengali", "Guru": "Gurmukhi", "Orya": "Oriya",
    "Taml": "Tamil", "Telu": "Telugu", "Knda": "Kannada", "Mlym": "Malayalam",
}
# aksharamukha turns dandas into full stops in several scripts, and Om into the
# Sikh Ek Onkar in Gurmukhi, so these are handled here.
_KEPT = re.compile("([\u0964\u0965\u0950])")
_FIXED = {("\u0950", "Guru"): "\u0a13\u0a02"}


def to_script(text: str, script: str) -> str:
    if script == "Deva":
        return text
    name = _NAMES[script]

    def convert(part):
        if part in ("\u0964", "\u0965"):
            return part
        if (part, script) in _FIXED:
            return _FIXED[part, script]
        return transliterate.process("Devanagari", name, part) if part else ""

    # NFC so converted text matches typed text in search.
    return unicodedata.normalize("NFC", "".join(convert(part) for part in _KEPT.split(text)))


def to_latin(text: str) -> str:
    """Plain English letters for searching only; never shown to the user."""
    latin = transliterate.process("Devanagari", "IAST", text)
    return " ".join("".join(
        c for c in unicodedata.normalize("NFKD", latin) if c.isascii() and (c.isalpha() or c.isspace())
    ).lower().split())
