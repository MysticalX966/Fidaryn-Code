import {
  FIDARYN_READ_ONLY_REVIEW_OPTION,
  type ModelSelection,
  type ProviderInteractionMode,
} from "@fidaryn/contracts";
import { msg } from "gt-react";
import type { MessageResolver } from "../i18n/messages";
import type { ProviderInstanceEntry } from "../providerInstances";

interface ThreadPreset {
  readonly id: string;
  readonly label: string;
  readonly driver: string;
  readonly models: readonly string[];
  readonly effort?: { readonly id: string; readonly value: string };
  readonly readOnlyReview?: boolean;
  readonly interactionMode: ProviderInteractionMode;
  readonly envMode: "local" | "worktree";
}

export const THREAD_PRESETS: readonly ThreadPreset[] = [
  {
    id: "claude-plan",
    label: msg("Claude Code · Opus 5.5 · Medium · Plan"),
    driver: "claudeAgent",
    models: ["claude-opus-5-5"],
    effort: { id: "effort", value: "medium" },
    interactionMode: "plan",
    envMode: "local",
  },
  {
    id: "opencode-claude-plan",
    label: msg("OpenCode · Opus 5.5 / Sonnet 5.5 · Plan"),
    driver: "opencode",
    models: ["anthropic-api/claude-opus-5-5", "anthropic-api/claude-sonnet-5-5"],
    interactionMode: "plan",
    envMode: "local",
  },
  {
    id: "opencode-deepseek-build",
    label: msg("OpenCode · DeepSeek V4.1 Flash · New worktree"),
    driver: "opencode",
    models: ["ollama-cloud/deepseek-v4.1-flash"],
    interactionMode: "default",
    envMode: "worktree",
  },
  {
    id: "codex-review",
    label: msg("Codex · GPT‑6.2 Sol · High · Read-only review"),
    driver: "codex",
    models: ["gpt-6.2-sol"],
    effort: { id: "reasoningEffort", value: "high" },
    readOnlyReview: true,
    interactionMode: "plan",
    envMode: "local",
  },
  {
    id: "opencode-openai-review",
    label: msg("OpenCode · GPT‑6.2 Sol / Astra · Review"),
    driver: "opencode",
    models: ["openai-api/gpt-6.2-sol", "openai-api/gpt-6.2-astra"],
    interactionMode: "plan",
    envMode: "local",
  },
];

export function resolvePresetSelection(
  preset: ThreadPreset,
  entries: readonly ProviderInstanceEntry[],
): ModelSelection | null {
  const available = entries.filter(
    (entry) =>
      entry.driverKind === preset.driver &&
      entry.enabled &&
      entry.isAvailable &&
      (preset.id !== "codex-review" || isCodexSubscription(entry)) &&
      (preset.id !== "claude-plan" || isClaudeMax(entry)),
  );
  for (const model of preset.models) {
    const matches = available.filter((entry) =>
      entry.models.some((candidate) => candidate.slug === model),
    );
    const entry = matches.find((candidate) => candidate.isDefault) ?? matches[0];
    if (entry) {
      return {
        instanceId: entry.instanceId,
        model,
        options: [
          ...(preset.effort ? [preset.effort] : []),
          ...(preset.readOnlyReview ? [{ id: FIDARYN_READ_ONLY_REVIEW_OPTION, value: true }] : []),
        ],
      };
    }
  }
  return null;
}

function isClaudeMax(entry: ProviderInstanceEntry): boolean {
  const auth = entry.snapshot.auth;
  const subscription = auth.type?.toLowerCase().replace(/[\s_-]+/g, "");
  return auth.status === "authenticated" && (subscription === "max" || subscription === "maxplan");
}

function isCodexSubscription(entry: ProviderInstanceEntry): boolean {
  const { auth, usageLimits } = entry.snapshot;
  return (
    auth.status === "authenticated" &&
    auth.type === "chatgpt" &&
    auth.endpoint === undefined &&
    usageLimits !== undefined &&
    usageLimits.unavailable?.reason !== "unsupported"
  );
}

export interface ThreadBilling {
  readonly label: string;
  readonly entry: ProviderInstanceEntry;
}

export function threadBilling(
  selection: ModelSelection | null | undefined,
  entries: readonly ProviderInstanceEntry[],
  m: MessageResolver,
): ThreadBilling | null {
  if (!selection) return null;
  const entry = entries.find((candidate) => candidate.instanceId === selection.instanceId);
  if (!entry) return null;
  const label =
    threadBillingLabel(selection, entry, m) ?? entry.snapshot.auth.label ?? entry.displayName;
  return { label, entry };
}

function threadBillingLabel(
  selection: ModelSelection,
  entry: ProviderInstanceEntry,
  m: MessageResolver,
): string | null {
  if (entry.driverKind === "claudeAgent" && isClaudeMax(entry)) {
    return m(msg("Claude Max"));
  }
  if (entry.driverKind === "codex" && isCodexSubscription(entry)) {
    return m(msg("Codex Subscription"));
  }
  if (entry.driverKind === "opencode") {
    const [profile] = selection.model.split("/");
    switch (profile) {
      case "anthropic-api":
        return m(msg("Claude API $100 (profile)"));
      case "openai-api":
        return m(msg("OpenAI API $100 (profile)"));
      case "ollama-cloud":
        return m(msg("Ollama Cloud (profile)"));
    }
  }
  return null;
}
