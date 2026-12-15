# Work issue template (paste into a new GitHub issue by hand)

Title: `PSM-### <short initiative name>` (use the stable ID from WORKSTREAMS.md)

```md
Tracks the living handoff #3. Parent/related issues: <links>.
Proposed / owner-approved / implementation authorized: <state the exact status and decision ID>.

# Goal and user impact
# Approved scope / exclusions and owner decision
# Territory (iOS / Android / shared touch / shared Rust / desktop-adjacent) and register entries involved
# Branch, exact baseline/head SHA and upstream overlap
# Acceptance criteria: correctness, negative path, UX on a phone, performance, compatibility
# Evidence: tests/CI (exact SHA), device smoke (device, OS, build SHA, library size), measurement before/after or N/A, read-only review
# Risks, blockers, approvals required
# Next action
```

Rules: no raw device logs, server addresses, library identifiers, tokens or signing material. Do not tick a checkbox without whole-criterion evidence. Creating the issue is not implementation approval.
