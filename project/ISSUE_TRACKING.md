# Psysonic Mobile public GitHub Issues — tracking conventions

**Owner decisions:** [D-001 and D-002](https://github.com/Puppies-On-Acid/psysonic-mobile/blob/meta/project-hub/project/DECISIONS.md), 2026-12-15. The fork is public and Issues are enabled, with one [living handoff issue #3](https://github.com/Puppies-On-Acid/psysonic-mobile/issues/3). This document complements [AGENTS.md](https://github.com/Puppies-On-Acid/psysonic-mobile/blob/meta/project-hub/AGENTS.md) and [QUALITY_GATES.md](https://github.com/Puppies-On-Acid/psysonic-mobile/blob/meta/project-hub/project/QUALITY_GATES.md); it never authorizes product work.

## Where each kind of truth belongs

| Record | Authority / update behavior |
| --- | --- |
| [Issue #3 — living handoff](https://github.com/Puppies-On-Acid/psysonic-mobile/issues/3) | **Single source for current priority, verified checkpoint, blockers, applicable SHAs and immediate next action.** Update on meaningful changes during user-initiated sessions. |
| Numbered GitHub work issues | Each task's scope, known evidence, acceptance gates, review findings and next decision. Issue creation or a checklist is NOT implementation approval. |
| [WORKSTREAMS.md](https://github.com/Puppies-On-Acid/psysonic-mobile/blob/meta/project-hub/project/WORKSTREAMS.md) | Stable PSM IDs, brief lifecycle context and links to current work issues; not duplicate detailed issue checklists. |
| [AGENTS.md](https://github.com/Puppies-On-Acid/psysonic-mobile/blob/meta/project-hub/AGENTS.md), [QUALITY_GATES.md](https://github.com/Puppies-On-Acid/psysonic-mobile/blob/meta/project-hub/project/QUALITY_GATES.md) | Owner-approved policy; changes require explicit approval. |
| [DECISIONS.md](https://github.com/Puppies-On-Acid/psysonic-mobile/blob/meta/project-hub/project/DECISIONS.md) | Explicit owner decisions; append/supersede with clear authority, do not infer approval from issue text. |
| [HISTORY.md](https://github.com/Puppies-On-Acid/psysonic-mobile/blob/meta/project-hub/project/HISTORY.md) | Durable, dated evidence and important changes, append-only. |
| [STATUS.md](https://github.com/Puppies-On-Acid/psysonic-mobile/blob/meta/project-hub/project/STATUS.md) | Stable redirect only. |

## Issue registry (started 2026-12-15)

| Issue | Workstream | Purpose |
| --- | --- | --- |
| [#1](https://github.com/Puppies-On-Acid/psysonic-mobile/issues/1) | PSM-001 | Startup responsiveness, large-library scalability and queue reliability (work issue, opened 2026-12-07; its body is not rewritten by the hub) |
| [#2](https://github.com/Puppies-On-Acid/psysonic-mobile/pull/2) | PSM-001 | Draft pull request for `fix/mobile-startup-performance` (a PR, not an issue; GitHub shares the number sequence) |
| [#3](https://github.com/Puppies-On-Acid/psysonic-mobile/issues/3) | All | Living project handoff (one current status) |

Keep this table to issues and PRs that exist. These are markdown cross-references; they are **not claimed to be native GitHub parent/sub-issue relations**.

## Creating/updating a work issue

- Use a concise title with stable **PSM-###** initiative ID. Mention links to [#3](https://github.com/Puppies-On-Acid/psysonic-mobile/issues/3), relevant parent issues, approved decisions and the exact candidate branch/commit where available. Start from [templates/WORK_ISSUE.md](https://github.com/Puppies-On-Acid/psysonic-mobile/blob/meta/project-hub/project/templates/WORK_ISSUE.md).
- Distinguish **proposed**, **owner-approved scope**, **implementation authorized**, **code present**, **latest-head tests/CI**, **device validation**, **before/after measured**, **independent review**, **PR permitted**, and **upstream merged**. Being on an issue does not imply permission to advance state.
- Record acceptance tests as targeted checkboxes only when applicable. Do not claim a checkbox passed without whole-criterion evidence. Owner signoff controls substantive closure/acceptance. Use factual updates during user-initiated sessions only.
- Include reproduction steps, negative cases, performance/architecture/UX implications, verification command and date, exact SHA, device and build, unresolved blockers, and one next action. Link existing upstream PRs and avoid already-merged or duplicate work.
- For unconfirmed bugs, say **watch / needs reproduction**; do not automatically escalate to an upstream bug or start coding. For future feature ideas, record in a deferred section without inventing authorization.
- On significant checkpoint: update the specific issue, summarize the consequential change in #3, and append HISTORY when permanent evidence warrants it. Update WORKSTREAMS only when lifecycle/linkage changes; do not copy all task prose into markdown.
- Treat fork GitHub Issues and the document branch as **public**. Exclude credentials, tokens, signing material, server URLs, raw device logs, raw library names/identifiers, account data and database dumps. Use anonymized aggregate results and link sanitized evidence.
- A docs/status issue does not change upstream rules or owner restrictions. **Never open a PR, merge, delete/rewrite a branch, install or distribute a build, run destructive tests or deploy without explicit owner direction.**

## Templates and the default-branch note

Skeletons live in [project/templates](https://github.com/Puppies-On-Acid/psysonic-mobile/tree/meta/project-hub/project/templates) and are pasted by hand. Custom issue templates under `.github/ISSUE_TEMPLATE` would ordinarily need to exist on the repository default branch (`main`) to appear in the issue-creation UI. This project hub deliberately remains on its own docs branch; do not merge it into main simply to provide templates.
