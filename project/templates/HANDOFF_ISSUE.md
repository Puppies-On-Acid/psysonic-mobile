# Living handoff issue template (issue #3 keeps this short)

Title: `PROJECT HANDOFF: Psysonic Mobile state and next checkpoint`

Keep the body to the current state only. Move detailed evidence to the work issue and permanent evidence to HISTORY.md. Rewrite sections in place at each verified checkpoint, stating the date.

```md
**Governance:** meta/project-hub branch, AGENTS.md. **This issue is the single living handoff;** project/STATUS.md only redirects here.

## Verified refs (date, how checked)
- Psysonic/psysonic-mobile main: <sha>
- Psysonic/psysonic main: <sha>
- Fork main: <sha>
- Active branch(es) and PR head SHAs, draft/open/merged status: <list>
- Latest-head CI: <result with link, or "not checked">

## Current goal and last verified checkpoint
## Blockers and pending owner decisions (with decision IDs)
## Open work issues
## Next action (exactly one)
```

Never write secrets, raw device logs or private server/library details here: the issue is public.
