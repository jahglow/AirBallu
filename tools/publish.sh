#!/usr/bin/env bash
# Run from a clean main branch after building, testing and choosing a signing method.
set -euo pipefail
export GH_HOST=github.com
die() { printf '%s\n' "$*" >&2; exit 1; }
sign=false
if [[ ${1:-} == --sign-in-actions ]]; then sign=true; shift; fi
[[ $# == 2 ]] || die 'Usage: tools/publish.sh [--sign-in-actions] APK ENGLISH_RELEASE_NOTES'
apk=$1
notes=$2
[[ -s $apk && -s $notes ]] || die 'Provide an APK and a nonempty notes file.'
[[ -e phone/app/build.gradle && $(git branch --show-current) == main ]] || die 'Run at repository root on main.'
[[ -z $(git status --porcelain) ]] || die 'Commit your changes before publishing.'
version=$(awk '/^ *versionName /{print $2}' phone/app/build.gradle | tr -d "'\"")
code=$(awk '/^ *versionCode /{print $2}' phone/app/build.gradle)
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ && $code =~ ^[0-9]+$ ]] || die 'Check Android version.'
tag="v$version"
label=SHA-256
if [[ $sign == true ]]; then
  label="Unsigned APK SHA-256"
  if apksigner verify --min-sdk-version 28 "$apk" >/dev/null 2>&1; then
    die 'This APK is already signed. Omit --sign-in-actions.'
  fi
else
  [[ $(basename "$apk") == "AirBallu-$version.apk" ]] || die "Expected AirBallu-$version.apk"
  identity=$(apksigner verify --min-sdk-version 28 --print-certs "$apk")
  [[ $identity == *'certificate SHA-256 digest: 7e6a8add58a031ff54a85be1fdcde019b626cb227e9e2bb7e8b26dae8968490f'* ]] || die 'Unexpected personal signing certificate.'
fi
zipalign -c 4 "$apk"
metadata=$(aapt2 dump badging "$apk")
[[ $metadata == *"name='io.airdial.remote.personal'"* && $metadata == *"versionCode='$code' versionName='$version'"* && $metadata == *"application-label:'AirBallu'"* ]] || die 'APK label or version mismatch.'
remote=$(git remote get-url --push origin)
repo=jahglow/AirBallu
[[ ${remote%.git} == "https://github.com/$repo" || ${remote%.git} == "git@github.com:$repo" ]] || die 'Unexpected GitHub origin.'
[[ $(gh api "repos/$repo" --jq .id) == 1499170691 && $(gh api user --jq .login) == jahglow ]] || die 'Use the repository owner account.'
if git ls-files | grep -Ei '(^|/)(docs?|plans?)/|\.(apk|jks|keystore|p12|p7b|pem|key|airbackup|age|pass|pfx|zip)$|(^|/)(peer|local)\.properties$'; then
  die 'Remove personal files from the Git index before publishing.'
fi
sha=$(shasum -a 256 "$apk" | awk '{print $1}')
trailer=$(printf '%s\n\n`%s`' "$label" "$sha")
if git rev-parse --verify --quiet "refs/tags/$tag" >/dev/null; then
  [[ $(git rev-list -n1 "$tag") == "$(git rev-parse HEAD)" ]] || die 'Tag points to another revision.'
  [[ $(git tag -l --format='%(contents)' "$tag") == *"$trailer" ]] || die 'This tag has a different APK. Bump the version.'
else
  { cat "$notes"; printf '\n\n%s\n' "$trailer"; } | git tag -a "$tag" -F -
fi
git push --atomic origin refs/heads/main "refs/tags/$tag"
# GitHub hosts the upload. The temporary, unreferenced blob is never part of a source commit.
state=$(gh api "repos/$repo/actions/workflows/publish-apk.yml" --jq .state)
[[ $state == active ]] || die 'Enable the release workflow on main.'
blob=$( { printf '{"encoding":"base64","content":"'; base64 < "$apk" | tr -d '\r\n'; printf '"}'; } |
  gh api -X POST "repos/$repo/git/blobs" --input - --jq .sha )
[[ $blob == "$(git hash-object "$apk")" ]] || die 'Staged asset does not match local APK.'
release=$(gh api -X POST "repos/$repo/releases" -f tag_name="$tag" -f name="AirBallu $version" \
  -f body="$(git tag -l --format='%(contents)' "$tag")" -F draft=true --jq .id)
[[ $release =~ ^[0-9]+$ ]] || die 'Missing draft ID.'
echo "Draft $release ready. Publishing through GitHub Actions."
gh workflow run publish-apk.yml --repo "$repo" --ref main -f release_id="$release" -f blob="$blob" -f sign="$sign"
for ((attempt=0;attempt<36;attempt++)); do
  sleep 5
  published=$(gh api "repos/$repo/releases/$release" --jq 'if .draft then "pending" else .assets[0].digest end')
  if [[ $sign == true && $published =~ ^sha256:[0-9a-f]{64}$ ]]; then
    body=$(gh api "repos/$repo/releases/$release" --jq .body)
    sha=${published#sha256:}
    [[ $body == *"$(printf 'SHA-256\n\n`%s`' "$sha")" ]] || die 'Release checksum mismatch.'
  fi
  if [[ $published == "sha256:$sha" ]]; then
    echo "https://github.com/$repo/releases/tag/$tag"
    exit 0
  fi
  [[ $published == pending ]] || die 'Unexpected release digest.'
done
die "Check the GitHub Actions run and draft $release before retrying."
