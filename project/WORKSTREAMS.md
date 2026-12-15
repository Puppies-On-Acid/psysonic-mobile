# Workstreams and running work tally

**Maintenance rule:** this is a durable index of PSM workstream identifiers and broad lifecycle states. [GitHub handoff #3](https://github.com/Puppies-On-Acid/psysonic-mobile/issues/3) is the **one** authority for immediate priority and checkpoint; **linked work issues** track open gates and evidence. Do not mirror their detailed changing checklists here. Verify exact commits and record who/when. [Issue tracking conventions](https://github.com/Puppies-On-Acid/psysonic-mobile/blob/meta/project-hub/project/ISSUE_TRACKING.md).

| ID | Initiative | Verified delivery / present state | Remaining work / constraints |
| --- | --- | --- | --- |
| [PSM-001](https://github.com/Puppies-On-Acid/psysonic-mobile/issues/1) | Mobile startup responsiveness, large-library scalability and queue synchronization reliability (P0, Android first) | Branch `fix/mobile-startup-performance` at [`8df55f80`](https://github.com/Puppies-On-Acid/psysonic-mobile/commit/8df55f808160733811fc259adee001219698d9a4) (checked 2026-12-15); [draft PR #2](https://github.com/Puppies-On-Acid/psysonic-mobile/pull/2) against fork main, last updated 2026-12-08. The PR text states implementation and verification in progress, no measured device speedup or proven root cause, no APK or device acceptance yet. **Latest-head CI was not checked in this session.** | Per PR #2 and issue #1: CI on final head, mobile-specific tests and Android check/build, device profiling of remap phases before changing transaction semantics, durability verification under process kill, device acceptance with existing downloads intact, signing compatibility before installing a test APK. Not authorized: merge, release, signing/publishing workflow changes. |
| PSM-002 | Governance / living handoff | Hub v0.1 created 2026-12-15 (D-001); handoff issue #3 chosen (D-002) | Keep a single live handoff and the hub current; continue factual maintenance. |
| PSM-003 | Upstream sync: fork main versus Psysonic/psysonic-mobile main | On 2026-12-15 fork main was [`8aaf7a35`](https://github.com/Puppies-On-Acid/psysonic-mobile/commit/8aaf7a35bdf1b15ab7f52b34775aa8b121741bc8) and upstream mobile main was `99acd000`; how far apart they are was not measured. | Measure with the procedure in MOBILE.md ("Keeping up with `main`") before building or testing anything; the owner decides whether and when to sync. No sync authorized yet. |

## Track future ideas without implying authorization

New suggestions, unconfirmed bugs or tuning experiments are **ideas**, not a committed backlog. When a concept becomes actionable, create a new PSM workstream entry only with: stated user problem, accepted scope, user decision, priority, success tests, and whether an upstream issue/PR exists. Avoid burying decisions in a long chat transcript. Whether features from the desktop fork's integration work should be brought to mobile is an owner question and is not assumed.

## Branch retention note

Preserve until the owner explicitly requests cleanup: `main` (a mirror that may lag upstream mobile main) and `fix/mobile-startup-performance`. Branches on the fork as of 2026-12-15: `main`, `fix/mobile-startup-performance`, and this docs branch `meta/project-hub`. "Contains related changes" does not prove safe-to-delete equivalence after rebases.
