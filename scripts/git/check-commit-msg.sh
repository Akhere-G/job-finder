#!/bin/sh
set -eu

message=$(grep -v '^#' "$1")
subject=$(printf '%s\n' "$message" | head -n 1)

conventional='^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([a-z0-9][a-z0-9-]*\))?!?: [^ ].*$'
git_generated='^(Merge |Revert "|fixup! |squash! |amend! )'
ai_attribution='co-authored-by:.*(claude|anthropic|openai|codex|copilot|chatgpt|gemini|cursor)|noreply@anthropic\.com|generated (with|by) |(written|authored|created) (by|with) (claude|codex|chatgpt|copilot|gemini|an? ai|an assistant)|🤖'

if ! printf '%s\n' "$subject" | grep -Eq "$conventional|$git_generated"; then
  echo "Commit subject is not a Conventional Commit with a lowercase scope:"
  echo "  $subject"
  echo "Expected e.g. feat(db): add job index"
  exit 1
fi

if printf '%s\n' "$message" | grep -Eiq "$ai_attribution"; then
  echo "Commit message contains AI attribution. Remove it:"
  printf '%s\n' "$message" | grep -Ei "$ai_attribution" | sed 's/^/  /'
  exit 1
fi
