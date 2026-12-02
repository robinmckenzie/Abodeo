# Rules for Robin's managed projects

Abodeo's own copy, imported by its CLAUDE.md. Copied from `project-starters/claude-home/managed-project.md` on 27 November 2026 and maintained here separately.

- When work on a ticket exposes a gap in `AGENTS.md`, `CLAUDE.md` or the files they link to, ask Robin before changing the rule. Once Robin says yes, commit the fix on that ticket's branch as a separate housekeeping commit that gives the reason, and mention it in the pull request description.
- When several open decisions all have a recommended default of "leave to investigation", ask one question first ("go through them, or leave them for investigation (recommended)?") and only walk through them one by one if Robin chooses to.
- Earlier ticket decisions are historical context, not defaults for new work. Reversing one carries no weight when evaluating options; consider its reasoning only where still relevant. Do not implement a reversal without Robin's approval: identify the earlier ticket, what it decided and why, and any real costs or risks (work, saved-data compatibility, documentation). Record the change in the new ticket, without editing or commenting on the old one. Never present a past decision as a technical constraint; do say when something is a real technical or saved-data limit.
- Don't-write mode: when Robin says "don't-write mode", write nothing to GitHub (tickets, comments, labels, pull requests) and discuss in chat only, until Robin says "exit don't-write mode". Then write the agreed changes in one batch, with one signed comment.
- Before putting a decision to Robin, check it against the project's scope rules (such as a prototype scope file under `docs/agents/`). Decide silently anything they already settle, and mention it in one line. Do not ask about it.

## Read when

- Robin reviews a pull request's code with you: `C:/dev/project-starters/claude-home/guides/pr-walkthrough.md`
- Robin says they are in, or going into, tweak mode: `C:/dev/project-starters/claude-home/guides/tweak-mode.md`
- Running a Codex review, or finishing a plan or an implementation: `C:/dev/project-starters/claude-home/guides/codex-review-handover.md`

## Carried over from the old global preferences

Moved here when Robin's global preferences were slimmed down, so this project works as before.

- Read ticket references loosely: `AD3`, `AD 3` and `AD #3` are the same ticket. Write the proper form, `AD #3`.
- Follow each ticket reference you write with a two- or three-word summary of the ticket in Title Case, such as `AD #16 Simple Projects`, looking up the title if needed. Leave out the summary only where a tool needs the bare form, such as `Closes #16`. On GitHub, write a reference to another project's ticket as a link to it, because GitHub links a bare `#45` to issue 45 of the same repository.
- When Robin reacts with surprise to an output's form or length (for example "Whoa, I was expecting something shorter"), give the shorter version and also briefly teach the convention behind the longer one. Robin may not know it and likes to learn such things. Keep the explanation to a sentence or two.
- When suggesting a new session while work will carry on, suggest `/prompt-for-handover` first.
- Number decisions on from the last one recorded on the ticket.

### Read when

- Writing a prompt for Robin to paste elsewhere, or step-by-step instructions for Robin, or any fenced copy box: `C:/dev/project-starters/claude-home/guides/copy-boxes-and-prompts.md`
- Writing or editing `AGENTS.md`, `CLAUDE.md`, `CHATGPT.md` or a guide they link to: `C:/dev/project-starters/claude-home/guides/agent-instruction-files.md`
- Planning sign-in or user accounts: `C:/dev/project-starters/claude-home/guides/google-sign-in.md`. Its defaults are Robin's decisions, so ask only its per-project questions or where the project differs.
- Evaluating a tool, service or repository for Robin: `C:/dev/project-starters/claude-home/guides/evaluating-tools.md`
- Deploying to Vercel or adding a Neon database, or helping Robin in either dashboard: `C:/dev/project-starters/guides/vercel-neon-deployment.md`
