#!/bin/bash
# Run on the Apple Silicon Mac. Prefer a verified DMG, otherwise build its release tag.
set -euo pipefail
[[ $(uname -sm) == "Darwin arm64" ]] || { echo "Run on Apple Silicon macOS." >&2; exit 1; }
repo=kamilio/t3code
work=$(mktemp -d "$PWD/kamil-update.XXXXXXXX")
cleanup() {
  if [[ -d $work/mount/Kamil\ Code.app ]]; then hdiutil detach "$work/mount" || return 1; fi
  rm -rf "$work"
}
trap cleanup EXIT
curl -fsSL "https://api.github.com/repos/$repo/releases?per_page=100" -o "$work/releases.json"
version=$(python3 - "$work/releases.json" <<'PY'
import json, re, sys
for r in json.load(open(sys.argv[1])):
    if r['draft'] or not re.fullmatch(r'v\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?',r['tag_name']): continue
    v=r['tag_name'][1:]
    if {'SHA256SUMS',f't3-{v}-linux-x64.tar.gz'} <= {a['name'] for a in r['assets']}:
        print(v)
        break
else: sys.exit('No published Kamil Code release with an SSH runtime.')
PY
)
dest="/Applications/Kamil Code.app"
if [[ ! -w /Applications || -d "$HOME/Applications/Kamil Code.app" ]]; then
  mkdir -p "$HOME/Applications"
  dest="$HOME/Applications/Kamil Code.app"
fi
app_version() { plutil -extract CFBundleShortVersionString raw "$1/Contents/Info.plist"; }
if [[ -d $dest && $(app_version "$dest") == "$version" ]]; then
  echo "Kamil Code $version already installed."
  exit 0
fi
url="https://github.com/$repo/releases/download/v$version"
dmg="Kamil-Code-$version-arm64.dmg"
curl -fsSL "$url/SHA256SUMS" -o "$work/SHA256SUMS"
if awk -v f="$dmg" '$2==f {print; found=1} END {exit !found}' "$work/SHA256SUMS" > "$work/mac.sha"; then
  curl -fL "$url/$dmg" -o "$work/$dmg"
  (cd "$work" && shasum -a 256 -c mac.sha)
  hdiutil attach -readonly -nobrowse -mountpoint "$work/mount" "$work/$dmg"
  app="$work/mount/Kamil Code.app"
else
  echo "Building Kamil Code $version from the published source tag."
  git clone --depth 1 --branch "v$version" "https://github.com/$repo.git" "$work/source"
  (
    cd "$work/source"
    export T3CODE_DESKTOP_UPDATE_REPOSITORY="$repo" PATH="$PWD/node_modules/.bin:$PATH"
    rustup target add aarch64-apple-darwin x86_64-apple-darwin
    pnpm install --frozen-lockfile
    node scripts/build-desktop-artifact.ts --platform mac --target dir --arch arm64 --output-dir "$work/out"
  )
  app="$work/out/mac-arm64/Kamil Code.app"
fi
[[ $(app_version "$app") == "$version" ]]
lipo "$app/Contents/MacOS/Kamil Code" -verify_arch arm64
if pgrep -x "Kamil Code" >/dev/null; then
  echo "Quit Kamil Code, then press Return to finish the update."
  read -r </dev/tty
  if pgrep -x "Kamil Code" >/dev/null; then exit 1; fi
fi
stage=$(mktemp -d "$(dirname "$dest")/.kamil-install.XXXXXXXX")
ditto "$app" "$stage/Kamil Code.app"
if [[ -d $dest ]]; then mv "$dest" "$stage/previous.app"; fi
if ! mv "$stage/Kamil Code.app" "$dest"; then
  if [[ -d $stage/previous.app ]]; then mv "$stage/previous.app" "$dest"; fi
  exit 1
fi
if [[ -d $stage/previous.app ]]; then
  mv "$stage/previous.app" "$HOME/.Trash/Kamil Code previous $(date +%s).app"
fi
rmdir "$stage"
echo "Installed $dest ($version)."
