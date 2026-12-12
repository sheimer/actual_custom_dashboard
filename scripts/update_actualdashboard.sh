#!/bin/bash
set -euo pipefail
umask 022
base=/srv/actualdashboard
export PATH="$base/runtime/bin:/usr/bin:/bin"
unit=actualdashboard.service

if (( EUID == 0 )); then
  echo "Run as your SSH user. Only installation and service control use sudo." >&2
  exit 1
fi
if ! [[ $# == 1 && $1 =~ ^[0-9a-f]{7,40}$ ]]; then
  echo "Usage: $0 short-commit-id" >&2
  exit 2
fi
id=$1
release=$base/releases/$id
previous=$(readlink "$base/app" || true)
if [[ -e $base/app && ! -L $base/app ]]; then
  echo "Expected app to be a symlink or absent." >&2
  exit 1
fi

if [[ ! -d $release ]]; then
  archive=actualdashboard-$id.tar.gz
  work=$(mktemp -d)
  trap 'rm -rf -- "$work"' EXIT
  cd "$work"
  cp "$HOME/$archive" "$HOME/$archive.sha256" .
  checksum=$(sha256sum "$archive")
  if [[ $checksum != "$(cat "$archive.sha256")" ]]; then
    echo "Archive checksum mismatch." >&2
    exit 1
  fi
  commit=$(gzip -dc "$archive" | { git get-tar-commit-id; cat >/dev/null; })
  [[ $commit == "$id"* ]] || { echo "Wrong release ID." >&2; exit 1; }
  mkdir source
  tar -xzf "$archive" -C source
  cd source
  [[ $("$base/runtime/bin/node" -p 'process.versions.node.split(".")[0]') == 26 ]]
  npm ci --omit=dev --cache "$base/npm-cache"
  npm test

  stage=$(sudo mktemp -d "$base/releases/.stage.XXXXXX")
  sudo cp -R --no-preserve=ownership . "$stage/"
  sudo chmod -R u+rwX,go+rX,go-w "$stage"
  sudo mv -T "$stage" "$release"
else
  echo "Reusing installed release $id."
fi

activate() {
  sudo ln -s -- "$1" "$base/app.next" &&
    sudo mv -Tf "$base/app.next" "$base/app" &&
    sudo systemctl restart "$unit" &&
    curl -fsS --retry 5 --retry-connrefused --max-time 3 \
      http://127.0.0.1:3080/custom/ -o /dev/null &&
    systemctl is-active --quiet "$unit"
}

if ! activate "$release"; then
  echo "Activation failed. Inspect $unit and the app symlink." >&2
  if [[ -n $previous && $previous != "$release" ]]; then
    echo "Attempting to restore $previous." >&2
    activate "$previous"
  fi
  exit 1
fi
echo "Serving $release. Verify authentication and the report in the browser."
