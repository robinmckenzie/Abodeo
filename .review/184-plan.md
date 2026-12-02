# AD #184 Preview Branches - plan

Small and low-risk, so no Codex plan review.

- `vercel.json`: add `"Preview-*": true`. Vercel deploys a branch if any rule it matches is `true`, so `**: false` still stops the rest. No code changes: previews already have no sign-in.
- README, Deployment: which branches deploy, and a Previews section on opening and sharing one.
- `docs/agents/git-and-prs.md`: pushing a `Preview-` branch deploys a preview, so only when Robin asks.
- Checks: build, typecheck, lint, tests; match sample branch names; pushing this ticket's branch deploys nothing. After Robin approves, push a `Preview-` branch and confirm it deploys and production does not.
