# LeadZipp — repo guide for coding agents

Read this first. It is also what OpenAI Codex loads as its instruction file
(`~/.codex/config.toml` sets `project_doc_fallback_filenames = ["CLAUDE.md"]`),
so it must stay accurate for both Claude Code and Codex.

## ⚠️ Current production incident

**Lead search has returned ~0 results since 2026-09-02 and is still broken.**
Before touching search, provider, or audit code, read **[HANDOFF.md](HANDOFF.md)**
— it has the evidence, the root cause, what is already fixed, and the ordered
task list. Do not start debugging from scratch.

## What this repo actually is

LeadZipp is a **Next.js 16 SaaS** that finds local businesses by ZIP code or
city, scores each one's web presence ("Digital Health Score"), and sells that
list to small marketing agencies as a prospecting tool. Live at
**leadzipp.com**, deployed on Vercel from `main`.

> Note: an older version of this file described the repo as an outreach
> pipeline for Optodiode. That is wrong — Optodiode is an unrelated project.
> The scrapers in `src/` are leftovers from that era, not the product.

## Layout — where things live

| Path | What it is |
|---|---|
| `leadzip/` | **The product.** Next.js 16 app, Supabase, Stripe. Nearly all work happens here |
| `leadzip-owner/` | Separate owner/admin dashboard app (Next.js, dev port 3001) |
| `outreach/` | Cold-outreach drafts, ad creative, launch channel research. Content, not code |
| `scripts/` | Repo-level utilities (e.g. `sync-skills-to-codex.sh`) |
| `src/`, `data/` | **Legacy.** Standalone Python scrapers from an earlier project. Not part of the app |

`leadzip/AGENTS.md` warns that this is **Next.js 16**, which has breaking
changes versus older training data. Read
`leadzip/node_modules/next/dist/docs/` before writing Next-specific code.

## Working in `leadzip/`

```bash
cd leadzip
npm run dev          # local dev
npm run test:unit    # node --test, tests/*.test.mjs  (168 tests, keep them green)
npx tsc --noEmit     # typecheck
npm run build        # production build
```

- **Deploy = push to `main`**, which auto-deploys to production on Vercel.
  Never push `main` without the owner explicitly asking.
- Secrets live in `leadzip/.env.local` (gitignored). **This repo is PUBLIC —
  never commit keys, and reference env vars by name only.**

## House rules that have bitten before

- **Never fabricate data.** No invented leads, testimonials, customer counts or
  metrics. LeadZipp has zero paying customers; plan copy accordingly. Product
  claims must trace to real code — plan limits live in
  `leadzip/src/lib/planPolicy.ts`.
- **Never switch the active provider to `dynamicProvider` or `mockProvider`.**
  They generate synthetic businesses. Serving fabricated leads as real would be
  far worse than returning zero. `ACTIVE_PROVIDER` in
  `leadzip/src/lib/providers/leadDataProvider.ts` stays `'combined'`.
- **An empty result is not the same as a broken one.** `SearchResult.degraded`
  exists precisely because conflating them hid a three-month outage. Never
  render a degraded result as "no businesses found".
- **Verify before claiming a fix.** Green tests prove the code reports failure
  honestly; only a real search returning real businesses proves data flows.
- **Email:** any outbound mail goes from `leadzipllc@gmail.com` only.

## Agent skills

Claude reads `.claude/skills/`; Codex reads `.agents/skills/`. They are the same
format (the open standard at agentskills.io), so `.agents/skills/impeccable` is
a symlink to the Claude copy. `scripts/sync-skills-to-codex.sh` maintains this —
run it with `--list` to see what Codex currently sees.
