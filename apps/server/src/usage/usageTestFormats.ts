import type { UsageProviderKind } from "@fidaryn/contracts";
import type { TranscriptUsageFormat } from "@fidaryn/provider-core/server/usage";
import { ollamaUsageFormat, piUsageFormat } from "@fidaryn/provider-pi/server/usage";
import { grokUsageFormat } from "@fidaryn/provider-grok/server/usage";
import { museUsageFormat } from "@fidaryn/provider-muse/server/usage";

import { claudeUsageFormat } from "../provider/Drivers/claudeUsage.ts";
import { codexUsageFormat } from "../provider/Drivers/codexUsage.ts";

export const TEST_FORMATS: Record<
  "claude" | "codex" | "grok" | "pi" | "muse" | "ollama",
  TranscriptUsageFormat<unknown>
> = {
  claude: claudeUsageFormat,
  codex: codexUsageFormat,
  grok: grokUsageFormat,
  pi: piUsageFormat,
  ollama: ollamaUsageFormat,
  muse: museUsageFormat,
};

export const TEST_FORMAT_MAP = new Map<UsageProviderKind, TranscriptUsageFormat<unknown>>(
  Object.entries(TEST_FORMATS) as Array<[UsageProviderKind, TranscriptUsageFormat<unknown>]>,
);
