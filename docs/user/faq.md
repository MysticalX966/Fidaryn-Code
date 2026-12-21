# FAQ

## Is FIDARYN Code a harness?

No. A harness is what turns an LLM into an agent: it gives the model tools, a way to call them, runs them, and hands the results back. Claude Code is kind of a harness. It is an interface (the TUI, the Code tab in the desktop app) plus a harness underneath (the Anthropic Agent SDK). Codex is the same split: the app plus the Codex App Server. FIDARYN Code uses those harnesses. It is not a harness, and it does not work without one.

Chef = LLM. Kitchen = harness. FIDARYN Code = the restaurant that lets you bring whatever kitchen you want. Our MCP is a cookbook we hand the kitchen, but the chef won't open it unless you tell them to :)

Bring your own: Claude Code, Codex, Cursor, Grok Build, OpenCode, Google Antigravity, Kiro, Pi, Muse Code, or fx. [Provider setup](./install.md#providers)

## Why use FIDARYN Code instead of Claude Code or the Codex app?

We were inspired by the Codex desktop app, Conductor, Claude Desktop, and Cursor Glass, but none met our bar. What you get:

- Bring your own sub. Claude, Codex, and whatever else you already have installed.
- Best in class remote. Run `fidaryn up` on any box and drive it from anywhere.
- Best in class mobile app.
- Truly 100% open source code (MIT). If we go the wrong direction, fork it under your own branding.

Every harness feels nearly identical in here, so you can stop worrying about harnesses and focus on building :) [Install](./install.md)

## Can I use FIDARYN Code with my Claude Code subscription?

Yes.

## How much does FIDARYN Code cost?

Nothing. There's no way to pay us to use FIDARYN Code. You bring your own sub. The source code is free and open source (MIT). You still pay your provider like you already do. FIDARYN Connect is free too, for now. Every account can connect up to 3 machines running FIDARYN Code. Phones and browsers that connect to them do not count. Need more? Link a paid FIDARYN Chat account. [More machines](#can-i-connect-more-than-3-machines-with-fidaryn-connect) We don't want to charge for this, but if the bill gets unacceptable we may have to change course. If you hit limits or have issues, you can always fork the source code (under your own branding), self host, or use Tailscale. [Install](./install.md)

## Can I fork or redistribute FIDARYN Code?

Yes, for the source code. The [MIT License](../../LICENSE) applies only to the source code, not to the FIDARYN Code name, wordmark, logos, or branding. If you publish a fork or custom build, you must replace FIDARYN Code's branding with your own and make it unmistakably clear that your project is unofficial and not affiliated with Fidaryn Using the FIDARYN Code name, wordmark, logo, or branding without being explicitly clear that your project is unofficial, or indicating that an unofficial project is an official version of FIDARYN Code, is unlawful and will be pursued to the full extent of the law. See [TRADEMARK.md](../../TRADEMARK.md).

## Can I connect more than 3 machines with FIDARYN Connect?

Yes. Link your FIDARYN Chat account and FIDARYN Connect raises your limit: up to 10 machines with FIDARYN Chat Pro, or 100 with Premier. Open your account menu in FIDARYN Code, go to **FIDARYN Chat**, and select **Link FIDARYN Chat**. Sign in to FIDARYN Chat and approve. The free FIDARYN Chat plan keeps the normal limit of 3. [More machines with FIDARYN Chat](./remote-access.md#more-machines-with-fidaryn-chat)

## Why is my Claude 5-hour limit draining so fast?

It shouldn't anymore. FIDARYN Code drives Claude through Anthropic's Agent SDK, and Anthropic's 5h meter used to charge Agent SDK usage about 1.7x more than using Claude Code directly. Weekly limits were never affected. Since v0.1.7, Claude in FIDARYN Code drains your 5h limit at the same rate as Claude Code. Still seeing it? [Update FIDARYN Code](./updating.md) on the machine that runs your agents. [Issues](https://github.com/MysticalX966/Fidaryn-Code/issues)

## How do I use FIDARYN Code remotely?

Your agents run wherever FIDARYN Code runs: your desktop, a server, a VPS. You connect to it from anywhere. Run `fidaryn up` on that machine and you get really good remote support. FIDARYN Connect is the easy path. LAN pairing and Tailscale work too. [Remote access](./remote-access.md)

## How do I use FIDARYN Code on my phone?

Get the app from the [Downloads page](https://fidaryn-code.com/en/releases/), then connect it to your computer with FIDARYN Connect or a pairing link. The phone is a remote. Your computer does the work and needs to stay on. [Mobile setup](./install.md#mobile-app) · [Remote access](./remote-access.md)

## Why does FIDARYN Connect keep disconnecting?

FIDARYN Connect is our built-in alternative to Tailscale for remote connections. If it keeps dropping, open **Settings > Environments**, find the machine, and select **Details**. The first part marked as failed is the cause. We won't be disappointed if you set up Tailscale as a fallback. [FIDARYN Connect troubleshooting](./fidaryn-connect-troubleshooting.md)

## Will I get banned for using my subscription?

FIDARYN Code drives each provider's official CLI or SDK, or an official ACP binding, with your own sign-in. It does not resell or share accounts. Each provider's terms decide what your subscription allows, so check them if you are unsure.

## Can I add a bunch of accounts for one provider?

We don't think FIDARYN Code is the right place to manage a pile of accounts. If we add an auto-switcher, we are risking TOS bans for our users.

A separate work account is fine. Setup for two: [Codex](./providers-codex.md#use-multiple-accounts) · [Claude](./providers-claude.md#separate-accounts-or-configurations). For a bigger pool, manage them outside FIDARYN Code with a self-hosted proxy like [CLIProxyAPI](https://github.com/router-for-me/CLIProxyAPI). After you set up a hub, FIDARYN Code can show its pooled limits under Usage. [Connect a hub](./usage.md#connect-a-cliproxyapi-hub)

## Can I use an API key or OpenRouter instead of a subscription?

Yes. Add another provider instance in Settings and give it its own keys and endpoint. Claude has a full OpenRouter recipe. Your subscription setup stays untouched. [OpenRouter](./providers-claude.md#openrouter) · [Provider instances](./install.md#providers)

## Does FIDARYN Code support local models?

No. FIDARYN Code is a serious developer tool. Locally runnable models are not capable of meaningful engineering work.

## Does my code go to FIDARYN servers?

No. Your code and prompts go from your machine to your provider (Anthropic, OpenAI, etc.), not to us. With FIDARYN Connect, traffic rides a Cloudflare tunnel (`cloudflared` on your machine). Our relay sets up the link. It does not proxy your HTTP or WebSocket sessions. FIDARYN Code does send basic product usage events (provider, model, token totals, that kind of thing). No prompts, no file contents. That is the same on Tailscale, LAN, or FIDARYN Connect. Set `FIDARYN_TELEMETRY_ENABLED=false` or `DO_NOT_TRACK=1` if you want it off. [Product usage data](./telemetry.md)

## Worktrees are eating my disk. How do I clean them up?

Open **Settings → Worktrees → Cleanup** and turn on automatic worktree cleanup. You can also run it now from there. Worktrees add up fast. One user cleared 500 GB. [Storage cleanup](./project-settings.md#storage-cleanup)

## Is there voice input?

Yes. On iPhone and Android, dictation uses on-device speech by default, with the option to use a paired environment. On macOS 26 or later, desktop users can choose Apple Speech directly under **On this Mac** or choose an environment. Web and other desktop users can enable dictation by choosing an environment. The transcript goes into your draft for review. See [Voice input](./voice-input.md).

## Does it work on Windows, Mac, and Linux?

Yes, all three. Desktop app, CLI, the works. One catch: there is no `fidaryn` binary for Intel Macs, so use the desktop app there. Windows folks can also run agents inside WSL. [Install](./install.md)

## Why is my provider not showing up?

Almost always, the CLI is not installed or not on the `PATH` of the machine that runs the server. (Not your phone. The computer.) Log in on that machine first, like `codex login` or `claude auth login`. Still missing? Point **Binary path** at it in provider settings. Version managers love to cause this one. [Provider setup](./install.md#providers)
