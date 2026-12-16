#!/usr/bin/env bash
# Run only on a trusted Mac. Nothing is uploaded without --github.
set -euo pipefail
export GH_HOST=github.com
umask 077
die() { printf '%s\n' "$*" >&2; exit 1; }
input=${1:-"$HOME/Downloads/AirBallu-signing.tar.age"}
identity=${2:-"$HOME/.ssh/airballu_recovery"}
mode=${3:-}
[[ -z $mode || $mode == --github ]] || die 'Expected --github or no third argument.'
command -v age >/dev/null || die 'Install age with brew install age'
[[ -s $identity && -s $input ]] || die 'Check the backup and SSH identity paths.'
root="$HOME/Library/Application Support/AirBallu"
mkdir -p "$root"
work=$(mktemp -d "$root/recovery.XXXXXX")
trap 'rm -f "$work/personal.p12" "$work/signing.pass"; rmdir "$work" 2>/dev/null || true' EXIT
age -d -i "$identity" "$input" | tar -xf - -C "$work" personal.p12 signing.pass
chmod 600 "$work/personal.p12" "$work/signing.pass"
fingerprint=$(openssl pkcs12 -in "$work/personal.p12" -nokeys -passin "file:$work/signing.pass" |
    openssl x509 -noout -fingerprint -sha256 | cut -d= -f2 | tr -d ':' | tr A-F a-f)
[[ $fingerprint == 7e6a8add58a031ff54a85be1fdcde019b626cb227e9e2bb7e8b26dae8968490f ]] || die 'Unexpected signing certificate. No files imported.'
if [[ -d $root/signing ]]; then
    cmp -s "$root/signing/personal.p12" "$work/personal.p12" &&
        cmp -s "$root/signing/signing.pass" "$work/signing.pass" || die 'A different identity already exists. Preserving it.'
else
    mv "$work" "$root/signing"
fi
printf 'Verified signing backup in %s\n' "$root/signing"
if [[ $mode == --github ]]; then
    repo=jahglow/AirBallu
    command -v gh >/dev/null || die 'Install GitHub CLI with brew install gh'
    [[ $(gh api user --jq .login) == jahglow ]] || die 'Sign in to GitHub CLI as jahglow.'
    [[ $(gh api "repos/$repo" --jq .id) == 1499170691 ]] || die 'Unexpected repository identity.'
    gh api "repos/$repo/actions/secrets/public-key" --silent
    base64 < "$root/signing/personal.p12" | tr -d '\r\n' | gh secret set AIRBALLU_SIGNING_P12_B64 --repo "$repo"
    tr -d '\r\n' < "$root/signing/signing.pass" | gh secret set AIRBALLU_SIGNING_PASSWORD --repo "$repo"
    echo 'Stored two encrypted GitHub Actions secrets. Keep your separate offline backup.'
fi
