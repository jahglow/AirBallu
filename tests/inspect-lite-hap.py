"""Small in-memory Lite fixtures for the offline UI inventory."""
from pathlib import Path
import runpy
import tempfile
import unittest
import zipfile

tool = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'tools/inspect-lite-hap.py'))
inspect, payload = tool['inspect'], tool['payload']


def field(value, width=4):
    return len(value).to_bytes(width, 'big') + value


def entry(name, value):
    return field(name) + field(b'/assets/js/MainAbility') + field(value, 8)


class Inventory(unittest.TestCase):
    header = b'\x01' + field(b'sample')
    manifest = entry(b'manifest.json', b'{"appID":"sample","pages":["pages/index/index"]}')
    script = entry(b'index.js', b"""_c('swiper',{});_c("chart",{});_c('chart',{});""")

    def test_inventory(self):
        raw = self.header + self.manifest + self.script + b'\xff\xff\xff\xff'
        with tempfile.TemporaryDirectory() as work:
            hap = Path(work) / 'sample.hap'
            with zipfile.ZipFile(hap, 'w') as archive:
                archive.writestr('entry.bin', raw)
            result = inspect(payload(hap))
            self.assertEqual(result['unparsedTailBytes'], 4)
            self.assertEqual(next(iter(result['scripts'].values()))['tags'], {'swiper': 1, 'chart': 2})
            self.assertEqual(list(Path(work).iterdir()), [hap])

    def test_bad_input(self):
        for raw in (b'', self.header + self.manifest[:-1], self.header + self.script,
                    self.header + self.manifest * 2, self.header + self.manifest + self.script[:-2]):
            with self.assertRaises(ValueError):
                inspect(raw)

    def test_other_format(self):
        with tempfile.TemporaryDirectory() as work:
            hap = Path(work) / 'other.hap'
            with zipfile.ZipFile(hap, 'w') as archive:
                archive.writestr('ets/modules.abc', b'')
            with self.assertRaises(ValueError):
                payload(hap)


if __name__ == '__main__':
    unittest.main()
