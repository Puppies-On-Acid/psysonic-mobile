# Psysonic Mobile engineering quality and verification gates

**Purpose:** precise evaluation criteria for a high-quality owner-approved change. These extend, but must never weaken or contradict, the upstream [MOBILE.md](https://github.com/Psysonic/psysonic-mobile/blob/main/MOBILE.md), the [contributing guide](https://github.com/Psysonic/psysonic/blob/main/CONTRIBUTING.md), [frontend tests guidance](https://github.com/Psysonic/psysonic/blob/main/src/test/README.md) and upstream CI. Mirrors the desktop hub's [QUALITY_GATES](https://github.com/Puppies-On-Acid/psysonic/blob/meta/project-hub/project/QUALITY_GATES.md), adapted for the mobile apps. Verify the live versions every time.

**Provenance of the mobile-specific rules below:** read from the MOBILE.md and CONTRIBUTING.md in fork main [`8aaf7a35`](https://github.com/Puppies-On-Acid/psysonic-mobile/commit/8aaf7a35bdf1b15ab7f52b34775aa8b121741bc8) on 2026-12-15. Upstream mobile main (`99acd000` that day) was not re-read; re-read it each time.

## What a great result requires (check against the actual change)

1. **Scope / reviewability:** one coherent user problem, owner-approved behavior, explicit inclusions/exclusions, safe rollback, minimal unrelated diffs.
2. **Correctness / regression:** positive/negative cases, malformed/missing data, interrupted operations (process kill, offline, reconnect), mixed-server and large-library behavior. Preserve downloaded media and pin membership, queue-clear and multi-server semantics, and canonical Navidrome IDs and tags.
3. **Architecture / maintainability:** obey React feature-folder layering and the dependency-cruiser guard, no new cycles, Rust/TypeScript Tauri command/event/payload contracts (additive where possible), no undocumented settings or SQLite/IndexedDB migration breakage. Persisted stores go through `safeStorage` / `largeAwareStorage`, never raw `localStorage`.
4. **Mobile territory (MOBILE.md):** iOS-only code stays in iOS territory, Android-only in Android territory; shared touch code works on **both** phones; desktop behavior is unchanged and mobile differences sit behind `IS_MOBILE_SHELL` or `cfg(mobile)`; a single early gate plus a separate touch file is preferred over scattering conditionals through desktop components; the touch view uses the same stores and handlers as desktop. A change to behavior listed in the register of deliberate differences must update the register and leave a pointer comment at the code.
5. **End-user quality on a phone:** responsive taps and scrolling, no foreground stalls, no lost queue or downloads, accessible touch targets, stable navigation, clear error behavior, consistent themes, no unnecessary data churn. Describe the user-visible before/after flow.
6. **Translations:** new strings, including mobile-only text, in all 16 languages (MOBILE.md). This is stricter than the desktop CONTRIBUTING allowance for follow-up translations.
7. **Measured performance:** see the measurement rule below. Claims of "faster" or "no stalls" need before/after evidence on named builds; a correlation in a log is not a proven root cause.
8. **Tests / CI:** run applicable checks, report exact results and gaps, use latest-head CI for actual PR readiness; don't transfer green status from an old SHA.
9. **Independent adversarial review:** significant checkpoints get a **read-only** Claude Code review through the owner's PowerShell CLI workflow, pinned to exact SHA with security, UX, performance, negative cases, findings and decisions. Any code change after review requires assessing/repeating exact-head review.
10. **Documentation / handoff:** describe functionality, API/settings/migration consequences, manual reproduction, measurement evidence, open risks and next action; update the project hub truthfully.
11. **Owner gates:** obtain owner approval for significant choices, work expansion, PR creation, merge/release, test-build distribution, signing changes or destructive/privileged effects; passing tests does not provide any of those authorizations.

## Upstream rules to check on every PR candidate

Re-read upstream [CONTRIBUTING](https://github.com/Psysonic/psysonic/blob/main/CONTRIBUTING.md) each time.

- **Commit messages:** a short, human-readable summary of what changed and why. **No references to assistants, IDEs, tools or how the message was produced**, in commit messages, PR titles or PR descriptions. Check every commit on a branch before the owner submits it; history that fails this needs the owner's decision to rewrite.
- **License / NOTICE:** new code must stay GPLv3-compatible. Opening a PR agrees that the contribution is covered by the additional app-distribution permission in `NOTICE.md`. This is the owner's decision when the owner opens a PR; the assistant never opens one.
- **Toolchain:** Rust 1.98 or newer (`rust-version` in `src-tauri/Cargo.toml`), Node as required by `package.json`. Android local builds need the Android SDK, NDK, CMake with Ninja and JDK 17; after `npx tauri android init` run `node src-tauri/android/patch-gen.mjs`. Test APKs use `CARGO_PROFILE_DEV_OPT_LEVEL=3 CARGO_PROFILE_DEV_DEBUG=line-tables-only` because unoptimised Rust is too slow on a phone.
- **Targets:** per upstream, PRs target `main`; for this fork, the target of any PR (fork main, upstream mobile main or Psysonic/psysonic main) is an owner decision (D-005).
- **Merges of Psysonic `main` into mobile `main`:** branch `sync/main-<short sha>`, merge commit kept (not squashed), desktop behavior wins in conflicts then the mobile gate goes back on top, follow new features into the touch UI (MOBILE.md "Keeping up with `main`"). The `psysonic` remote is read-only.
- **Hot-path coverage gates are required in CI:** frontend `npm run test:coverage` then `bash scripts/check-frontend-hot-path-coverage.sh`; Rust `cargo llvm-cov` as in `rust-tests.yml`, then `bash scripts/check-hot-path-coverage.sh`. A PowerShell equivalent is acceptable local evidence if stated.
- **PR description:** what changed, who will notice, how to verify manually, Tauri boundary changes (or an explicit statement that there are none), persisted-settings impact, and the single `Runtime benchmark:` line. Template: [PR_DESCRIPTION](https://github.com/Puppies-On-Acid/psysonic-mobile/blob/meta/project-hub/project/templates/PR_DESCRIPTION.md).
- **`ci-ok`** in `ci-main.yml` is the merge gate; check the job list on the exact head.

## Applicability-driven local checks

**Frontend from repository root** (consult current package.json and MOBILE.md):

~~~powershell
npm run prebuild:release-notes
npx tsc --noEmit -p .
npm run lint
npm run dep:check
npx vitest run
npx vitest run -c vitest.mobile.config.ts
npm run test:coverage
npm run build
~~~

Both Vitest configurations are required for mobile work: the default config and `vitest.mobile.config.ts`. `prebuild:release-notes` generates modules that tests need; do not misdiagnose a missing generated module as a feature regression without checking generation first.

**Rust / Tauri** from `src-tauri`:

~~~powershell
cargo test --workspace --all-targets
cargo clippy --workspace --all-targets -- -D warnings
~~~

`cargo check` on the desktop does not compile the `cfg(mobile)` arms. When code under "Shared Rust" in MOBILE.md changes, build for both phones.

**Mobile CI and builds** (workflows start by hand, `gh workflow run <file> -f mode=…`, and run on mobile `main` unless `--ref` names a branch):

- `android.yml` mode `check` (and `apk` for a test build only when the owner asks); `ios.yml` mode `check`. For shared touch code run **both** after pushing.
- `android-lint.yml` runs on pull requests touching `src-tauri/android/`; new errors beyond `lint-baseline.xml` fail. Locally after `patch-gen.mjs`: `./gradlew :app:lintUniversalRelease` in `src-tauri/gen/android`.
- Android Auto changes: test with Google's Desktop Head Unit where possible; CarPlay and Siri read the same car content path (`src/features/mobileShell/car/`).

**Manual smoke on a real phone, targeted by change:** cold start with a large download set, first library sync, scrolling and taps during startup, queue clear then force-close then relaunch with sync on and off, offline mode and reconnect, downloads continuing in the background, Android Auto/CarPlay lists, and existing downloads intact after install. Record the device, OS, build SHA and library size, and label results owner-reported.

## Measurement rule (runtime benchmarks and on-device timing)

**Authoritative text for the benchmark line:** the "Runtime benchmarks" section of upstream CONTRIBUTING (`required`, `smoke`, or `not applicable - reason`); upstream wins if this summary differs. The built-in desktop benchmark CLI covers shared pages and queries; it does not measure phone startup or touch latency.

For mobile startup, tap latency, large-library, download-index, database-write, queue-persistence and car-snapshot changes:

- Compare **base SHA** and **candidate SHA** on the same device, same OS build, same build profile (including the Rust opt-level above), same library and download counts, same server, with the same cold/warm run counts and show variance.
- Record phase timings, not only totals, and state whether instrumentation was enabled in each run.
- Provisional goals in [issue #1](https://github.com/Puppies-On-Acid/psysonic-mobile/issues/1) (cold start interactive within 2 s, p95 tap latency within 100 ms, no foreground stalls over 250 ms) are **proposals until the owner confirms them**, and issue #1 says to baseline before finalizing.
- Do not commit raw device logs, server addresses, track identifiers or personal library names. Summarize sanitized aggregates.

## Mandatory reviewer and PR-ready report

The report must contain: **goal and approved spec; exact repo/base/head SHAs; changed paths; UI and API contract impacts; mobile territory (iOS/Android/shared/desktop) and register impact; test commands/results and missing checks; CI run links on the exact head; measured before/after performance or reason N/A; independent review SHA/verdict/findings/dispositions; device smoke results; compatibility risks; rollback; open owner decisions**.

If anything relevant remains unverified, mark the state **NOT READY / pending** rather than silently lowering criteria. For governance/doc-only updates, source-link validation, branch isolation, link checks and owner policy ratification replace code/test/measurement gates.
