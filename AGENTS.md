# Upp - Agent Configuration

## Root Configuration

Inherits all behavior from `/AGENTS.md` at the monorepo root. Local rules extend or override the root file for this repository.

## Project Context

This repository is the static status page for HagiCode sites (status.hagicode.com), built with Astro 7 (static output) and deployed on Cloudflare via `wrangler.jsonc` assets, publishing alongside `dist/` on `gh-pages`. A scheduled GitHub Actions workflow probes each configured site, keeps a bounded history as a run artifact (`checkpoint.json`), and the page renders the latest validated snapshot plus `/status.json`. It also serves a release-hash sync check at `/release-hashes/` and `/release-hash.json`, comparing each registered repository's `main` head against its published commit.

## Working Directory

Run commands from `repos/upp/`.

## Key Commands

```bash
pnpm install
pnpm run dev
pnpm run build
pnpm test
pnpm run monitor          # probe enabled sites, write .monitor-data/
pnpm run release-check    # compare registered repos' main head vs published commit
pnpm run check:registry   # registry-neutrality guard (also run in CI)
pnpm run test:registry    # node --test for the registry-neutrality guard
```

`pnpm run build` with no `.monitor-data/status.json` renders every site in the explicit no-data state and makes no network requests; only `pnpm run monitor` probes sites. `pnpm test` runs `node --test` over `tests/**/*.test.mjs`.

## Key Paths

- `src/lib/`: status/release-hash domain logic (`status.mjs`, `load-status.mjs`, `release-hash.mjs`, `load-release-hash.mjs`, `paths.mjs`, `present.mjs`, `wall.mjs`, `wall-charts.mjs`)
- `src/pages/`: `index.astro` (status wall), `status.json.ts`, `release-hashes.astro`, `release-hash.json.ts`
- `src/components/status/`, `src/components/wall/`: Astro/UI components
- `src/layouts/StatusLayout.astro`: page shell (theme CSS, analytics and consent popup)
- `src/scripts/`: browser scripts (`status-freshness.js`, `wall-readout.js`); `src/styles/status.css`: page styles
- `src/data/release-repositories.json`: registry of repositories compared by the release-hash check
- `scripts/monitor/`: probing (`run.mjs`, `check.mjs`, `history.mjs`, `config.mjs`)
- `scripts/release-hash/`: `run.mjs`, `fetch.mjs`
- `scripts/check-registry-neutrality.mjs`: registry guard behind `check:registry` (tests in `scripts/check-registry-neutrality.node-test.mjs`)
- `tests/`: `node --test` suites (`monitor/`, `release-hash/`, `status/`, `site/`) and their fixtures in `tests/fixtures/`
- `.upptimerc.yml`: site manifest (Upptime-layout `sites:` list); path overridable via `UPP_SITE_MANIFEST`
- `.github/workflows/monitor.yml`: scheduled probe (`3/30 * * * *`, every 30 minutes, `main` only), budgets via `UPP_RUN_BUDGET_MS` / `UPP_RELEASE_CHECK_BUDGET_MS`
- Other env overrides: `UPP_MONITOR_OUTPUT` (default `.monitor-data/`), `UPP_RELEASE_REGISTRY` (default `src/data/release-repositories.json`), `UPP_CONCURRENCY` (default 4), `UPP_DEFAULT_BRANCH` (default `main`)
- `.github/workflows/deploy-gh-pages.yml`: downloads the monitor run's validated `dist/` artifact and publishes it to `gh-pages` (no rebuild/re-probe)

## Agent Guidelines

- Any manifest key not in the documented set (`name`, `url`, `slug`, `expectedStatusCodes`, `method`, `headers`, `timeoutMs`, `maxAttempts`, `enabled`, `__dangerous__body_down_if_text_missing`) is rejected before probing.
- A site's identity is its `slug`, or one derived from `name`; renaming without setting `slug` starts new history.
- `status.json` / `release-hash.json` are built only from a validated snapshot; a malformed or incomplete snapshot fails the build rather than producing a partial page.
- Response bodies are read only for configured body-text checks and are never stored; secrets referenced by `headers.secret` are read from environment variables, never written to output.
- Keep `@hagicode/hagilight` and `@hagicode/hagilight-core` pinned to the same exact version.
- Colours and radius come from `@hagicode/ui/theme.css`, loaded in `src/layouts/StatusLayout.astro` before `src/styles/status.css`. Only the theme CSS is used, so keep `autoInstallPeers: false` in `pnpm-workspace.yaml` (it keeps React, Tailwind and Radix out).
- To add a release-hash target, append an entry to `src/data/release-repositories.json` with a unique `id` and an exact HTTPS `origin` (no path/query/credentials), then run `pnpm run release-check` locally with `GITHUB_TOKEN` set.

## References

- `README.md`

## Publication

- `monitor.yml` probes on a schedule (`3/30 * * * *`) and its job runs only on `main`; it uploads the validated `dist/` and `checkpoint.json` as a run artifact. `deploy-gh-pages.yml` publishes that artifact to `gh-pages` without rebuilding or re-probing.
- Commit and push to `origin` (the NAS). `.gitea/workflows/sync-main.yml` on the NAS keeps GitHub's `main` following the NAS `main` (fast-forward only, every 30 minutes and on push to `main`); do not push to GitHub yourself.

## Package management

- The repository uses pnpm, pinned in `package.json` `packageManager`. Run `corepack enable` once, then `pnpm install`. `pnpm-lock.yaml` is the only lockfile; do not commit `package-lock.json`.
- Settings live in `pnpm-workspace.yaml`. `allowBuilds` lists the dependencies whose install scripts may run (reviewed individually, `false` means reviewed and denied); review any new dependency that has an install script and add it there.
- `overrides` in `pnpm-workspace.yaml` pins `vite` to a patched 8.3.x (the advisories are in the comment there). Do not drop it without checking its advisory.
- A local registry mirror belongs in `~/.npmrc` only. Never commit a `registry=` line or a mirror URL; `pnpm run check:registry` (also run in CI) fails on any non-`registry.npmjs.org` `tarball` in the lockfile and on mirror hosts in tracked files.
- Undeclared imports fail under pnpm's strict layout: declare the package instead of hoisting it.
