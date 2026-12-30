# upp

Static status page for HagiCode sites. It shows whether each monitored site is up, how fast it responds, its availability over the last 30 days and its recent checks, and whether each site's published build matches its repository `main`.

Each result is the last observed check. Availability covers observed checks only, and an overdue result is not a new outage. Outages are recorded as data.

## Install and commands

```sh
pnpm install              # installs from pnpm-lock.yaml
pnpm run dev              # astro dev server
pnpm test            # node --test over tests/**
pnpm run build       # astro build into dist/
pnpm run monitor     # probe enabled sites and write .monitor-data/
pnpm run release-check  # compare each repository's main head with its published commit
pnpm run check:registry # registry-neutrality guard (also run in CI)
```

Node 24 or later is required.

### Local no-data preview

`pnpm run build` with no `.monitor-data/status.json` renders every enabled site in the explicit no-data state (`No data`, `No monitoring snapshot is present in this build`). Building and viewing the page make no monitoring requests. Only `pnpm run monitor` probes sites.

To render a real snapshot locally, run `pnpm run monitor` first (it probes the configured sites over the network) and then `pnpm run build`.

## Configuration

The site list is read from a manifest in the existing Upptime layout (`sites:` with `name`, `url`, and optional `slug`, `expectedStatusCodes`, `method`, `headers`, `timeoutMs`, `maxAttempts`, `enabled`). Set the path with `UPP_SITE_MANIFEST`. The default is `.upptimerc.yml` at the package root.

The repository includes `.upptimerc.yml`, so the default monitor and build commands work without a path override. The site list and Upptime body-text checks are preserved. Top-level Upptime metadata is retained for reference; it does not configure this Astro site's presentation or deployment.

| Key | Meaning |
| --- | --- |
| `name` | Display name. Required. |
| `url` | Absolute `http` or `https` URL. Credentials in the URL are rejected. |
| `slug` | Explicit stable identity. Otherwise derived from `name`. Identities must be unique. |
| `method` | `GET` (default) or `HEAD`. |
| `expectedStatusCodes` | Accepted final statuses. Default: any `2xx`. |
| `headers` | List of `{ name, secret }`. `secret` names an environment variable, never a value. |
| `timeoutMs` | Per-attempt timeout, 1000 to 30000. Default 10000. |
| `maxAttempts` | 1 to 3. Default 2. |
| `enabled` | `false` removes the site from the active list and from new probes. |
| `__dangerous__body_down_if_text_missing` | Nonempty, case-sensitive text required in the response body. GET only. |

Any other key is rejected before probing. A rename changes the derived identity, so set `slug` to keep a site's history when renaming.

Each target carries a `definitionRevision` computed from the unresolved request (method, URL, accepted statuses, header names and secret names, timeout, attempts). Changing a request definition starts a new series. Display names, ordering, and secret values do not.

Monitoring needs every secret referenced by an enabled target. Missing secrets fail preflight before any request is sent. Presentation reads never resolve secrets.

## Monitoring behavior

- Redirects are followed up to 10 hops, and every hop must be HTTP or HTTPS. Authentication headers are sent only to the original origin.
- An attempt covers the whole request, redirects included, under one timeout.
- Up to 4 targets run concurrently (`UPP_CONCURRENCY` overrides this). A slow or failing target does not hold up the others.
- A failed attempt is retried once by default. The run keeps one final observation per target.
- Response time is measured to response headers, in milliseconds. Transport failures have no response time.
- Response bodies are read only for configured body-text checks, streamed within the attempt timeout with bounded matching memory, and never stored. Reading stops once the text matches.
- Failure categories: `unexpected-status`, `missing-body-text`, `timeout`, `dns`, `tls`, `redirect`, `network`.
- Exit codes: `0` when the run completes, including when sites are down. `2` for configuration or preflight problems, such as a missing secret, an unsupported key, or a worst-case probe time over the run budget (`UPP_RUN_BUDGET_MS`, default `600000`). `1` for history access, history data, runner, or validation failures.

## Public snapshot (`status.json`)

The page and `status.json` come from the same validated snapshot. Fields:

- `schemaVersion` (1), `runKey` (`null` for local no-data output), `generatedAt` (UTC).
- `checkIntervalSeconds` (1800), `staleAfterSeconds` (5400), `historyWindowDays` (30), `historyResetReason`.
- `sites[]`: `id`, `name`, `publicUrl` (no credentials or query string), `series.definitionRevision`, `latest` (or `null`), `window`, and `recentChecks` (up to 20, newest first).
- `window`: `startsAt`, `endsAt`, `firstObservedAt`, `successfulChecks`, `totalChecks`, `availabilityPercent`.

Interpreting the numbers:

- `availabilityPercent` is `100 × successfulChecks / totalChecks` over observed checks in the window. It is not continuous uptime. Gaps between observations are excluded, not counted as up or down.
- With no observations, `availabilityPercent` and `latest` are `null`. The page shows `No data`, never zero or one hundred.
- A result is a last observation. When `generatedAt` or the visitor's clock is more than 90 minutes past a site's latest observation, the page marks it overdue. An overdue result is not a new outage.
- A snapshot with a `runKey` must contain this run's observation for every enabled site. A malformed or incomplete supplied snapshot fails the build; it never becomes an empty page.

## Homepage data wall

The homepage reads the same validated snapshot as `status.json` and draws it as a wall instead of a list of services. Nothing on it is measured separately.

- **Verdict band:** the overall state, a bar of up, down and no-data probes, and how old the newest observation is. The age is recomputed on the visitor's clock every 30 seconds.
- **Fleet pulse:** per monitor run, the median response time with the middle 80% of probes, and how many probes were down. Runs more than the freshness threshold apart are drawn as separate segments, so a gap stays a gap.
- **Response time by endpoint:** the latest response of every probe on a log scale, one lane per endpoint kind (page, sitemap, robots, RSS). A probe that never answered sits in a separate "no response" column.
- **Service board:** probes grouped into families by display name (`Docs`, `Docs Sitemap`, `Docs Robots`, `Docs RSS` form one row). Families with a down probe come first. A row opens to the full per-probe facts and recent checks.
- **Sync check:** one square per repository, mismatches first, with the same counts and link as before.

The charts are static SVG. Every value is also present as text or in a visually hidden table, and the entrance animation is skipped under `prefers-reduced-motion`.

Grouping uses the display names, so renaming a probe can move it to another row. It never changes a probe's identity or history.

## Release hash status

`/release-hashes/` compares each registered repository's `main` head commit on GitHub with the commit its published site was built from, read from `/.well-known/hagilight.metadata.json`. The page is cross-linked from the service status page, and the same validated data is served as `/release-hash.json`.

The service status homepage shows a compact sync check entry after the availability summary and response-time charts, before the services list. It gives the sync state and the per-state counts, and links to `/release-hashes/`. It reads the same snapshot at build time, so a build without a snapshot shows the no-data entry, and an invalid snapshot fails the homepage build as it fails the release-hash page. A sync result never changes the availability summary, and an outage never changes the sync entry.

### Registry

The compared repositories are listed in `src/data/release-repositories.json`. Each entry has an `id` (lowercase, unique), a `name`, a GitHub `repository` as `owner/name`, `branch` (always `main`), and an `origin`. The origin must be an exact HTTPS origin: no path, query, fragment, trailing slash, or credentials. Invalid entries fail the check before any request is sent.

To add a repository, append an entry with a new `id`, make sure its site emits the well-known metadata file, and run `pnpm run release-check` locally with `GITHUB_TOKEN` set. Set `UPP_RELEASE_REGISTRY` to a different file to test a candidate registry without editing the committed one.

### States and reasons

| State | Meaning |
| --- | --- |
| `match` | Both hashes are known, and the published commit equals the `main` head or is a prefix of it with at least 7 characters. |
| `mismatch` | Both hashes are known and they differ. The page shows this as abnormal. |
| `unknown` | One side could not be read. The row shows a reason, and no comparison is inferred. |
| `No data` | The build has no snapshot, so the row is not checked yet. |

The summary is `abnormal` when any repository mismatches, `incomplete` when none mismatch but some are unknown, and `normal` only when every repository matches. Unknown reasons are one of: `github-not-found`, `github-forbidden`, `github-rate-limited`, `github-error`, `github-invalid-response`, `metadata-not-found`, `metadata-http-error`, `metadata-invalid`, `metadata-commit-unknown`, `too-large`, `timeout`, `dns`, `tls`, `redirect`, `network`, and `not-checked`. A `200` response whose `Content-Type` is `text/html` is the site's fallback page for a file that was not published, so it is reported as `metadata-not-found` before the body is read.

A registry entry may list `ignoredPaths`, the files the site's deploy workflow ignores. When `main` is ahead of the published commit only by changes to those files, the check reports the published commit as `mainHash` and the repository as `match`. `hagitask-site` uses this for `community-packages.commit`, which its sync workflow commits after a deploy.

### `release-hash.json`

- `schemaVersion` (1), `generatedAt` (UTC), and `runKey` (`null` only for the local no-data state; otherwise `<run-id>:<run-attempt>` or `local:<time>`).
- `repositories[]` in registry order: `id`, `name`, `repository`, `branch`, `publicOrigin`, `state`, `mainHash` (40 hex or `null`; the `main` head, except for an entry with `ignoredPaths`), `publishedHash` (7 to 64 hex or `null`), `publishedBranch`, `publishedBuiltAt`, `checkedAt`, and `reason` (`null` for `match` and `mismatch`).

The file never contains tokens or response bodies. Reasons are fixed categories, so response text cannot reach the output.

### Running the check

```sh
pnpm run release-check
```

The check reads `GITHUB_TOKEN` when it is set, and sends it only to `api.github.com`. Without a token, GitHub's anonymous rate limit applies and rate-limited repositories show as `unknown`. Each repository gets up to two attempts for timeouts and network errors only, with an 8-second timeout per request and four repositories at a time. The whole check must finish inside `UPP_RELEASE_CHECK_BUDGET_MS` (default `120000`). The worst case is checked before any request, so an impossible budget fails early.

Exit codes:

- `0`: the snapshot was written. Mismatches and unknowns are data and do not fail the run.
- `1`: validation or writing failed. The previous `.monitor-data/release-hash.json` is kept.
- `2`: the registry is invalid, the budget is invalid, or the worst case exceeds the budget. No request was made.

The snapshot is written to `.monitor-data/release-hash.json` (or `UPP_MONITOR_OUTPUT`), next to `status.json`.

### Local preview

`pnpm run build` without `.monitor-data/release-hash.json` renders every repository as `No data`, with no GitHub or site requests. A malformed or invalid file fails the build. To preview real results, run `pnpm run release-check` first, which makes network requests, and then `pnpm run build`.

### Assumptions

- Compared repositories are public and readable with `GITHUB_TOKEN`. A private or missing repository shows as `unknown` with `github-not-found`.
- Every compared site serves `/.well-known/hagilight.metadata.json` with `schemaVersion` 1. A site that does not is shown as `unknown`, never as a mismatch.
- Origins are HTTPS. Redirects are followed at most five times, and each hop must also be HTTPS.
- Results are point-in-time observations. There is no history, and a site caught mid-deploy can show a short-lived mismatch until the next run.
