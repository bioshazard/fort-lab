#!/usr/bin/env bash
# Publish a complete single-file site via the built-in GitHub Pages Action.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
if [[ -n $(git status --porcelain --untracked-files=normal) ]]; then
  echo "Commit changes before publishing a traceable build." >&2
  exit 1
fi
npm test
npm run build
parent=()
if git ls-remote --exit-code origin refs/heads/gh-pages >/dev/null; then
  git fetch origin refs/heads/gh-pages
  parent=(-p "$(git rev-parse FETCH_HEAD)")
fi
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
export GIT_INDEX_FILE="$stage/index"
touch dist/.nojekyll
git --work-tree="$PWD/dist" add --force --all
tree=$(git write-tree)
git cat-file -e "$tree:index.html"
commit=$(git commit-tree "$tree" "${parent[@]}" -m "Deploy Fort Lab from $(git rev-parse HEAD)")
git push origin "$commit:refs/heads/gh-pages"
