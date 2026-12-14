import { describe, expect, it } from "vite-plus/test";

import {
  FIDARYN_MCP_TOOL_NAMES,
  resolveFidarynMcpSummaryAction,
  resolveFidarynMcpToolDefinition,
  resolveFidarynMcpToolPresentation,
} from "./fidarynMcpToolPresentation.ts";

describe("resolveFidarynMcpToolPresentation", () => {
  it("recognizes every FIDARYN tool across provider prefixes and completion suffixes", () => {
    for (const tool of FIDARYN_MCP_TOOL_NAMES) {
      const presentation = resolveFidarynMcpToolPresentation(tool);
      for (const prefix of [
        "mcp__fidaryn-code__",
        "mcp__fidaryn_code__",
        "mcp__fidaryn__",
        "FIDARYN-code.",
        "t3code.",
        "fidaryn-code-direct.",
        "mcp__fidaryn_code_direct__",
        "fidaryn_code/",
        "t3code:",
        "mcp_fidaryn-code_",
        "FIDARYN Code ",
        "fidaryn-code · ",
      ]) {
        expect(resolveFidarynMcpToolPresentation(`${prefix}${tool} completed`), tool).toEqual(
          presentation,
        );
      }
      expect(resolveFidarynMcpToolPresentation(`mcp__another-server__${tool}`), tool).toBeNull();
    }
  });

  it("matches OpenCode 2's per-thread server names, whose thread ids hold underscores", () => {
    expect(
      resolveFidarynMcpToolPresentation("fidaryn-code-thread_opencode2-adapter_delegate_task")
        ?.displayName,
    ).toBe("Delegate a child task");
    expect(
      resolveFidarynMcpToolPresentation("fidaryn-code-thread_opencode2-adapter_not_a_tool"),
    ).toBeNull();
  });
});

describe("resolveFidarynMcpToolDefinition", () => {
  it("labels an action tool call as the action it ran", () => {
    expect(
      resolveFidarynMcpToolDefinition("mcp__fidaryn-code__preview_act", { action: "type" })?.labels,
    ).toEqual(resolveFidarynMcpToolDefinition("preview_type")?.labels);
    expect(
      resolveFidarynMcpToolDefinition("fidaryn_thread_transfer", { action: "fork" })?.displayName,
    ).toBe(resolveFidarynMcpToolDefinition("fidaryn_thread_fork")?.displayName);
    expect(resolveFidarynMcpToolDefinition("preview_act", { action: "unknown" })?.labels[2]).toBe(
      "Used",
    );
  });
});

describe("resolveFidarynMcpSummaryAction", () => {
  it("summarizes an action tool by the action each call ran", () => {
    expect(
      resolveFidarynMcpSummaryAction("mcp__fidaryn-code__fidaryn_queue", { action: "list" }),
    ).toBe("queue-list");
    expect(resolveFidarynMcpSummaryAction("fidaryn_queue", { action: "edit" })).toBe("queue-edit");
    expect(resolveFidarynMcpSummaryAction("fidaryn_thread_transfer", { action: "status" })).toBe(
      "thread-transfers",
    );
    expect(resolveFidarynMcpSummaryAction("fidaryn_thread_configure", {})).toBe(
      "thread-configuration",
    );
    expect(resolveFidarynMcpSummaryAction("schedule_task", { scheduledTaskId: "task-1" })).toBe(
      "schedule-update",
    );
    expect(resolveFidarynMcpSummaryAction("delegate_task", { task: "x" })).toBe("delegate");
  });
});
