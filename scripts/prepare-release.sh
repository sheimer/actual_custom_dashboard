#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."

if (( $# != 0 )) && ! [[ $# == 2 && $1 == --upload && $2 =~ ^[a-zA-Z0-9_][a-zA-Z0-9_.@-]*$ ]]; then
  echo "Usage: $0 [--upload ssh-alias]" >&2
  exit 2
fi
if [[ -n $(git status --porcelain) ]]; then
  echo "Commit or set aside local changes before packaging." >&2
  exit 1
fi
commit=$(git rev-parse HEAD)
id=$(git rev-parse --short "$commit")
archive=actualdashboard-$id.tar.gz
npm test
mkdir -p dist
git archive --format=tar.gz -o "dist/$archive" "$commit" -- \
  package.json package-lock.json server.js actual public fixtures test
cd dist
sha256sum "$archive" | tee "$archive.sha256"
if (( $# )); then
  scp "$archive" "$archive.sha256" "$2:"
fi
echo "On the host run: /srv/update_actualdashboard.sh $id"
