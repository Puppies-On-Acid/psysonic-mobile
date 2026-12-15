# Pull request description skeleton (for the owner to submit)

The assistant never opens a PR. This skeleton follows upstream CONTRIBUTING ("Pull request expectations") plus the mobile checks in QUALITY_GATES. Title and body: short, human-readable, no references to assistants, IDEs or tools.

```md
## What changed
## Who will notice (end users on iOS / Android / developers only)
## How to verify manually (steps on a phone)
## Territory
iOS only / Android only / shared touch / shared Rust / desktop-adjacent; register entries in MOBILE.md added or changed: <list or none>
## Tauri boundary
<commands/events/payloads added, removed or renamed, and how both sides were verified, or "No Tauri boundary changes.">
## Persisted settings / on-disk layout
<impact on existing installs, migrations, download index, queue storage, or "None.">
## Translations
New strings added to all 16 languages: <yes / no new strings>
## Checks run (exact commands, SHA, results)
Frontend desktop config, frontend mobile config, tsc, lint, dep:check, cargo test, cargo clippy, Android lint, ios.yml check, android.yml check: <results with links>
## Device evidence
<device, OS, build SHA, library size, before/after numbers, variance; no raw logs>
Runtime benchmark: required | smoke | not applicable - <reason>
```
