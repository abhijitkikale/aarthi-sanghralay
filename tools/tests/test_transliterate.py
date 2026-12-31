import pytest

from transliterate import to_script
from validate import SCRIPTS, bad_characters

OTHERS = [s for s in SCRIPTS if s != "Deva"]
SAMPLE = "ॐ कर्पूरगौरं करुणावतारं ऋषि ज्ञान ऽ।\nभवं भवानीसहितं नमामि॥"
# First two words of Karpur Gauram. These record current output; a reader
# still has to proofread each script.
SNAPSHOTS = {
    "Gujr": "કર્પૂરગૌરં કરુણાવતારં",
    "Beng": "কর্পূরগৌরং করুণাবতারং",
    "Guru": "ਕਰ੍ਪੂਰਗੌਰੰ ਕਰੁਣਾਵਤਾਰੰ",
    "Orya": "କର୍ପୂରଗୌରଂ କରୁଣାବତାରଂ",
    "Taml": "கர்பூரகௌ³ரம்ʼ கருணாவதாரம்ʼ",
    "Telu": "కర్పూరగౌరం కరుణావతారం",
    "Knda": "ಕರ್ಪೂರಗೌರಂ ಕರುಣಾವತಾರಂ",
    "Mlym": "കർപൂരഗൗരം കരുണാവതാരം",
}


def test_deva_is_unchanged():
    assert to_script(SAMPLE, "Deva") == SAMPLE


@pytest.mark.parametrize("script", OTHERS)
def test_output_stays_in_target_script(script):
    assert bad_characters(to_script(SAMPLE, script), script) == []


@pytest.mark.parametrize("script", OTHERS)
def test_dandas_and_lines_are_kept(script):
    out = to_script(SAMPLE, script)
    assert (out.count("।"), out.count("॥"), out.count("\n"), out.count(".")) == (1, 1, 1, 0)


def test_gurmukhi_om_is_not_ek_onkar():
    assert to_script("ॐ", "Guru") == "ਓਂ"


def test_tamil_keeps_sound_distinctions():
    assert len({to_script(c, "Taml") for c in "कखगघ"}) == 4


@pytest.mark.parametrize("script", OTHERS)
def test_snapshots(script):
    assert to_script("कर्पूरगौरं करुणावतारं", script) == SNAPSHOTS[script]
