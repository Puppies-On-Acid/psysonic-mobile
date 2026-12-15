# Psysonic Mobile Project Hub

This branch is the **owner's Psysonic Mobile-only project control room**. It records how we work, the current state, accepted decisions, historical evidence, and the next task. The mobile repository's code and the upstream rules in MOBILE.md and CONTRIBUTING remain authoritative for implementation; this hub is NOT upstream project policy and is NOT a feature branch.

## Start here

| Record | Responsibility | Update policy |
| --- | --- | --- |
| [AGENTS.md](https://github.com/Puppies-On-Acid/psysonic-mobile/blob/meta/project-hub/AGENTS.md) | Mandatory AI/engineering conduct, authority and approval limits | Owner approval for policy changes |
| [GitHub handoff issue #3](https://github.com/Puppies-On-Acid/psysonic-mobile/issues/3) | **Single living handoff:** verified checkpoint, blockers, exact next action and issue links | Update on meaningful verified changes |
| [STATUS.md](https://github.com/Puppies-On-Acid/psysonic-mobile/blob/meta/project-hub/project/STATUS.md) | Stable pointer to issue #3 | No separate status maintenance |
| [WORKSTREAMS.md](https://github.com/Puppies-On-Acid/psysonic-mobile/blob/meta/project-hub/project/WORKSTREAMS.md) | Stable work IDs (PSM-###), lifecycle states, branch retention | Update on workstream milestone changes |
| [DECISIONS.md](https://github.com/Puppies-On-Acid/psysonic-mobile/blob/meta/project-hub/project/DECISIONS.md) | Approved/proposed decisions, alternatives, deferrals and supersession | Only the owner can approve a decision |
| [QUALITY_GATES.md](https://github.com/Puppies-On-Acid/psysonic-mobile/blob/meta/project-hub/project/QUALITY_GATES.md) | Engineering evaluation criteria, test matrix, device measurements and review | Owner approval for policy changes |
| [HISTORY.md](https://github.com/Puppies-On-Acid/psysonic-mobile/blob/meta/project-hub/project/HISTORY.md) | Dated, append-only history of substantial verified checkpoints | Append evidence; never silently rewrite |
| [ISSUE_TRACKING.md](https://github.com/Puppies-On-Acid/psysonic-mobile/blob/meta/project-hub/project/ISSUE_TRACKING.md) | How to organize public tracking issues, evidence and approvals | Owner-approved rules, factual references |
| [REVIEW_REQUEST.md](https://github.com/Puppies-On-Acid/psysonic-mobile/blob/meta/project-hub/project/REVIEW_REQUEST.md) | Copy/paste skeleton for independent read-only review | Improve only with owner-approved policy |
| [templates/](https://github.com/Puppies-On-Acid/psysonic-mobile/tree/meta/project-hub/project/templates) | Work issue, handoff issue and PR description skeletons | Factual/reference changes |
| [specs/](https://github.com/Puppies-On-Acid/psysonic-mobile/tree/meta/project-hub/project/specs) | Per-workstream specifications once the owner approves them | Keep proposals distinct from owner decisions |
| [HOW_TO_USE.md](https://github.com/Puppies-On-Acid/psysonic-mobile/blob/meta/project-hub/project/HOW_TO_USE.md) | How to load governance without switching code branches | Factual/reference changes |
| [PROJECT_INSTRUCTIONS.md](https://github.com/Puppies-On-Acid/psysonic-mobile/blob/meta/project-hub/project/PROJECT_INSTRUCTIONS.md) | Project description and instructions for the assistant project's settings | User pastes/approves in project UI |

## Locations and primary sources

- [Upstream mobile repository](https://github.com/Psysonic/psysonic-mobile) and its [MOBILE.md](https://github.com/Psysonic/psysonic-mobile/blob/main/MOBILE.md); [official desktop code and CONTRIBUTING](https://github.com/Psysonic/psysonic/blob/main/CONTRIBUTING.md), which is merged into mobile `main` at intervals; [upstream CI workflows](https://github.com/Psysonic/psysonic-mobile/tree/main/.github/workflows) (`ios.yml`, `android.yml`, `android-lint.yml`, `ci-main.yml`).
- [Personal mobile fork](https://github.com/Puppies-On-Acid/psysonic-mobile); current work branch [fix/mobile-startup-performance](https://github.com/Puppies-On-Acid/psysonic-mobile/tree/fix/mobile-startup-performance).
- [Docs-only hub](https://github.com/Puppies-On-Acid/psysonic-mobile/tree/meta/project-hub): an orphan branch with no shared history with the code branches. **Do not use it as a code baseline.**
- Sibling project: the [desktop fork hub](https://github.com/Puppies-On-Acid/psysonic/tree/meta/project-hub). Desktop-only work is tracked there, not here.
- Fork issues: [#1 startup work item (PSM-001)](https://github.com/Puppies-On-Acid/psysonic-mobile/issues/1), [#3 living handoff](https://github.com/Puppies-On-Acid/psysonic-mobile/issues/3), [all issues](https://github.com/Puppies-On-Acid/psysonic-mobile/issues).

## The working loop

**Load verified context → select a small approved task → specify measurable success and failure conditions → seek explicit owner approval for decisions → implement only authorized code → check correctness/UX/on-device performance → request independent read-only review where appropriate → seek permission before opening a PR → record exact evidence and next action.**

The docs branch stays separate from product code. The owner controls PR submissions and the final disposition of branches and changes. A new assistant session begins with [handoff #3](https://github.com/Puppies-On-Acid/psysonic-mobile/issues/3) plus live GitHub verification, not an attempted replay of every prior chat.
