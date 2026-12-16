#!/usr/bin/env bash
# Run from a clean main branch after building, testing and signing locally.
set -euo pipefail
die() { printf '%s\n' "$*" >&2; exit 1; }
[[ $# == 2 ]] || die 'Usage: tools/publish.sh SIGNED_APK ENGLISH_RELEASE_NOTES'
apk=$1
notes=$2
[[ -s $apk && -s $notes ]] || die 'Provide an APK and a nonempty notes file.'
[[ -e phone/app/build.gradle && $(git branch --show-current) == main ]] || die 'Run at repository root on main.'
[[ -z $(git status --porcelain) ]] || die 'Commit your changes before publishing.'
version=$(awk '/^ *versionName /{print $2}' phone/app/build.gradle | tr -d "'\"")
code=$(awk '/^ *versionCode /{print $2}' phone/app/build.gradle)
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ && $code =~ ^[0-9]+$ ]] || die 'Check Android version.'
tag="v$version"
[[ $(basename "$apk") == "AirBallu-$version.apk" ]] || die "Expected AirBallu-$version.apk"
apksigner verify --min-sdk-version 28 "$apk"
zipalign -c 4 "$apk"
metadata=$(aapt2 dump badging "$apk")
[[ $metadata == *"versionCode='$code' versionName='$version'"* && $metadata == *"application-label:'AirBallu'"* ]] || die 'APK label or version mismatch.'
remote=$(git remote get-url --push origin)
[[ $remote =~ ^https://github\.com/([a-zA-Z0-9_.-]+/[a-zA-Z0-9_.-]+)$ ]] || die 'Expected an HTTPS GitHub origin.'
repo=${BASH_REMATCH[1]%.git}
[[ $(gh api "repos/$repo" --jq .visibility) == private ]] || die 'Expected a private repository.'
if git ls-files | grep -Ei '(^|/)(docs?|plans?)/|\.(apk|jks|keystore|p12|p7b|pem|key|airbackup)$|(^|/)(peer|local)\.properties$'; then
  die 'Remove personal files from the Git index before publishing.'
fi
sha=$(shasum -a 256 "$apk" | awk '{print $1}')
if git rev-parse --verify --quiet "refs/tags/$tag" >/dev/null; then
  [[ $(git rev-list -n1 "$tag") == "$(git rev-parse HEAD)" ]] || die 'Tag points to another revision.'
  [[ $(git tag -l --format='%(contents)' "$tag") == *"$sha"* ]] || die 'This tag has a different APK. Bump the version.'
else
  { cat "$notes"; printf '\n\nSHA-256\n\n`%s`\n' "$sha"; } | git tag -a "$tag" -F -
fi
git push --atomic origin refs/heads/main "refs/tags/$tag"
git tag -l --format='%(contents)' "$tag" |
  gh release create "$tag" "$apk" --repo "$repo" --verify-tag --title "AirBallu $version" --notes-file -
gh release view "$tag" --repo "$repo" --json url,tagName,isDraft,assets --jq '[.url,.tagName,.isDraft,.assets[].name]'
