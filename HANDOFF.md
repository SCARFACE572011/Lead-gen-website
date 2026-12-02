# LeadZipp search release and incident history

## Production release on 2026-12-01

Find Leads and Market Gaps now serve live results from Overture Maps Places.
Signed-in tests on leadzipp.com returned exact ZIP results in Los Angeles,
Doylestown, and Austin, postcode results in London and Berlin, and results in
all six Market Gaps categories in Berlin.

The first working Vercel deployment was `dpl_CY6aJ1eKjVakwWoC75xaQrWzA3NX`.
The search source defaults to Overture for the browser and server. Vercel
runs `npm run build:production` from `leadzip`. A clean checkout generates the
regional catalog from the current Overture release before running Next.js.
The build uses the pinned Overture CLI and can install the checksum-verified
Linux uv binaries in a temporary directory. A catalog failure stops the
candidate build. The generated archive stays out of public Git history.
To regenerate the catalog locally, run `npm run prepare:catalog` from
`leadzip` with uv installed.
`20261130_live_search_receipts.sql` and `20261201_search_query_options.sql` are
already installed in production.

This repository is public. Refer to environment variables by name and keep
their values out of version control.

---

## Historical incident recorded on 2026-11-30

## 1. TL;DR

Lead search returns **zero results for essentially every query** and has since
**2026-09-02**. The cause is not in the code: **every upstream business-data
provider is unavailable**, and the code then reported that outage as an
ordinary "no businesses found" empty state, which is why it went unnoticed for
three months.

There are **uncommitted local changes** (see §4) that make the failure visible
and add resilience. They are tested and passing but **not committed and not
deployed**. They do **not** restore results — only a working provider key does.

**The single highest-value action is §6: get one working data provider.**
That is a credentials/billing task, not a coding task.

---

## 2. Evidence that it is broken (reproduce it yourself)

**Public endpoint, no auth needed:**

```bash
curl -s -X POST https://leadzipp.com/api/free-audit \
  -H "Content-Type: application/json" \
  -d '{"businessName":"Starbucks Reserve Roastery","location":"Seattle"}'
# => HTTP 503 {"error":"The free checker is temporarily unavailable..."}
```

**Production search history** (table `search_history`, via Supabase REST using
`SUPABASE_SERVICE_ROLE_KEY` from `leadzip/.env.local`):

| Month | Searches | Zero-result |
|---|---|---|
| 2026-05 | 63 | 3% |
| 2026-08 | 29 | 14% |
| 2026-09 | 98 | 86% |
| last 25 (to 2026-11-30) | 25 | **100%** |

The owner ran 7 searches on ZIP `18901` on 2026-11-30 across 5 different
categories (Restaurants, Pharmacies, Manufacturers, Medical Clinics, Property
Management). **All returned 0.**

**No deploy caused this.** The last commit is `6b4513a` (2026-08-19) and search
worked fine on 08-22 and 08-27. The break is external.

---

## 3. Root cause

`searchLeadsCombined` ([leadzip/src/lib/providers/combinedProvider.ts](leadzip/src/lib/providers/combinedProvider.ts))
tries providers in order and falls through on failure:

| # | Provider | Env var | State as of 2026-11-30 |
|---|---|---|---|
| 1 | Google Places | `GOOGLE_PLACES_API_KEY` | **Failing in production.** Needs Google Cloud Console |
| 2 | Yelp | `YELP_API_KEY` | Not configured |
| 3 | HERE | `HERE_API_KEY` | Not configured |
| 4 | TomTom | `TOMTOM_API_KEY` | Not configured |
| 5 | OpenStreetMap | *(none)* | Last resort; sparse, and Overpass was unreachable |

So every search falls all the way to OSM, which is both sparse and flaky →
0 results.

**Two proofs that it is the provider, not rate limiting or our infra:**

1. `/api/free-audit` has **no fallback** — it calls Google only
   ([businessLookup.ts](leadzip/src/lib/businessLookup.ts)) — and returns 503.
2. Rate limiting was **ruled out empirically**: hitting `/api/free-audit`
   repeatedly produced 503, then correct `429`s after exactly 3 calls. The
   limiter counts fine. Upstash Redis `PING` returns `PONG` in ~170ms.

**OSM is extra-sparse by design:** category→tag mapping in
[osmProvider.ts](leadzip/src/lib/providers/osmProvider.ts) maps
`Roofing → craft=roofer`, a tag that barely exists in US OSM data. Several
categories have no useful mapping at all.

**Foursquare is a dead end — do not try to use it.** Verified 2026-09-25:
`api.foursquare.com/v3` returns **HTTP 410 Gone** (retired), and the existing
key is rejected (`401`) by the replacement host
`places-api.foursquare.com`. Reviving it needs both a code migration *and* a
newly minted key. It is deliberately **not** in the fallback chain.

---

## 4. Work already done — UNCOMMITTED, in the working tree

All of it passes: **168/168 unit tests, `tsc --noEmit` clean, eslint clean.**
Verify with `cd leadzip && npm run test:unit && npx tsc --noEmit`.

**Modified:**
- `leadzip/src/types/lead.ts` — added `degraded?: boolean` and
  `providerErrors?: string[]` to `SearchResult`.
- `leadzip/src/lib/providers/combinedProvider.ts` — rewritten as a provider
  loop. A provider that **throws** is recorded in `providerErrors` and sets
  `degraded`; a provider that is reachable and genuinely returns 0 rows is
  **not** degradation. Also **fixes a latent 500**: `searchLeadsOSM` used to be
  called outside the try/catch, so an Overpass timeout escaped as an unhandled
  rejection.
- `leadzip/src/lib/providers/osmProvider.ts` — added a second Overpass endpoint
  (`overpass.kumi.systems`) with per-attempt `AbortController`s, and the error
  path now returns `degraded: true` instead of a bare empty list.
- `leadzip/src/app/(dashboard)/search/page.tsx` — new `degraded` empty state:
  *"Our data provider is not responding — this is a problem on our side, not an
  empty area."* Replaces telling users to widen their radius during an outage.
- `leadzip/next.config.ts` — `/resources` 307 → `/resources/web-design-outreach-kit`
  (bare path used to 404). Verified against a local production build.
- `leadzip/src/lib/providers/foursquareProvider.ts` — comment documenting that
  it is non-functional. No behaviour change.

**New test files:**
- `leadzip/tests/combined-provider-degradation.test.mjs` (7 tests)
- `leadzip/tests/osm-provider-outage.test.mjs` (5 tests)
- `leadzip/tests/helpers/stubs/search-providers.ts`
- `leadzip/tests/helpers/stubs/osm-geocode.ts`

**Not committed on purpose** — the owner had not approved a commit. Confirm
with the owner before committing/deploying.

---

## 5. Tasks for Codex, in priority order

### Task A — Commit and deploy the pending work *(ask the owner first)*
It does not fix search, but it stops the product lying about *why* search is
empty, and prevents a 500 when Overpass times out. Deploy = push to `main`
(Vercel auto-deploys).

### Task B — Refund the search allowance on a degraded search *(not started)*
Today the allowance is reserved **before** the provider call
([searchUsage.ts](leadzip/src/lib/searchUsage.ts) → RPC `reserve_live_search`),
so users burn monthly quota on searches that failed through no fault of theirs.
Needs a new Postgres function (e.g. `release_live_search`) plus a call in
[search/route.ts](leadzip/src/app/api/leads/search/route.ts) when
`results.degraded` is true.
**Requires a hand-applied DB migration — get owner approval. Must be idempotent
so a retry cannot double-refund.**

### Task C — Improve OSM category coverage *(optional, low ceiling)*
Audit `OSM_CATEGORY_TAGS` in `osmProvider.ts`. Several categories map to tags
that are near-absent in US data. Better mappings raise the floor when OSM is
the only provider, but OSM will never be good enough to carry the product.

### Task D — optodiode.com desktop hero bug *(DIFFERENT SITE, no repo here)*
On desktop, the homepage headline "ILLUMINATE. DETECT. INNOVATE." and both CTA
buttons are **invisible**: present in the DOM, hit-testable, `opacity: 1` on the
`<h2>`, but the wrapping `<div>` computes `opacity: 0`. Mobile is correct
(`opacity: 1`). It is an entrance animation on the `homeBannerSlider` that never
fires at desktop widths. WordPress site — needs theme/CSS access nobody has in
this repo.

### Do NOT do
- Do **not** wire Foursquare into the fallback chain (§3).
- Do **not** make `dynamicProvider` or `mockProvider` the active provider. They
  generate **synthetic businesses**. Serving fabricated leads as real ones would
  be far worse than returning zero. `ACTIVE_PROVIDER` in
  [leadDataProvider.ts](leadzip/src/lib/providers/leadDataProvider.ts) must stay
  `'combined'`.

---

## 6. Owner-only actions — THIS is what actually fixes search

An agent cannot do these; they need console access and a payment method.

**Option 1 — repair Google Places (best data).** In Google Cloud Console for the
project behind `GOOGLE_PLACES_API_KEY`, check in this order:
1. **Billing** — active? A lapsed card or an expired 90-day trial around
   2026-09-02 fits the timeline exactly.
2. **Places API (New)** — still enabled?
3. **Quotas** — exceeded?
4. **Key restrictions** — any HTTP-referrer restriction will break server-side
   calls from Vercel. A server key should be unrestricted or IP-restricted.

**Option 2 — add a free fallback key (fastest, ~10 min, no code).** Both are
already wired into the chain; they just need the env var set in Vercel, then a
redeploy:
- `HERE_API_KEY` — free tier ~1,000 requests/day
- `TOMTOM_API_KEY` — free tier ~2,500 requests/day

**To diagnose Google's exact error**, read the Vercel function logs for
`/api/free-audit`. The route logs the real provider code (e.g.
`provider_error: Google Places HTTP 403 REQUEST_DENIED`) while deliberately
showing users only a generic 503. That one log line names the problem outright.

---

## 7. How to verify a fix actually worked

```bash
# 1. Public endpoint should return a score, not 503
curl -s -X POST https://leadzipp.com/api/free-audit \
  -H "Content-Type: application/json" \
  -d '{"businessName":"Starbucks Reserve Roastery","location":"Seattle"}'

# 2. Local build + tests
cd leadzip && npm run test:unit && npx tsc --noEmit && npm run build
```

3. Log into the app and search ZIP `18901` for **Restaurants** — the exact query
   that returned 0 on 2026-11-30. Bucks County PA is not an empty area; a
   correct result is dozens of businesses.
4. Re-check the zero-result rate in `search_history` after a day of real use.
   Healthy is ~3% (the May baseline), not 86%.

**Do not declare this fixed because tests pass.** The tests only prove the code
reports failure honestly. Only step 1 or 3 proves data is flowing again.

---

## 8. Codex capability setup (for whoever runs Codex here)

Codex and Claude Code use the **same skill format**: a folder containing
`SKILL.md` with `name` + `description` frontmatter, both building on the open
agent skills standard (<https://agentskills.io>). Verified 2026-11-30 by diffing
a skill present in both trees — byte-identical, no conversion needed.

- Claude reads `~/.claude/skills/` and `<repo>/.claude/skills/`
- Codex reads `~/.agents/skills/` and `<repo>/.agents/skills/`

`scripts/sync-skills-to-codex.sh` symlinks the former into the latter.
Dry-run by default; `--apply` to execute, `--repo` to include this repo's
skills, `--list` to show what Codex currently sees.

The **`impeccable`** design skill (this repo's `.claude/skills/impeccable`) is
already linked into `.agents/skills/`, so Codex can use it here.

**Do not bulk-sync every skill.** Codex loads each skill's name + description
into a catalog capped at ~2% of the context window (max 10,000 tokens via
`skills.max_context_tokens`). Past that it truncates descriptions and may omit
skills entirely. There are ~370 `SKILL.md` files in the Claude plugin caches;
syncing them all makes skill selection *worse*, not better.

`~/.codex/config.toml` on this machine already sets
`project_doc_fallback_filenames = ["CLAUDE.md"]`, so **Codex reads `CLAUDE.md`
as its AGENTS.md** — no duplicate instruction file is needed.

---

## 9. Gotchas

- **Repo is public.** Never commit keys. `leadzip/.env.local` is gitignored —
  keep it that way.
- **Next.js 16.2.6** with breaking changes. `leadzip/AGENTS.md` says to read
  `leadzip/node_modules/next/dist/docs/` before writing Next-specific code.
- **Empty pools are never cached** ([search/route.ts](leadzip/src/app/api/leads/search/route.ts),
  the `poolLeads.length > 0` guard). Good: a transient outage cannot poison
  `leads_cache` for its 12h TTL. Preserve that guard.
- **Rate limiters fail CLOSED by design** on money-spending routes. A 503 from
  `/api/free-audit` can mean either a limiter outage or a provider failure —
  they share a user-facing message and are only distinguishable in the logs.
- **Overpass is genuinely unreliable.** Both public endpoints were unreachable
  for >30s from two networks on 2026-09-25 while every other host responded in
  under a second. Treat OSM as a floor, never a plan.
- **A pre-existing `text-[10px]`** in `search/page.tsx` trips the project's
  design-system hook. It predates this work and is unrelated — left alone
  deliberately.
