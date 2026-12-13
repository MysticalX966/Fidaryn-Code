import { assert, it } from "@effect/vitest";
import type { ManagedPolicyDocument } from "@fidaryn/contracts";
import * as HostProcess from "@fidaryn/shared/HostProcess";
import * as RelayTracing from "@fidaryn/shared/relayTracing";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as TestClock from "effect/testing/TestClock";
import { FetchHttpClient } from "effect/http";
import { vi } from "vite-plus/test";

import * as ManagedPolicy from "../policy/ManagedPolicy.ts";
import { allowedFor, relayLayer } from "./relayTracing.ts";

const { otlpTracerLayerCalls } = vi.hoisted(() => ({ otlpTracerLayerCalls: { count: 0 } }));

vi.mock("effect/observability", async (importOriginal) => {
  const actual = await importOriginal<typeof import("effect/observability")>();
  return {
    ...actual,
    OtlpTracer: {
      ...actual.OtlpTracer,
      layer: ((...args: Parameters<typeof actual.OtlpTracer.layer>) => {
        otlpTracerLayerCalls.count += 1;
        return actual.OtlpTracer.layer(...args);
      }) as typeof actual.OtlpTracer.layer,
    },
  };
});

const tracesTo = (policy?: ManagedPolicyDocument) =>
  Effect.service(RelayTracing.RelayClientTracer).pipe(
    Effect.provide(
      relayLayer(
        { serviceName: "fidaryn-server", runtime: "node", client: "environment-server" },
        { tracesUrl: "https://traces.example.com", tracesDataset: "relay", tracesToken: "token" },
      ).pipe(
        Layer.provide(ManagedPolicy.layerTest(policy)),
        Layer.provide(FetchHttpClient.layer),
        Layer.provide(
          Layer.succeed(HostProcess.Environment, { FIDARYN_TELEMETRY_ENABLED: "true" }),
        ),
      ),
    ),
    Effect.map(Option.isSome),
  );

it.effect("a policy with telemetry off stops relay tracing to FIDARYN Connect", () =>
  Effect.gen(function* () {
    assert.isTrue(yield* tracesTo());
    assert.isFalse(
      yield* tracesTo({
        schemaVersion: 1,
        organization: "Example Corp",
        limits: { telemetry: false },
      }),
    );
  }),
);

it.effect("relay tracing waits for the desktop shell's telemetry opt-out", () => {
  const fetchFn = vi.fn<typeof fetch>(async () => new Response(null, { status: 202 }));
  const environment: NodeJS.ProcessEnv = {
    FIDARYN_DESKTOP_SHELL_DISCOVERY_PENDING: "1",
    FIDARYN_TELEMETRY_ENABLED: "true",
  };
  return Effect.void.pipe(
    Effect.withSpan("relay.request"),
    RelayTracing.withRelayClientTracing,
    Effect.andThen(
      Effect.sync(() => {
        assert.isFalse(allowedFor(environment, undefined));
        // What desktop shell discovery does once ~/.zshrc turns telemetry off.
        environment.FIDARYN_TELEMETRY_ENABLED = "false";
        delete environment.FIDARYN_DESKTOP_SHELL_DISCOVERY_PENDING;
      }),
    ),
    Layer.effectDiscard,
    Layer.provide(
      relayLayer(
        { serviceName: "fidaryn-server", runtime: "node", client: "environment-server" },
        { tracesUrl: "https://traces.example.com", tracesDataset: "relay", tracesToken: "token" },
      ),
    ),
    Layer.provide(ManagedPolicy.layerTest()),
    Layer.provide(Layer.succeed(HostProcess.Environment, environment)),
    Layer.provide(FetchHttpClient.layer),
    Layer.provide(Layer.succeed(FetchHttpClient.Fetch, fetchFn)),
    Layer.build,
    Effect.scoped,
    Effect.andThen(Effect.sync(() => assert.strictEqual(fetchFn.mock.calls.length, 0))),
  );
});

const destinationEnv = {
  FIDARYN_RELAY_CLIENT_OTLP_TRACES_URL: "https://traces.example.com",
  FIDARYN_RELAY_CLIENT_OTLP_TRACES_DATASET: "relay",
  FIDARYN_RELAY_CLIENT_OTLP_TRACES_TOKEN: "token",
} as const;

const relayTestLayer = (
  environment: NodeJS.ProcessEnv,
  fetchFn: typeof fetch,
  options?: {
    readonly policy?: ManagedPolicyDocument;
    readonly tracingConfig?: RelayTracing.RelayClientTracingConfig | null;
  },
) =>
  relayLayer(
    { serviceName: "fidaryn-server", runtime: "node", client: "environment-server" },
    options?.tracingConfig,
  ).pipe(
    Layer.provide(FetchHttpClient.layer),
    Layer.provide(Layer.succeed(FetchHttpClient.Fetch, fetchFn)),
    Layer.provide(ManagedPolicy.layerTest(options?.policy)),
    Layer.provide(Layer.succeed(HostProcess.Environment, environment)),
  );

it.effect(
  "does not construct an exporter when opt-in is absent despite configured destination",
  () => {
    const callsBefore = otlpTracerLayerCalls.count;
    const fetchFn = vi.fn<typeof fetch>(async () => new Response(null, { status: 202 }));
    const environment: NodeJS.ProcessEnv = { ...destinationEnv };
    return Effect.gen(function* () {
      yield* Effect.withSpan("relay.without-opt-in")(Effect.void).pipe(
        RelayTracing.withRelayClientTracing,
      );
      yield* TestClock.adjust("10 seconds");
      assert.strictEqual(otlpTracerLayerCalls.count - callsBefore, 0);
      assert.strictEqual(fetchFn.mock.calls.length, 0);
    }).pipe(Effect.provide(relayTestLayer(environment, fetchFn)));
  },
);

it.effect("defers exporter acquisition until desktop shell discovery enables telemetry", () => {
  const callsBefore = otlpTracerLayerCalls.count;
  const fetchFn = vi.fn<typeof fetch>(async () => new Response(null, { status: 202 }));
  const environment: NodeJS.ProcessEnv = {
    ...destinationEnv,
    FIDARYN_DESKTOP_SHELL_DISCOVERY_PENDING: "1",
  };
  const span = (name: string) =>
    Effect.withSpan(name)(Effect.void).pipe(RelayTracing.withRelayClientTracing);

  return Effect.gen(function* () {
    yield* span("relay.before-discovery");
    yield* TestClock.adjust("10 seconds");
    assert.strictEqual(otlpTracerLayerCalls.count - callsBefore, 0);
    assert.strictEqual(fetchFn.mock.calls.length, 0);

    // What desktop shell discovery does once ~/.zshrc turns telemetry on.
    environment.FIDARYN_TELEMETRY_ENABLED = "true";
    delete environment.FIDARYN_DESKTOP_SHELL_DISCOVERY_PENDING;

    yield* span("relay.after-discovery");
    yield* TestClock.adjust("10 seconds");
    assert.strictEqual(otlpTracerLayerCalls.count - callsBefore, 1);
    assert.isAtLeast(fetchFn.mock.calls.length, 1);

    // A span queued while enabled is still blocked if consent is withdrawn before flush.
    const callsBeforeOptOut = fetchFn.mock.calls.length;
    yield* span("relay.queued-before-opt-out");
    environment.FIDARYN_TELEMETRY_ENABLED = "false";
    yield* TestClock.adjust("10 seconds");
    assert.strictEqual(fetchFn.mock.calls.length, callsBeforeOptOut);
  }).pipe(Effect.provide(relayTestLayer(environment, fetchFn)));
});

it.effect("a shell-discovered opt-in still yields to DO_NOT_TRACK and a forbidding policy", () => {
  const run = (options: { readonly doNotTrack?: boolean; readonly denyPolicy?: boolean }) => {
    const fetchFn = vi.fn<typeof fetch>(async () => new Response(null, { status: 202 }));
    const environment: NodeJS.ProcessEnv = {
      ...destinationEnv,
      FIDARYN_DESKTOP_SHELL_DISCOVERY_PENDING: "1",
    };
    return Effect.gen(function* () {
      environment.FIDARYN_TELEMETRY_ENABLED = "true";
      if (options.doNotTrack) environment.DO_NOT_TRACK = "1";
      delete environment.FIDARYN_DESKTOP_SHELL_DISCOVERY_PENDING;
      yield* Effect.withSpan("relay.request")(Effect.void).pipe(
        RelayTracing.withRelayClientTracing,
      );
      yield* TestClock.adjust("10 seconds");
      assert.strictEqual(fetchFn.mock.calls.length, 0);
    }).pipe(
      Effect.provide(
        relayTestLayer(
          environment,
          fetchFn,
          options.denyPolicy
            ? {
                policy: {
                  schemaVersion: 1,
                  organization: "Example Corp",
                  limits: { telemetry: false },
                },
              }
            : undefined,
        ),
      ),
    );
  };
  return Effect.all([run({ doNotTrack: true }), run({ denyPolicy: true })]).pipe(Effect.asVoid);
});

it("requires an explicit true to enable relay tracing", () => {
  for (const value of ["1", "yes", "on", "y"]) {
    assert.isFalse(allowedFor({ FIDARYN_TELEMETRY_ENABLED: value }, undefined), value);
  }
  assert.isTrue(allowedFor({ FIDARYN_TELEMETRY_ENABLED: "true" }, undefined));
  assert.isTrue(allowedFor({ FIDARYN_TELEMETRY_ENABLED: "TRUE" }, undefined));
});

it("reports the server's relay tracing policy to clients", () => {
  assert.isFalse(allowedFor({}, undefined));
  assert.isTrue(allowedFor({ FIDARYN_TELEMETRY_ENABLED: "true" }, undefined));
  assert.isFalse(allowedFor({ FIDARYN_TELEMETRY_ENABLED: "false" }, undefined));
  assert.isFalse(allowedFor({ CI: "true" }, undefined));
  assert.isTrue(allowedFor({ CI: "true", FIDARYN_TELEMETRY_ENABLED: "true" }, undefined));
  assert.isFalse(
    allowedFor(
      { FIDARYN_TELEMETRY_ENABLED: "true" },
      { organization: "Example Corp", lockedSettings: [], limits: { telemetry: false } },
    ),
  );
});
