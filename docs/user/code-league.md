# Code League

Code League is an optional public token-usage leaderboard. Each connected FIDARYN Code
environment joins separately. Open **Settings → Code League** on web or desktop, choose
the environment, and link it on the League website. Signing in does not start uploads.

Turn on **Upload usage** when you want to participate. The history switch shows the
eligible date range and defaults to including up to 400 days of previous usage. Turn it
off before enabling uploads to start from the current UTC date. The environment host
sends daily updates. Mobile shows the status and upload controls under the connected
environment's settings.

**Sent** · UTC date, provider, public model name when known, token totals, number of turns,
cost category, list-price estimate when available, and app version. Input totals count
fresh input, cache reads and cache writes separately. Output totals already include
reasoning. A model identifier that cannot be identified as public is reported as `other`.

**Never sent in usage uploads** · Prompts, code, paths, project and thread names,
MCP server names, the device name, and time of day. A device token authenticates the
request. Account visibility and whether to display estimated costs are profile settings.

To pause, turn off **Upload usage** or use **Pause Code League uploads** in the
command palette. Disconnecting also revokes the environment's device token. Export downloads
the account data as JSON. **Delete all data** clears the account's usage, disconnects all
its devices, and blocks uploads for the deletion date and earlier dates. The account remains
available to reconnect for future dates. Pausing and disconnecting leave past uploads intact.

`DO_NOT_TRACK` and an administrator's `leaderboard: false` limit can block host uploads.
Participation is separate from product telemetry.
