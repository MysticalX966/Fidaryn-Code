# FIDARYN Code einrichten

## Anmeldung und Abrechnung

Verwende für den normalen Codex-Provider die vorhandene ChatGPT-Anmeldung. Für API-Abrechnung wählst du ausdrücklich das Codex-Profil `api` oder einen der unten aufgeführten OpenCode-Provider. Die Abrechnung für diese Provider läuft über das API-Konto des jeweiligen Anbieters.

## OpenCode 2

1. Richte [OpenCode 2](../user/providers-opencode.md#opencode-2) auf dem Rechner ein, auf dem die FIDARYN-Code-Umgebung läuft. Unter Windows geht das mit `npm install --global @opencode/cli@2.3.2`, wenn `npm prefix --global` auf dein Benutzerverzeichnis zeigt. Prüfe die Installation mit `opencode --version`. Alternativ kannst du die [portable Windows-CLI](https://opencode.ai/docs) entpacken.
2. Übernimm die Provider aus [opencode.example.json](opencode.example.json) in deine lokale `~/.config/opencode/opencode.json` oder `opencode.jsonc`. Führe die `providers`-Einträge mit einer vorhandenen Konfiguration zusammen.
3. Wenn FIDARYN Code OpenCode startet, verweise je Provider unter `settings.apiKey` auf eine private Datei, etwa `"{file:~/.secrets/ollama-api-key}"`. So liegen die API-Schlüssel außerhalb der gemeinsamen Prozessumgebung. Bei einem separat gestarteten OpenCode-Prozess kannst du stattdessen die unten aufgeführten Umgebungsvariablen direkt an diesen Prozess übergeben. Schlüssel und private Dateien gehören außerhalb des Repositorys.
4. Aktiviere OpenCode unter **Settings → Providers**. Der voreingestellte **Binary path** `opencode` verwendet die CLI aus dem `PATH` des Umgebungsprozesses. Bei einer portablen Windows-Installation öffne die OpenCode-Instanz und kopiere unter **Binary path** den vollständigen Pfad zur entpackten `opencode.exe` hinein. Aktualisiere den Providerstatus und wähle das gewünschte Modell. Bei einem externen OpenCode-Server liegen Konfiguration und Schlüssel auf dessen Rechner.

| Abrechnung    | Für den OpenCode-Prozess | Modell-ID in OpenCode                                                  |
| ------------- | ------------------------ | ---------------------------------------------------------------------- |
| Ollama Cloud  | `OLLAMA_API_KEY`         | `ollama-cloud/deepseek-v4.1-flash`                                     |
| Anthropic API | `ANTHROPIC_API_KEY`      | `anthropic-api/claude-opus-5-5` oder `anthropic-api/claude-sonnet-5-5` |
| OpenAI API    | `OPENAI_API_KEY`         | `openai-api/gpt-6.2-sol` oder `openai-api/gpt-6.2-astra`               |

[OpenCode-Konfiguration](https://opencode.ai/docs/config/) · [Provider](https://opencode.ai/docs/providers/) · [Ollama-Modell](https://ollama.com/library/deepseek-v4.1-flash) · [Anthropic-Modell-IDs](https://platform.claude.com/docs/en/release-notes/system-prompts/claude-sonnet-5-5) · [OpenAI-Modell-IDs](https://developers.openai.com/api/docs/models)

## Optionales Codex-API-Profil

Lege `api.config.toml` im aktiven Codex-Home ab (`$env:CODEX_HOME`, standardmäßig `~/.codex`). Die CLI lädt diese Datei beim Aufruf mit `--profile api` zusätzlich zur normalen `config.toml`.

```toml
model = "gpt-6.2-sol"
model_provider = "openai-api"

[model_providers.openai-api]
name = "OpenAI API"
base_url = "https://api.openai.com/v1"
env_key = "FIDARYN_CODEX_OPENAI_API_KEY"
wire_api = "responses"
```

Übergib dem API-Prozess den OpenAI-Projektschlüssel aus deinem Secret Store über `FIDARYN_CODEX_OPENAI_API_KEY`. Der eigene Variablenname hält ihn von der Standardanmeldung und dem OpenCode-Schlüsselpfad getrennt. Die Befehle `codex --profile api` und `codex --profile api --model gpt-6.2-astra` wählen die API-Abrechnung. `codex` ohne Profil nutzt die reguläre Konfiguration und ChatGPT-Anmeldung.

Für die Oberfläche lege unter **Settings → Providers** eine zusätzliche manuelle Codex-Instanz mit dem Namen **Codex API** an. Da der Codex-App-Server keine Profiloption anbietet, verwende für diese Instanz die gleichen Provider-Einstellungen über **Launch arguments**. Auf Windows kann ausschließlich diese Instanz den Schlüssel über ein lokales Skript abrufen. Speichere das Skript neben der privaten Schlüsseldatei `fidaryn-openai-api-key` außerhalb des Repositorys.

```powershell
$keyFile = Join-Path $PSScriptRoot 'fidaryn-openai-api-key'
$key = (Get-Content -LiteralPath $keyFile -Raw -ErrorAction Stop).Trim()
if (-not $key) { throw 'OpenAI API key is empty.' }
[Console]::Write($key)
```

Ersetze in den folgenden Startargumenten `C:/Pfad/fidaryn-openai-key.ps1` durch den absoluten Pfad zum Skript.

```text
-c 'model="gpt-6.2-sol"' -c 'model_provider="openai-api"' -c 'model_providers.openai-api={name="OpenAI API",base_url="https://api.openai.com/v1",wire_api="responses",auth={command="powershell.exe",args=["-NoProfile","-NonInteractive","-File","C:/Pfad/fidaryn-openai-key.ps1"]}}'
```

Wähle diese Instanz für API-Aufrufe ausdrücklich im Modellmenü aus.

[Codex-Konfigurationsreferenz](https://learn.chatgpt.com/docs/config-file/config-reference) · [Codex-Provider in der Oberfläche](../user/providers-codex.md)

## Daten aus FIDARYN Code übernehmen

FIDARYN Code beginnt mit einem eigenen Datenordner `~/.fidaryn-code`. Für eine Übernahme beende beide Apps und sichere `~/.fidaryn`. Kopiere dessen Inhalt in den neuen, leeren Datenordner, bevor du FIDARYN Code startest. Der ursprüngliche Datenordner bleibt als Rückfalloption erhalten. Mit `FIDARYN_HOME` lässt sich auch ein anderer Datenordner explizit auswählen.
