"""Download the tested, unsigned phone APK for the current Git commit."""
import hashlib
import io
import json
from pathlib import Path
import subprocess
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]
REPO = "jahglow/AirBallu"
APK = "app-release-unsigned.apk"


def api(path):
    return subprocess.check_output(
        ["gh", "api", "--hostname", "github.com", f"repos/{REPO}/actions/{path}"], cwd=ROOT
    )


def unpack(data, digest, revision):
    if digest != "sha256:" + hashlib.sha256(data).hexdigest():
        raise ValueError("Artifact archive digest mismatch")
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        if sorted(archive.namelist()) != sorted([APK, "SHA256SUMS", "revision.txt"]):
            raise ValueError("Unexpected artifact contents")
        if sum(item.file_size for item in archive.infolist()) > 33 * 1024 * 1024:
            raise ValueError("Artifact too large")
        if archive.read("revision.txt").decode().strip() != revision:
            raise ValueError("Artifact came from a different revision")
        apk = archive.read(APK)
        checksum = hashlib.sha256(apk).hexdigest()
        if archive.read("SHA256SUMS").decode().split() != [checksum, APK]:
            raise ValueError("APK checksum mismatch")
        return apk


def main():
    if len(sys.argv) != 2 or not sys.argv[1].isdigit():
        sys.exit("Usage: python3 tools/fetch-build.py RUN_ID")
    run_id = sys.argv[1]
    revision = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    run = json.loads(api(f"runs/{run_id}"))
    if not (run["conclusion"] == "success" and run["head_sha"] == revision
            and run["path"] == ".github/workflows/build-android.yml"
            and run["event"] in ("push", "workflow_dispatch")
            and run["head_branch"] == "main" and run["head_repository"]["id"] == 1499170691):
        sys.exit("Expected a successful Build Android run on main for this exact revision.")
    artifacts = json.loads(api(f"runs/{run_id}/artifacts"))["artifacts"]
    matches = [a for a in artifacts if a["name"] == "AirBallu-unsigned" and not a["expired"]]
    if len(matches) != 1:
        sys.exit("Missing, expired or ambiguous Android artifact. Start a new build.")
    artifact = matches[0]
    apk = unpack(api(f"artifacts/{artifact['id']}/zip"), artifact["digest"], revision)
    dest = ROOT / "phone" / "app" / "build" / "actions" / run_id / APK
    dest.parent.mkdir(parents=True, exist_ok=True)
    with dest.open("xb") as output:
        output.write(apk)
    print(dest.relative_to(ROOT))


if __name__ == "__main__":
    main()
