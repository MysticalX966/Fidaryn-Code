# Contributing to FIDARYN Code

Thanks for wanting to help. FIDARYN Code is built by a small team at [Fidaryn](https://fidaryn.com),
so review time is the scarce resource. These notes keep that time going to the changes that matter
most.

## Report a bug

Open a [GitHub issue](https://github.com/MysticalX966/Fidaryn-Code/issues) and include:

- the FIDARYN Code version and your operating system
- which agent and model you used
- what you did, what you expected and what happened instead
- logs or screenshots, with tokens, paths and other private data removed

Search the open issues first. A comment with new details on an existing issue helps more than a
duplicate.

## Suggest a feature

Open an issue that describes the problem you want solved, not only the solution. We read every one,
but the roadmap stays with the team.

<a id="prior-approval"></a>

## Pull requests

**Bug fixes are welcome.** A small fix for an obvious bug needs no issue; for a larger one, link the
issue that shows the bug.

**Features need an agreement first.** Open an issue and wait for a yes before you write code. A
feature PR without one will likely be closed, however good it is.

<a id="one-problem"></a><a id="verification"></a>

For every pull request:

- **One problem per PR.** Include everything the fix needs (contracts, server, clients, tests, docs),
  and nothing else. Refactors and a second fix go in their own PRs.
- **Show that it works.** Say how you found the problem, how you checked the fix and what you saw.
  "Tests pass" alone is not enough.
- **UI changes** need before and after screenshots, and a short video for motion or timing. Attach
  them to the PR; do not commit them.
- **Keep it mergeable.** Rebase when the base branch moves on.
- **Plain commit titles** in the conventional format, for example
  `fix(web): new threads no longer spike CPU`.

AI-assisted contributions are fine. You are responsible for every line you submit, so read and test
it before you open the PR.

## Set up a development checkout

Follow the [development runbook](docs/operations/00_development.md#first-checkout). Run the checks
for what you changed before you push; CI runs the full suite.

## Be kind

Be respectful in issues and reviews. Spam, repeated pings and abuse lead to a block.

## Forks

You are welcome to fork the MIT-licensed source code. A public fork needs its own name and branding;
see [TRADEMARK.md](./TRADEMARK.md).
