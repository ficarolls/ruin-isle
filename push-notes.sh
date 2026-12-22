#!/bin/sh
# usage: push-notes.sh "what changed"
set -e; R=.local/orchestrate/last-keeper; IDX=$(mktemp -u)
GIT_INDEX_FILE="$IDX" git -c core.safecrlf=false add -f $R 2>/dev/null; GIT_INDEX_FILE="$IDX" git rm -rq --cached --ignore-unmatch "$R/validation/*.log" "$R/lanes/*.md" >/dev/null
TREE=$(GIT_INDEX_FILE="$IDX" git write-tree --prefix=$R/)
git fetch -qf origin refs/orchestrate/last-keeper/notes:refs/tmp/last-keeper/notes
C=$(git commit-tree "$TREE" -p refs/tmp/last-keeper/notes -m "last-keeper: $1")
git push -q origin "$C":refs/orchestrate/last-keeper/notes; git update-ref -d refs/tmp/last-keeper/notes; git ls-tree -r --name-only "$C"
