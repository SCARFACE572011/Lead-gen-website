#!/usr/bin/env bash
#
# sync-skills-to-codex.sh — make Claude Code skills available to OpenAI Codex.
#
# WHY THIS WORKS AT ALL
# ---------------------
# Codex skills and Claude Code skills are the SAME on-disk format: a directory
# containing SKILL.md with YAML frontmatter (`name`, `description`). Both build
# on the open agent skills standard (https://agentskills.io). Verified on this
# machine 2026-11-30 by diffing a skill present in both trees — byte-identical,
# no conversion, no openai.yaml needed.
#
# Claude reads:  ~/.claude/skills/            and  <repo>/.claude/skills/
# Codex reads:   ~/.agents/skills/            and  <repo>/.agents/skills/
#
# So this script symlinks the former into the latter. Symlinks (not copies) mean
# updating a skill in Claude updates it in Codex too; Codex follows symlinked
# skill folders.
#
# READ THIS BEFORE SYNCING EVERYTHING
# -----------------------------------
# More skills is NOT better. Codex loads every skill's name + description into
# an initial catalog capped at ~2% of the context window (raisable to 10,000
# tokens via `skills.max_context_tokens`). Past that, Codex shortens
# descriptions and may silently omit skills. This machine has ~370 SKILL.md
# files across the Claude plugin caches; syncing them all would blow that budget
# and make skill selection WORSE. Sync what you actually use.
#
# USAGE
#   ./scripts/sync-skills-to-codex.sh                 # dry run (default), user skills
#   ./scripts/sync-skills-to-codex.sh --apply         # actually create symlinks
#   ./scripts/sync-skills-to-codex.sh --apply --repo  # also sync this repo's skills
#   ./scripts/sync-skills-to-codex.sh --apply --plugins   # also sync plugin skills (noisy!)
#   ./scripts/sync-skills-to-codex.sh --apply --force # replace existing entries
#   ./scripts/sync-skills-to-codex.sh --list          # just show what Codex sees now
#
# Nothing is deleted unless --force, and even then only the specific entry being
# replaced. Existing plain-directory copies are left alone by default.

set -euo pipefail

CLAUDE_USER_SKILLS="$HOME/.claude/skills"
CLAUDE_PLUGIN_CACHE="$HOME/.claude/plugins/cache"
CODEX_USER_SKILLS="$HOME/.agents/skills"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REPO_CLAUDE_SKILLS="$REPO_ROOT/.claude/skills"
REPO_CODEX_SKILLS="$REPO_ROOT/.agents/skills"

APPLY=0 FORCE=0 DO_REPO=0 DO_PLUGINS=0 LIST_ONLY=0
for arg in "$@"; do
  case "$arg" in
    --apply)   APPLY=1 ;;
    --force)   FORCE=1 ;;
    --repo)    DO_REPO=1 ;;
    --plugins) DO_PLUGINS=1 ;;
    --list)    LIST_ONLY=1 ;;
    -h|--help) sed -n '2,40p' "$0"; exit 0 ;;
    *) echo "unknown option: $arg (try --help)" >&2; exit 2 ;;
  esac
done

linked=0 skipped=0 replaced=0

say() { printf '%s\n' "$*"; }

if [[ $LIST_ONLY -eq 1 ]]; then
  say "Skills Codex can currently see in $CODEX_USER_SKILLS:"
  if [[ -d "$CODEX_USER_SKILLS" ]]; then
    for d in "$CODEX_USER_SKILLS"/*/; do
      [[ -e "$d" ]] || continue
      name="$(basename "$d")"
      if [[ -L "${d%/}" ]]; then kind="symlink -> $(readlink "${d%/}")"; else kind="copy"; fi
      [[ -f "$d/SKILL.md" ]] && valid="ok" || valid="NO SKILL.md"
      printf '  %-34s %-6s %s\n' "$name" "$valid" "$kind"
    done
  else
    say "  (directory does not exist)"
  fi
  exit 0
fi

# Link one skill directory into a Codex skills directory.
link_skill() {
  local src="$1" destdir="$2" name
  name="$(basename "$src")"
  local dest="$destdir/$name"

  # Only real skills: a directory containing SKILL.md.
  [[ -f "$src/SKILL.md" ]] || return 0

  if [[ -e "$dest" || -L "$dest" ]]; then
    if [[ $FORCE -eq 1 ]]; then
      if [[ $APPLY -eq 1 ]]; then
        rm -rf "$dest"
        ln -s "$src" "$dest"
      fi
      say "  REPLACE  $name"
      replaced=$((replaced + 1))
    else
      say "  skip     $name (already present; --force to replace)"
      skipped=$((skipped + 1))
    fi
    return 0
  fi

  if [[ $APPLY -eq 1 ]]; then
    mkdir -p "$destdir"
    ln -s "$src" "$dest"
  fi
  say "  LINK     $name"
  linked=$((linked + 1))
}

say "Claude -> Codex skill sync"
say "  mode:   $([[ $APPLY -eq 1 ]] && echo APPLY || echo 'DRY RUN (pass --apply to execute)')"
say "  target: $CODEX_USER_SKILLS"
say ""

say "User skills ($CLAUDE_USER_SKILLS):"
if [[ -d "$CLAUDE_USER_SKILLS" ]]; then
  for d in "$CLAUDE_USER_SKILLS"/*/; do
    [[ -e "$d" ]] || continue
    link_skill "${d%/}" "$CODEX_USER_SKILLS"
  done
else
  say "  (none found)"
fi

if [[ $DO_REPO -eq 1 ]]; then
  say ""
  say "Repo skills ($REPO_CLAUDE_SKILLS) -> $REPO_CODEX_SKILLS:"
  if [[ -d "$REPO_CLAUDE_SKILLS" ]]; then
    for d in "$REPO_CLAUDE_SKILLS"/*/; do
      [[ -e "$d" ]] || continue
      link_skill "${d%/}" "$REPO_CODEX_SKILLS"
    done
  else
    say "  (none found)"
  fi
fi

if [[ $DO_PLUGINS -eq 1 ]]; then
  say ""
  say "Plugin skills ($CLAUDE_PLUGIN_CACHE) — WARNING: this is a lot, see the"
  say "context-budget note at the top of this script:"
  if [[ -d "$CLAUDE_PLUGIN_CACHE" ]]; then
    # Only skills that live in a .../skills/<name>/SKILL.md layout.
    while IFS= read -r skillmd; do
      link_skill "$(dirname "$skillmd")" "$CODEX_USER_SKILLS"
    done < <(find "$CLAUDE_PLUGIN_CACHE" -type f -name SKILL.md -path "*/skills/*" 2>/dev/null | sort)
  else
    say "  (none found)"
  fi
fi

say ""
say "linked=$linked replaced=$replaced skipped=$skipped"
if [[ $APPLY -eq 0 ]]; then
  say ""
  say "Dry run only — nothing was written. Re-run with --apply to make it real."
else
  say ""
  say "Done. Verify with: $0 --list"
  say "In Codex, type \$ to list skills, or just describe the task and let it pick."
fi
