#!/usr/bin/env bash
# Use Huawei's installed build tools. Signing is configured locally in DevEco Studio.
set -euo pipefail
die() { printf '%s\n' "$*" >&2; exit 1; }
root=$(cd "$(dirname "$0")/.." && pwd -P)
target=${2:-watch-auto}
if [[ $# -lt 2 && ! -d "$root/watch-auto" ]]; then target=watch; fi
mode=${1:---check}
case "$target" in watch|watch-auto|watch-en|watch-gt) ;; *) die 'Choose watch-auto, watch-gt, watch or watch-en.';; esac
[[ $# -le 2 && ( "$mode" == --check || "$mode" == --build ) ]] || die 'Usage: tools/build-watch.sh [--check|--build] [watch-auto|watch-gt|watch|watch-en]'
cd "$root/$target" || die 'Generate the requested watch project first.'
printf 'Project: %s\n' "$target"
transport=wearengine
if [[ "$target" == watch-gt ]]; then transport=link; fi
for file in build-profile.json5 hvigor/hvigor-config.json5 entry/build-profile.json5 entry/src/main/config.json entry/src/main/js/MainAbility/common/{"$transport",peer}.js; do
    [[ -s $file ]] || die "Missing $file"
done
command -v python3 >/dev/null || die 'Install Python 3 to validate the project.'
python3 - "$mode" <<'PY'
import json, re, sys
from pathlib import Path
src = Path('entry/src/main')
app = json.loads((src/'config.json').read_text(encoding='utf-8'))
if app['module']['deviceType'] != ['liteWearable']:
    sys.exit('Expected a Lite wearable project.')
print('Bundle', app['app']['bundleName'], 'version', app['app']['version']['name'])
peer = Path('js/MainAbility/common/peer.js')
text = (src/peer).read_text(encoding='utf-8')
configured = (app['app']['bundleName'] == 'io.airballu.watch'
    and re.search(r"pkg:\s*['\"]io\.airdial\.remote\.personal['\"]", text)
    and re.search(r"sha:\s*['\"]7e6a8add58a031ff54a85be1fdcde019b626cb227e9e2bb7e8b26dae8968490f['\"]", text,re.I)
    and text == (Path('../watch/entry/src/main')/peer).read_text(encoding='utf-8'))
if not configured:
    print('Warning: phone signing peer missing, stale or different. This project cannot pair with the personal phone build.')
    if sys.argv[1] == '--build':
        sys.exit('Configure the peers and regenerate the language project first.')
PY
missing=0
for tool in java ohpm hvigorw; do
    if command -v "$tool" >/dev/null; then printf '%s available\n' "$tool"
    else printf '%s missing from PATH\n' "$tool"; missing=1; fi
done
[[ $missing == 0 ]] || die 'Install the matching official DevEco toolchain, or open this project in DevEco Studio.'
[[ $mode == --build ]] || exit 0
marker=$(mktemp "${TMPDIR:-/tmp}/airballu-watch.XXXXXX")
trap 'rm -f -- "$marker"' EXIT
ohpm install
hvigorw assembleHap --mode module -p product=default -p module=entry@default -p buildMode=debug
[[ -d entry/build ]] || die 'No entry/build directory. Inspect the DevEco build output.'
outputs=$(find entry/build -type f -name '*.hap' -newer "$marker" -print)
[[ -n $outputs ]] || die 'No new HAP. Check whether Hvigor reused a cached output. Inspect or rebuild in DevEco Studio.'
printf 'New outputs (signature unverified)\n%s\n' "$outputs"
