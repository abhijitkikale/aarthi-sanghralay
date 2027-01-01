"""Build the site into dist/: the app plus content.json. See CLAUDE.md sections 7 and 8."""

import argparse
import hashlib
import json
import os
import shutil
import sys
import tempfile
from pathlib import Path

from transliterate import to_latin, to_script
from validate import SCRIPTS, ContentError, Verse, load_content, validate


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


def _aarti_entry(aarti, texts):
    return {
        "id": aarti.id, "title": aarti.title, "roman_title": aarti.roman_title,
        "aliases": aarti.aliases, "deity": aarti.deity, "language": aarti.language,
        "source": aarti.source, "festivals": aarti.festivals,
        "latin": to_latin("\n".join([aarti.title, *(v.text for v in aarti.verses[:2])])) if aarti.script == "Deva" else "",
        "texts": {
            script: {"title": title, "verified": verified,
                     "verses": [{"text": v.text, "refrain": v.refrain} for v in verses]}
            for script, title, verses, verified in texts},
    }


def _site_data(deities, aartis, release):
    entries = [(a, texts_for(a, release)) for a in aartis]
    return {
        "deities": [{"id": d.id, "name": d.name, "sort_order": d.sort_order, **({"mr": d.mr} if d.mr else {})}
                    for d in sorted(deities, key=lambda d: d.sort_order)],
        "aartis": [_aarti_entry(a, texts) for a, texts in entries if texts],
    }


def _write_site(site, app, data):
    """Fill the folder `site`, stamping one version taken from everything in it."""
    if app.is_dir():
        shutil.copytree(app, site, dirs_exist_ok=True, ignore=shutil.ignore_patterns(".*"))
    site.mkdir(exist_ok=True)
    names = sorted(p.relative_to(site).as_posix() for p in site.rglob("*") if p.is_file())
    digest = hashlib.sha256(json.dumps(data, sort_keys=True).encode("utf-8"))
    for name in names:
        digest.update(name.encode("utf-8") + (site / name).read_bytes())
    version = digest.hexdigest()[:12]
    (site / "content.json").write_text(
        json.dumps({"version": version, **data}, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8", newline="\n")
    worker = site / "sw.js"
    if worker.is_file():
        # the worker saves a file only if it matches, so two versions never mix
        files = {name: hashlib.sha256((site / name).read_bytes()).hexdigest()
                 for name in sorted({*names, "content.json"} - {"sw.js"})}
        worker.write_text(
            worker.read_text(encoding="utf-8")
            .replace("__VERSION__", version).replace("__FILES__", json.dumps(files)),
            encoding="utf-8", newline="\n")


def build(root: Path, release: bool = False) -> Path:
    deities, aartis = load_content(root / "content")
    errors = validate(deities, aartis, release)
    if not errors and not any(texts_for(a, release) for a in aartis):
        errors = ["nothing verified to release" if release else "no aartis found"]
    if errors:
        raise ContentError(errors)

    dist = root / "dist"
    # Built beside dist/, then swapped in; a failed swap puts the old one back.
    with tempfile.TemporaryDirectory(prefix=".build-", dir=root) as work:
        site, old = Path(work) / "site", Path(work) / "old"
        _write_site(site, root / "app", _site_data(deities, aartis, release))
        if dist.exists():
            os.replace(dist, old)
        try:
            os.replace(site, dist)
        except OSError:
            if old.exists():
                os.replace(old, dist)
            raise
    return dist


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Build the aarti web app into dist/.")
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--release", action="store_true")
    args = parser.parse_args(argv)
    try:
        out = build(args.root, args.release)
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
