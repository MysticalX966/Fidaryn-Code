import type { ManagedPolicySummary } from "@fidaryn/contracts";
import * as HostProcess from "@fidaryn/shared/HostProcess";
import {
  nodeProcessRuntimeAttributes,
  processServiceInstanceId,
} from "@fidaryn/shared/observability";
import { isRelayTracingEnabled } from "@fidaryn/shared/otelEnvironment";
import * as RelayTracing from "@fidaryn/shared/relayTracing";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import * as ManagedPolicy from "../policy/ManagedPolicy.ts";
import { resolveRelayClientTracingDestination } from "./publicConfig.ts";

/**
 * `false` once the environment or a managed policy opted out. Until the desktop has read the
 * login shell, a shell-profile opt-out is still unknown, so tracing stays off.
 */
export const allowedFor = (
  env: Readonly<Record<string, string | undefined>>,
  policy: ManagedPolicySummary | undefined,
) =>
  policy?.limits?.telemetry !== false &&
  env.FIDARYN_DESKTOP_SHELL_DISCOVERY_PENDING !== "1" &&
  isRelayTracingEnabled(env);

/**
 * Relay traces leave the machine for FIDARYN Connect, so a policy with `telemetry: false` stops them.
 *
 * Destination resolution and exporter construction wait until tracing is enabled, so pending
 * desktop shell discovery or an absent opt-in never allocates an OTLP exporter. `tracingConfig`
 * overrides the resolved destination in tests.
 */
export const relayLayer = (
  resource: Omit<RelayTracing.RelayClientTracingResource, "serviceInstanceId">,
  tracingConfig?: RelayTracing.RelayClientTracingConfig | null,
) =>
  Layer.unwrap(
    Effect.gen(function* () {
      const policy = yield* ManagedPolicy.ManagedPolicy;
      // Desktop shell discovery updates this record in place, so it is reread per span.
      const environment = yield* HostProcess.Environment;
      const config =
        ManagedPolicy.deniedBy(policy, "telemetry") !== undefined || tracingConfig === null
          ? null
          : tracingConfig === undefined
            ? () => resolveRelayClientTracingDestination(environment)
            : tracingConfig;
      return RelayTracing.layer(
        config,
        // Never the operator's own `service.instance.id`: it names their machine for their receiver.
        { ...resource, serviceInstanceId: processServiceInstanceId() },
        {
          isEnabled: () =>
            ManagedPolicy.deniedBy(policy, "telemetry") === undefined &&
            allowedFor(environment, undefined),
        },
      );
    }),
  );

export const layerHeadlessRelayClient = relayLayer({
  serviceName: "fidaryn-server",
  runtime: "node",
  attributes: nodeProcessRuntimeAttributes(),
  client: "headless-cli",
});

export const layerServerRelayBroker = relayLayer({
  serviceName: "fidaryn-server",
  runtime: "node",
  attributes: nodeProcessRuntimeAttributes(),
  client: "environment-server",
  component: "relay-broker",
});
