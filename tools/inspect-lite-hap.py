"""Read-only inventory of a JS Lite HAP or its uncompressed Lite BIN."""
import argparse
from collections import Counter
import json
from pathlib import Path
import re
import zipfile

LIMIT = 32 * 1024 * 1024


def payload(path):
    if path.stat().st_size > LIMIT:
        raise ValueError('Package exceeds the 32 MiB inspection limit')
    if not zipfile.is_zipfile(path):
        if path.suffix.lower() != '.bin':
            raise ValueError('Expected a ZIP-based HAP or Lite BIN')
        return path.read_bytes()
    with zipfile.ZipFile(path) as archive:
        bins = [m for m in archive.infolist() if m.filename.lower().endswith('.bin') and '/' not in m.filename]
        if len(bins) != 1 or bins[0].file_size > LIMIT:
            raise ValueError('Expected one top-level Lite BIN up to 32 MiB')
        return archive.read(bins[0])


def inspect(data):
    pos = 1

    def field(width=4):
        nonlocal pos
        size = int.from_bytes(data[pos:pos + width], 'big')
        pos += width
        if pos + size > len(data):
            raise ValueError('Incomplete Lite field')
        pos += size
        return data[pos - size:pos]

    bundle = field().decode()
    if not re.fullmatch(r'[A-Za-z0-9._-]{1,255}', bundle):
        raise ValueError('Unexpected Lite bundle')
    manifest = None
    files, sizes, scripts = set(), Counter(), {}
    while pos + 4 <= len(data) and 0 < int.from_bytes(data[pos:pos + 4], 'big') < 256:
        name, folder, blob = field().decode(), field().decode(), field(8)
        key = folder.rstrip('/') + '/' + name
        if key in files or len(files) >= 8192:
            raise ValueError('Duplicate entry or too many records')
        files.add(key)
        sizes[Path(name).suffix.lower()] += len(blob)
        if name == 'manifest.json' and '/assets/js/' in folder:
            manifest = json.loads(blob)
        if name.endswith('.js'):
            code = blob.decode()
            tags = Counter(re.findall(r"""\b_c\(\s*['"]([a-z][a-z0-9-]*)['"]""", code))
            scripts[key] = dict(bytes=len(blob), tags=tags, router='system.router' in code,
                                keyframes='@keyframes' in code)
    if not manifest or manifest.get('appID') != bundle:
        raise ValueError('No matching Lite JS manifest')
    return dict(bundle=bundle, pages=manifest.get('pages', []), entries=len(files),
                bytesByType=sizes, scripts=scripts, unparsedTailBytes=len(data) - pos)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('path', type=Path)
    try:
        print(json.dumps(inspect(payload(parser.parse_args().path)), indent=2, ensure_ascii=False))
    except (OSError, ValueError, RuntimeError, zipfile.BadZipFile) as exc:
        parser.error(str(exc))
