<a href="https://fidaryn-code.com"><img src="./.github/readme/banner.webp" width="100%" alt="FIDARYN Code. All your AI agents. One team. One app." /></a>

<p align="center">
  <a href="https://fidaryn-code.com/en/releases/"><b>Download for Windows and Linux</b></a> &nbsp;·&nbsp;
  <a href="https://fidaryn-code.com">Website</a> &nbsp;·&nbsp;
  <a href="https://leaderboard.fidaryn-code.com">Code League</a> &nbsp;·&nbsp;
  <a href="./docs/README.md">Docs</a>
</p>

FIDARYN Code is the desktop app for developers who work with more than one coding agent. Claude Code, Codex, Cursor and the others run side by side in one interface, hand tasks to each other with their context, and use the sign-ins and plans you already have. No FIDARYN account, no tokens resold, nothing to pay.

<img src="./.github/readme/agents.webp" width="100%" alt="Works with Claude, Codex, Cursor, Ollama, Grok, Antigravity, OpenCode, Kiro, Pi, Muse Code, fx and any agent that speaks the Agent Client Protocol" />

## Switch without starting over

Your agents keep their own settings, skills, MCP servers and project instructions such as `CLAUDE.md` or `AGENTS.md`. On first launch, FIDARYN Code brings over your conversations from the last 30 days in Claude Code, Codex and Pi, so you pick up where you left off.

<table>
  <tr>
    <td width="50%"><img src="./.github/readme/app-neuer-chat.webp" alt="New thread with the model picker in the composer" /></td>
    <td width="50%"><img src="./.github/readme/app-pull-requests.webp" alt="Pull requests from all projects in one list" /></td>
  </tr>
  <tr>
    <td><b>Chat.</b> Pick the model in the composer. <code>@</code> for files, <code>$</code> for skills, <code>/</code> for commands.</td>
    <td><b>Pull requests.</b> Review the pull requests of all your projects, with CI status, in one place.</td>
  </tr>
  <tr>
    <td width="50%"><img src="./.github/readme/app-kosten.webp" alt="Estimated API costs and cache savings" /></td>
    <td width="50%"><img src="./.github/readme/app-limits.webp" alt="Remaining allowance per provider" /></td>
  </tr>
  <tr>
    <td><b>Costs.</b> Compare estimated API costs and what the cache saved you.</td>
    <td><b>Limits.</b> See what is left of each plan and when it resets.</td>
  </tr>
</table>

<img src="./.github/readme/features.webp" width="100%" alt="A team, not lone wolves. Model routing. Use your API credit. Security built in. One control room. Around the clock." />

<a href="https://leaderboard.fidaryn-code.com"><img src="./.github/readme/league.webp" width="100%" alt="FIDARYN Code League: compete with your real token usage in monthly seasons, six divisions and 44 badges" /></a>

## Get started

1. Download FIDARYN Code for Windows or Linux (AppImage or `.deb`) from **[fidaryn-code.com/en/releases](https://fidaryn-code.com/en/releases/)**, or the `.dmg` for a Mac with Apple silicon from the **[GitHub releases](https://github.com/MysticalX966/Fidaryn-Code/releases/latest)**.
2. Sign in to at least one agent on your computer, for example `claude auth login` for [Claude Code](https://claude.com/product/claude-code) or `codex login` for [Codex](https://developers.openai.com/codex/cli).
3. Start FIDARYN Code and open a thread.

The installer is not digitally signed yet, so Windows SmartScreen may warn you on first launch: choose **More info**, then **Run anyway**. The Mac app is not notarized yet: after the first attempt to open it, choose **Open Anyway** in **System Settings → Privacy & Security**.

### Command line

The `fidaryn` command runs the FIDARYN Code server without the desktop app, for example on a home server you reach from your phone or another computer:

```sh
npx fidaryn          # run it once
npm i -g fidaryn     # or install it: pnpm add -g fidaryn / bun add -g fidaryn
fidaryn              # start the server and open the web app
```

It needs Node.js 20.11 or newer for the first start and then downloads the matching FIDARYN Code build (Windows x64, Linux x64 and macOS on Apple silicon). [Install FIDARYN Code](./docs/user/install.md) has the details for each platform and provider.

## Build from source

```sh
git clone https://github.com/MysticalX966/Fidaryn-Code.git
cd Fidaryn-Code
```

Then follow the [development runbook](./docs/operations/00_development.md#first-checkout). The [architecture overview](./docs/internals/01_architecture.md) explains how the server, desktop, web and mobile clients fit together.

## Documentation

[Install and first run](./docs/user/install.md) · [Remote access](./docs/user/remote-access.md) · [Permission modes](./docs/user/permission-modes.md) · [Source control](./docs/user/source-control.md) · [Outside agents over MCP](./docs/user/outside-agents.md) · [FAQ](./docs/user/faq.md) · [All docs](./docs/README.md)

## Contributing and security

Bug reports go to [GitHub issues](https://github.com/MysticalX966/Fidaryn-Code/issues). Read [CONTRIBUTING.md](./CONTRIBUTING.md) before you open a pull request. Report vulnerabilities privately as described in [SECURITY.md](./SECURITY.md).

## Built on T3 Code

FIDARYN Code started as a fork of [T3 Code](https://github.com/pingdotgg/t3code), which is MIT licensed. Thanks to its authors. The original copyright notice stays in [LICENSE](./LICENSE).

## License and trademarks

The source code is licensed under the [MIT License](./LICENSE). The license covers the source code only. The **FIDARYN Code** name, logo and icons belong to Fidaryn; a fork must use its own name and branding. See [TRADEMARK.md](./TRADEMARK.md).

<p align="center"><sub>FIDARYN Code is a product of <a href="https://fidaryn.com">Fidaryn</a> · <a href="mailto:contact@fidaryn-code.com">contact@fidaryn-code.com</a></sub></p>
