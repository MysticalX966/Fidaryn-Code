import { assert, describe, it } from "@effect/vitest";

import {
  FIDARYN_CODE_DEVICE_TOOL_INSTRUCTIONS,
  FIDARYN_CODE_DEVICE_TOOL_INSTRUCTIONS_WITH_TOOL_SEARCH,
  FIDARYN_CODE_ORCHESTRATION_INSTRUCTIONS,
  fidarynAcpPromptWithInstructions,
  fidarynOrchestrationPrompt,
  fidarynOrchestrationSystemPrompt,
} from "./orchestrationInstructions.ts";

describe("FIDARYN device instructions", () => {
  it("route device work through device_open and give Claude the line that loads the tools", () => {
    for (const intent of ["`device_list`", "`device_open`", "`agent-device`", "ssh", "`hostId`"]) {
      assert.include(FIDARYN_CODE_DEVICE_TOOL_INSTRUCTIONS, intent);
    }
    assert.notInclude(FIDARYN_CODE_DEVICE_TOOL_INSTRUCTIONS, "ToolSearch");
    const loadLine =
      " Load them with ToolSearch `select:mcp__fidaryn-code__device_list,mcp__fidaryn-code__device_open,mcp__fidaryn-code__device_screenshot,mcp__fidaryn-code__device_close`.";
    assert.include(FIDARYN_CODE_DEVICE_TOOL_INSTRUCTIONS_WITH_TOOL_SEARCH, loadLine);
    assert.equal(
      FIDARYN_CODE_DEVICE_TOOL_INSTRUCTIONS_WITH_TOOL_SEARCH.replace(loadLine, ""),
      FIDARYN_CODE_DEVICE_TOOL_INSTRUCTIONS,
    );
  });

  it("open the app before the returned command's snapshots, screenshots and input", () => {
    assert.include(
      FIDARYN_CODE_DEVICE_TOOL_INSTRUCTIONS,
      "its snapshots, screenshots and input need `open <app>` first,",
    );
  });

  it("keep the failure rule from taking over or closing a session another thread holds", () => {
    // agent-device's DEVICE_IN_USE advice is to rerun with the owner's --session or close it first.
    assert.include(
      FIDARYN_CODE_DEVICE_TOOL_INSTRUCTIONS,
      "follow its advice once, but never reuse or close another session; if it still fails,",
    );
  });

  it("reach OpenCode and Cursor only when the session holds device access", () => {
    assert.include(
      fidarynOrchestrationSystemPrompt(true, true),
      FIDARYN_CODE_DEVICE_TOOL_INSTRUCTIONS,
    );
    assert.notInclude(fidarynOrchestrationSystemPrompt(true, false), "## FIDARYN Code devices");
    assert.isUndefined(fidarynOrchestrationSystemPrompt(false, true));

    const firstRun = (hasDeviceTools: boolean) =>
      fidarynOrchestrationPrompt({
        prompt: "Check the login screen.",
        hasFidarynMcp: true,
        hasDeviceTools,
        orchestrationDelivered: false,
        deviceInstructionsDelivered: false,
      });
    assert.include(firstRun(true), FIDARYN_CODE_DEVICE_TOOL_INSTRUCTIONS);
    assert.notInclude(firstRun(false), "## FIDARYN Code devices");

    const laterRun = (deviceInstructionsDelivered: boolean) =>
      fidarynOrchestrationPrompt({
        prompt: "Check the login screen.",
        hasFidarynMcp: true,
        hasDeviceTools: true,
        orchestrationDelivered: true,
        deviceInstructionsDelivered,
      });
    assert.include(laterRun(false), FIDARYN_CODE_DEVICE_TOOL_INSTRUCTIONS);
    assert.notInclude(laterRun(false), FIDARYN_CODE_ORCHESTRATION_INSTRUCTIONS.trim());
    assert.equal(laterRun(true), "Check the login screen.");

    // A provider's own guidance reaches a conversation that already had the rest.
    const providerRun = (providerInstructionsDelivered: boolean) =>
      fidarynOrchestrationPrompt({
        prompt: "Check the login screen.",
        hasFidarynMcp: true,
        hasDeviceTools: false,
        orchestrationDelivered: true,
        deviceInstructionsDelivered: false,
        providerInstructions: "Mark awaited shells.",
        providerInstructionsDelivered,
      });
    assert.include(providerRun(false), "Mark awaited shells.");
    assert.notInclude(providerRun(false), FIDARYN_CODE_ORCHESTRATION_INSTRUCTIONS.trim());
    assert.equal(providerRun(true), "Check the login screen.");
  });

  it("reach ACP agents again when device access changes mid-thread", () => {
    const state = {
      interactionMode: "default",
      hasFidarynMcp: true,
      hasDeviceTools: false,
    } as const;
    const withDevices = fidarynAcpPromptWithInstructions({
      prompt: "Check the login screen.",
      state: { ...state, hasDeviceTools: true },
      previousState: state,
    });
    assert.include(withDevices, FIDARYN_CODE_DEVICE_TOOL_INSTRUCTIONS);
    assert.equal(
      fidarynAcpPromptWithInstructions({ prompt: "Again.", state, previousState: state }),
      "Again.",
    );
    assert.notInclude(
      fidarynAcpPromptWithInstructions({ prompt: "Hi.", state }),
      "## FIDARYN Code devices",
    );
  });
});
