# Security policy

FIDARYN Code runs coding agents with your user's rights on your own machine, so we treat
security reports with priority.

## Report a vulnerability

Email **[contact@fidaryn-code.com](mailto:contact@fidaryn-code.com)** with the subject
"Security". Please do not open a public issue for it.

Include:

- the FIDARYN Code version and your operating system
- the steps to reproduce, and what an attacker gains
- a proof of concept, if you have one

We confirm receipt within a few days, keep you posted while we work on a fix, and credit you in
the release notes if you want.

## Scope

In scope: the FIDARYN Code desktop app, server and web client in this repository, and services
Fidaryn runs for it.

Out of scope: the coding agents themselves (Claude Code, Codex and others; report those to their
vendors), and anything that needs an already authorized full-access session, which by design can
do everything your user can. [SECURITY.md](../SECURITY.md) explains what counts as a real finding.

## Disclosure

Give us a reasonable time to fix the issue before you publish details. We will not take legal
action against good-faith research that follows this policy, avoids privacy violations and data
destruction, and does not touch other people's data.
