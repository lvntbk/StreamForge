#!/bin/sh
# Publish only the committed demo tree from the remote default branch.
set -eu
cd "$(git rev-parse --show-toplevel)"
git fetch origin main
main=$(git rev-parse FETCH_HEAD)
git fetch origin gh-pages
previous=$(git rev-parse FETCH_HEAD)
tree=$(git rev-parse "$main:demo")
test "$(git cat-file -t "$tree")" = tree
git cat-file -e "$tree:index.html"
git cat-file -e "$tree:.nojekyll"
if [ "$tree" = "$(git rev-parse "$previous^{tree}")" ]; then
    echo "Demo already published."
    exit 0
fi
commit=$(git commit-tree "$tree" -p "$previous" -m "Publish demo from $main")
git push origin "$commit:refs/heads/gh-pages"
