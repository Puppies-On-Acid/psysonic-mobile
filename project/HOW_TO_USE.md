# How to use this hub without disturbing Psysonic Mobile code branches

The meta/project-hub branch is documentation-only: its tree holds just AGENTS.md, README.md and project/. It is an orphan branch with no shared history with the code branches, and it is **not** the source for builds or PRs. GitHub and Git clients will not show its AGENTS.md while another branch (such as `fix/mobile-startup-performance`) is checked out.

## In a new assistant conversation

The project instructions ([PROJECT_INSTRUCTIONS](PROJECT_INSTRUCTIONS.md)) tell the assistant to read the **latest branch-specific** AGENTS.md, [living handoff issue #3](https://github.com/Puppies-On-Acid/psysonic-mobile/issues/3), WORKSTREAMS.md, DECISIONS.md, QUALITY_GATES.md and the upstream MOBILE.md and CONTRIBUTING.md, then verify current GitHub SHA/PR/CI state. STATUS.md is a **redirect** to #3, not a second handoff. Chats about desktop-only features belong in the desktop project. HISTORY.md grows over time; search it or read its tail instead of loading it whole.

## Working in a Claude session (observed 2026-12-15)

Fast start:

~~~bash
git clone --depth 1 --branch meta/project-hub https://github.com/Puppies-On-Acid/psysonic-mobile.git hub   # docs, no auth needed
git ls-remote https://github.com/Psysonic/psysonic-mobile.git HEAD                                         # upstream mobile main SHA
git ls-remote https://github.com/Psysonic/psysonic.git HEAD                                                # upstream Psysonic main SHA
git ls-remote https://github.com/Puppies-On-Acid/psysonic-mobile.git                                       # all fork branch SHAs
~~~

What was observed:

- **Attach the fork first** (`add_repo` for Puppies-On-Acid/psysonic-mobile, access push). Before that, the preset `GH_TOKEN` was reported invalid and `gh api` on the fork was refused; after attaching, `gh api repos/Puppies-On-Acid/psysonic-mobile/...` worked for repository, branch, issue and PR reads.
- **Use REST, not GraphQL.** The desktop hub records that `gh issue list`, `gh pr list` and other GraphQL-backed commands are blocked; use `gh api repos/.../issues`, `.../pulls`, `.../commits?sha=BRANCH`, `.../branches`.
- **GitHub Actions API paths were refused by the proxy** (HTTP 403 on `actions/permissions`), so workflow runs and CI results may not be readable from a session. Treat CI state as owner-reported or from a link unless a read actually succeeds, and say so.
- **Cross-fork compare is blocked** in the desktop hub's experience; compare with `git` (fetch both, then `git rev-list`). Reading upstream with `git clone`, `git fetch --depth=N` and `git ls-remote` works without attaching it. The upstream mobile repository has the same name as the fork, so expect the same "cannot attach both" limit as the desktop hub; read it with git.
- **WebFetch on github.com can be rate-limited.** Prefer git and `gh api`.
- **Toolchain:** `cargo`, `node`, `npm` and `java` were present in the sandbox on 2026-12-15. The Android SDK/NDK and Gradle project, the iOS toolchain and a phone were not checked or are not available there. Android and iOS builds run in CI or on the owner's side; record phone results as **owner-reported** with device, build and exact SHA, and record sandbox results only for commands that actually ran.
- **Commit author:** use the owner's GitHub account name `Puppies-On-Acid` with the noreply address used on the desktop hub, `121469754+Puppies-On-Acid@users.noreply.github.com`, for hub commits (carried from desktop hub, D-001). Commit text never mentions assistants or tools (AGENTS.md, QUALITY_GATES.md).
- **Reading upstream beyond git:** `git ls-remote https://github.com/Psysonic/psysonic.git 'refs/pull/*/head'` lists PR head SHAs; this gives no CI, reviews or merged/closed state.
- Never open a PR, merge, delete or rewrite a branch without explicit owner approval, even though the credentials may technically allow it.

## In your local PowerShell (no branch checkout needed)

From your local psysonic-mobile repository (adjust the path):

~~~powershell
cd D:\Projects\psysonic-mobile
git fetch origin meta/project-hub
git show origin/meta/project-hub:AGENTS.md
git show origin/meta/project-hub:project/WORKSTREAMS.md
~~~

Those commands display docs while leaving the checked-out development branch alone. If another AI tool (including a Claude Code review session) is running from a code branch, **explicitly provide the hub URL or direct it to git show**; it will not discover a hub-only AGENTS.md on its own.

## How to update progress

At the end of a meaningful session, reconcile live GitHub, update **handoff issue #3** only for the current verified checkpoint and next action, and update **the relevant numbered work issue** for task-level evidence. Update WORKSTREAMS only when broad lifecycle or index links change; append HISTORY for substantive permanent checkpoints; add explicit owner-approved decisions to DECISIONS. Governance changes in AGENTS.md or QUALITY_GATES need approval. The `meta/project-hub` branch remains documentation-only; never make a code PR or merge into a code branch merely for tracker bookkeeping.

GitHub Issues are enabled on this **public** repository and issue [#3](https://github.com/Puppies-On-Acid/psysonic-mobile/issues/3) is the single authoritative handoff; never maintain two competing live status records.
