#!/usr/bin/env bash
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"
tmp=$(mktemp -d "${TMPDIR:-/tmp}/lendloop-scan.XXXXXXXX")
trap 'rm -rf "$tmp"' EXIT

version=8.30.1
case "$(uname -sm)" in
  "Darwin arm64") platform=darwin_arm64; sha=b40ab0ae55c505963e365f271a8d3846efbc170aa17f2607f13df610a9aeb6a5 ;;
  "Darwin x86_64") platform=darwin_x64; sha=dfe101a4db2255fc85120ac7f3d25e4342c3c20cf749f2c20a18081af1952709 ;;
  "Linux aarch64") platform=linux_arm64; sha=e4a487ee7ccd7d3a7f7ec08657610aa3606637dab924210b3aee62570fb4b080 ;;
  "Linux x86_64") platform=linux_x64; sha=551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb ;;
  *) echo "Unsupported platform: $(uname -sm)" >&2; exit 1 ;;
esac
archive=".local/gitleaks_${version}_$platform.tar.gz"
mkdir -p .local
if [[ -f "$archive" ]]; then
  cp "$archive" "$tmp/gitleaks.tar.gz"
fi
if [[ ! -f "$tmp/gitleaks.tar.gz" ]] || ! echo "$sha  $tmp/gitleaks.tar.gz" | shasum -a 256 -c -; then
  curl -fsSL --connect-timeout 10 --max-time 120 --retry 2 -o "$tmp/gitleaks.tar.gz" \
    "https://github.com/gitleaks/gitleaks/releases/download/v$version/gitleaks_${version}_$platform.tar.gz"
  echo "$sha  $tmp/gitleaks.tar.gz" | shasum -a 256 -c -
  cp "$tmp/gitleaks.tar.gz" "$archive.tmp.$$"
  mv -f "$archive.tmp.$$" "$archive"
fi
tar -xzf "$tmp/gitleaks.tar.gz" -C "$tmp" gitleaks

# Scan current contents, including unstaged edits, without copying ignored files or following links.
mkdir "$tmp/files"
git ls-files --cached --others --exclude-standard -z |
  while IFS= read -r -d '' file; do
    if [[ -f "$file" && ! -L "$file" ]]; then
      printf '%s\0' "$file"
    fi
  done | tar -cf - --null -T - | tar -xf - -C "$tmp/files"

(cd "$tmp/files" && "$tmp/gitleaks" dir --redact --verbose .)
if [[ ${1:-} == --history ]]; then
  "$tmp/gitleaks" git --redact --verbose --log-opts=HEAD
fi
