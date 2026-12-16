"""Test peer configuration without reading personal certificates or modifying the project."""
import base64
import datetime
import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec

root = Path(__file__).resolve().parents[1]


def fixture():
    key = ec.generate_private_key(ec.SECP256R1())
    name = x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, 'Test')])
    now = datetime.datetime.now(datetime.timezone.utc)
    cert = (x509.CertificateBuilder().issuer_name(name).subject_name(name).serial_number(123)
            .not_valid_before(now).not_valid_after(now + datetime.timedelta(hours=1))
            .public_key(key.public_key()).sign(key, hashes.SHA256()))
    return cert


with tempfile.TemporaryDirectory() as temporary:
    temp = Path(temporary)
    (temp / "tools").mkdir()
    (temp / "phone").mkdir()
    shutil.copyfile(root/'tools/configure.py', temp/'tools/configure.py')
    shutil.copytree(root/'watch', temp/'watch')
    phone, watch = fixture(), fixture()
    der = phone.public_bytes(serialization.Encoding.DER)
    (temp / "phone.cer").write_bytes(der)
    (temp / "watch.cer").write_bytes(phone.public_bytes(serialization.Encoding.PEM) +
                                    watch.public_bytes(serialization.Encoding.PEM))
    subprocess.run([sys.executable, 'tools/configure.py','--phone-cert','phone.cer','--watch-cert',
                    'watch.cer','--app-id','123456789','--package','io.test.phone',
                    '--watch-package','io.test.watch'],cwd=temp,check=True)
    watchdir = temp / "watch/entry/src/main"
    assert json.loads((watchdir / 'config.json').read_text())['app']['bundleName'] == 'io.test.watch'
    assert hashlib.sha256(der).hexdigest().upper() in (watchdir/'js/MainAbility/common/peer.js').read_text()
    assert "pkg: 'io.test.phone'" in (watchdir/'js/MainAbility/common/peer.js').read_text()
    properties = (temp/'phone/peer.properties').read_text().splitlines()
    assert 'packageName=io.test.phone' in properties and 'watchPackage=io.test.watch' in properties
    raw = watch.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    assert 'io.test.watch_'+base64.b64encode(raw).decode() in (temp/'phone/peer.properties').read_text()
    # Do not silently break upgrades by pairing the household package with a debug key.
    previous = (temp/'phone/peer.properties').read_bytes()
    duplicate = subprocess.run([sys.executable, 'tools/configure.py', '--phone-cert', 'phone.cer',
                                '--watch-cert', 'watch.cer', '--app-id', '123456789',
                                '--package', 'io.test.phone', '--watch-package', 'io.test.phone'],
                               cwd=temp, capture_output=True, text=True)
    assert duplicate.returncode != 0 and 'different package names' in duplicate.stderr
    assert (temp/'phone/peer.properties').read_bytes() == previous
    wrong = subprocess.run([sys.executable, 'tools/configure.py', '--phone-cert', 'phone.cer',
                            '--watch-cert', 'watch.cer', '--app-id', '123456789'],
                           cwd=temp, capture_output=True, text=True)
    assert wrong.returncode != 0 and 'original Android release certificate' in wrong.stderr
    assert (temp/'phone/peer.properties').read_bytes() == previous
    print('Both public identities and personal signer rejection checked.')
