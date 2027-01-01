# Contributing

Applies to people and AI agents alike.

## Workflow

1. One task, one branch `<type>/<slug>` (`feat`, `fix`, `chore`, `refactor`, `docs`), one PR. Never commit to `main`.
2. Test first: write a failing test for the requirement, then make it pass.
3. `mise run check` before every commit. `mise run ci` before opening a PR.
4. Small, focused commits. Conventional style: `feat: ...`, `fix: ...`.
5. The PR merges once CI is green. Describe the goal, the risk and the test evidence.

## Rules

- Don't disable lint rules, skip or delete tests, or loosen type, lint or CI config to get green. Fix the code.
- Record decisions that aren't obvious from the code in `docs/decisions.md`.
- No secrets in the repo. Use environment variables.
