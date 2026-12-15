# Reusable independent code review request — Claude Code (read only)

Prepare a self-contained, **copy/paste** prompt for the owner's Claude Code PowerShell workflow only after collecting the **actual** target and baseline SHAs. Never send a literal placeholder as if it were a verified value. An assistant self-review is not independent reviewer evidence, and neither is a Claude Code session that has this project conversation's context: the reviewer must be a fresh session started from the prompt below.

~~~text
Review Psysonic Mobile implementation, READ ONLY. DO NOT write or format files,
apply fixes, create commits, modify GitHub issues/PRs, change branches,
merge, delete anything, deploy, install builds, or perform any privileged action
on a device or library.

Repository: Puppies-On-Acid/psysonic-mobile (upstream: Psysonic/psysonic-mobile;
shared code merged from Psysonic/psysonic).
Target branch: <exact owner-selected code branch>.
Exact target HEAD SHA: <40-character SHA checked live>.
Exact comparison baseline SHA: <40-character base checked live>.
Approved scope: <owner-confirmed feature/spec and exclusions>.
Territory touched: <iOS only / Android only / shared touch / shared Rust / desktop-adjacent>.
Register entries (MOBILE.md "Deliberate differences") involved: <list or none>.
Relevant upstream PRs/source changes: <links and dates>.
Changed files/callers/contracts to inspect: <list>.
Reported checks (not claims of independent review): <command, env, outcome, URLs>.
Device and measurement evidence: <device, OS, build SHA, library size, before/after or gaps>.
Known risks and negative paths: <list>.

First read upstream MOBILE.md and CONTRIBUTING.md and the project governance from
the meta/project-hub branch of Puppies-On-Acid/psysonic-mobile (AGENTS.md and
project/QUALITY_GATES.md), then independently verify live GitHub refs and the
actual diff. Do not assume that AGENTS.md exists in this code checkout.

Give:
1. Exact SHA and scope verification; changed file and upstream-delta summary.
2. Findings ordered Critical/High/Medium/Low/Info with file:line evidence,
   reproducible failure scenario, user impact and proposed correction.
3. Missing tests, performance risks, Tauri contract/SQLite/IndexedDB/caching risks,
   queue and download durability risks, iOS/Android parity, desktop regressions,
   accessibility/i18n (all 16 languages) concerns, and any scope creep.
4. Separate verdicts: correctness, regression/architecture, performance,
   security where applicable, and readiness for PR review.
5. Verified checks vs unverified assertions, unresolved issues and
   conditions for acceptance. No implementation or edits.
~~~

The owner returns Claude's report. Compare review target to live HEAD; if the code changes, new findings or a new SHA require reassessment. Prepare a **new** request referencing exact SHA and previous findings instead of assuming the prior approval carries forward.
