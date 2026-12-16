#!/usr/bin/env bash
# Sign a release on a trusted machine. The signing directory must stay outside the checkout.
set -euo pipefail
umask 077
die() { printf '%s\n' "$*" >&2; exit 1; }
[[ -f phone/app/build.gradle ]] || die 'Run from the root of the AirBallu checkout.'
root=${AIRBALLU_SIGNING_DIR:-"$HOME/Library/Application Support/AirBallu/signing"}
apk=${1:-phone/app/build/outputs/apk/release/app-release-unsigned.apk}
version=$(awk '/^ *versionName /{print $2}' phone/app/build.gradle | tr -d "'\"")
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die 'Check versionName.'
target=${2:-"../AirBallu-$version.apk"}
[[ -s $apk && ! -e $target ]] || die 'Build the unsigned release and choose an unused output path.'
[[ -s $root/personal.p12 && -s $root/signing.pass ]] || die 'Restore the original key using tools/recover-signing.sh first.'
[[ $(cd "$root" && pwd -P)/ != "$(pwd -P)/"* ]] || die 'Keep signing files outside the working tree.'
metadata=$(aapt2 dump badging "$apk")
[[ $metadata == "package: name='io.airdial.remote.personal' "* && $metadata == *"versionName='$version'"* ]] || die 'Unexpected package or version.'
zipalign -c 4 "$apk"
work=$(mktemp -d "${TMPDIR:-/tmp}/airballu-sign.XXXXXX")
trap 'rm -f -- "$work/signed.apk"; rmdir "$work" 2>/dev/null || true' EXIT
apksigner sign --ks "$root/personal.p12" --ks-type PKCS12 --ks-pass "file:$root/signing.pass" \
  --v4-signing-enabled false --out "$work/signed.apk" "$apk"
identity=$(apksigner verify --min-sdk-version 28 --print-certs "$work/signed.apk")
grep -Fx 'Signer #1 certificate SHA-256 digest: 7e6a8add58a031ff54a85be1fdcde019b626cb227e9e2bb7e8b26dae8968490f' <<< "$identity"
zipalign -c 4 "$work/signed.apk"
mv "$work/signed.apk" "$target"
shasum -a 256 "$target"
