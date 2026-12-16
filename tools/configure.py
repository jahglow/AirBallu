"""Configure the two peers locally using PUBLIC certificates only. Requires cryptography."""
import argparse
import base64
import json
import re
from pathlib import Path
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec

ROOT = Path(__file__).resolve().parents[1]
MAIN = ROOT / "watch/entry/src/main"
PERSONAL_PACKAGE = "io.airdial.remote.personal"
WATCH_PACKAGE = "io.airballu.watch"
PERSONAL_SIGNER = "7E6A8ADD58A031FF54A85BE1FDCDE019B626CB227E9E2BB7E8B26DAE8968490F"


def certificate(path):
    raw = Path(path).read_bytes()
    if b"-----BEGIN CERTIFICATE-----" in raw:
        return x509.load_pem_x509_certificates(raw)[-1]
    return x509.load_der_x509_certificate(raw)


def identities(package, phone, watch):
    digest = phone.fingerprint(hashes.SHA256()).hex().upper()
    key = watch.public_key()
    if not isinstance(key, ec.EllipticCurvePublicKey) or key.key_size != 256:
        raise ValueError("Expected the Lite app signing certificate with a 256-bit EC public key")
    point = key.public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    watch_id = package + "_" + base64.b64encode(point).decode("ascii")
    if len(watch_id) > 127:
        raise ValueError("Use a shorter package name for the Lite peer")
    return digest, watch_id


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--phone-cert", required=True, help="Public signing certificate exported from the APK keystore")
    parser.add_argument("--watch-cert", required=True, help="Public signing .cer (last PEM block as documented by Huawei)")
    parser.add_argument("--app-id", required=True, help="Numeric Huawei phone app ID")
    parser.add_argument("--package", default=PERSONAL_PACKAGE, help="Android application ID")
    parser.add_argument("--watch-package", default=WATCH_PACKAGE, help="HarmonyOS watch bundle name")
    args = parser.parse_args()
    if not re.fullmatch(r"[1-9][0-9]{2,18}", args.app_id):
        parser.error("Use a numeric app ID")
    for package in (args.package, args.watch_package):
        if not re.fullmatch(r"[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*)+", package):
            parser.error("Use a lower-case Java package name")
    if args.package == args.watch_package:
        parser.error("Android and HarmonyOS require different package names")
    phone, watch = certificate(args.phone_cert), certificate(args.watch_cert)
    digest, peer = identities(args.watch_package, phone, watch)
    if args.package == PERSONAL_PACKAGE and digest != PERSONAL_SIGNER:
        parser.error("Use the original Android release certificate for the personal package. For another signer, register a different package.")
    config_path = MAIN / 'config.json'
    config = json.loads(config_path.read_text(encoding="utf-8"))
    if config["app"]["bundleName"] != args.watch_package:
        config["app"]["bundleName"] = args.watch_package
        config_path.write_text(json.dumps(config, indent=2, ensure_ascii=False)+"\n", encoding="utf-8")
    (MAIN / "js/MainAbility/common/peer.js").write_text(
        "export default { pkg: '%s', sha: '%s' };\n" % (args.package, digest), encoding="utf-8")
    (ROOT / 'phone/peer.properties').write_text(
        "packageName=%s\nappId=%s\nwatchPackage=%s\nwatchPeer=%s\n" %
        (args.package, args.app_id, args.watch_package, peer), encoding="ascii")
    print("Configured Android", args.package, "and watch", args.watch_package)
    print("Android certificate SHA-256", digest)
    print("Watch public certificate subject", watch.subject.rfc4514_string())
    print("Check that this is the watch signing certificate. Re-run after signing identity changes.")


if __name__ == "__main__":
    main()
