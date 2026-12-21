import * as Cause from "effect/Cause";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import { identity } from "effect/Function";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Scope from "effect/Scope";
import * as Semaphore from "effect/Semaphore";
import * as Tracer from "effect/Tracer";
import { HttpClient, HttpClientResponse } from "effect/http";
import { OtlpSerialization, OtlpTracer } from "effect/observability";

export interface RelayClientTracingConfig {
  readonly tracesUrl: string;
  readonly tracesDataset: string;
  readonly tracesToken: string;
}

export interface RelayClientTracingResource {
  readonly serviceName: string;
  readonly serviceVersion?: string;
  readonly runtime: string;
  readonly serviceInstanceId: string;
  readonly client: string;
  readonly component?: string;
  readonly attributes?: Readonly<Record<string, string>> | undefined;
}

export class RelayClientTracer extends Context.Reference(
  "@fidaryn/shared/relayTracing/RelayClientTracer",
  {
    defaultValue: () => Option.none<Tracer.Tracer>(),
  },
) {}

class LocalTracer extends Context.Reference("@fidaryn/shared/relayTracing/LocalTracer", {
  defaultValue: () => Option.none<Tracer.Tracer>(),
}) {}

const PREPARE_RELAY_TRACER = new WeakMap<Tracer.Tracer, Effect.Effect<void>>();

/** Ensures a deferred relay tracer builds its OTLP exporter once tracing is enabled. */
export const prepareRelayClientTracer = (
  tracer: Option.Option<Tracer.Tracer>,
): Effect.Effect<void> =>
  Option.match(tracer, {
    onNone: () => Effect.void,
    onSome: (value) => PREPARE_RELAY_TRACER.get(value) ?? Effect.void,
  });

/** Export only FIDARYN Connect spans; wrap local work with {@link withLocalTracing}. */
export const withRelayClientTracing = <A, E, R>(
  effect: Effect.Effect<A, E, R>,
): Effect.Effect<A, E, R> =>
  RelayClientTracer.pipe(
    Effect.tap(prepareRelayClientTracer),
    Effect.flatMap(
      Option.match({
        onNone: () => effect,
        onSome: (tracer) =>
          Tracer.Tracer.pipe(
            Effect.flatMap((local) =>
              effect.pipe(
                Effect.provideService(Tracer.Tracer, tracer),
                Effect.provideService(LocalTracer, Option.some(local)),
              ),
            ),
          ),
      }),
    ),
  );

/** Keep local work in the local trace without exporting machine details through relay spans. */
export const withLocalTracing = <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
  LocalTracer.pipe(
    Effect.flatMap(
      Option.match({
        onNone: () => effect,
        onSome: (local) => effect.pipe(Effect.provideService(Tracer.Tracer, local)),
      }),
    ),
  );

// Relay exports keep error types. Messages and stacks can contain customer data.
function traceSafeError(value: unknown, seen = new WeakSet<object>()): Error {
  const name =
    typeof value === "object" && value !== null && "name" in value && typeof value.name === "string"
      ? value.name
      : "Error";

  let cause: Error | undefined;
  if (typeof value === "object" && value !== null && !seen.has(value)) {
    seen.add(value);
    if ("cause" in value && value.cause !== undefined) {
      cause = traceSafeError(value.cause, seen);
    }
  }

  const error = new Error(name, cause ? { cause } : undefined);
  error.name = name;
  error.stack = cause ? `${name}\nCaused by: ${cause.stack}` : name;
  return error;
}

function traceSafeExit(exit: Exit.Exit<unknown, unknown>): Exit.Exit<unknown, unknown> {
  if (Exit.isSuccess(exit)) {
    return exit;
  }
  return Exit.failCause(
    Cause.fromReasons(
      exit.cause.reasons.map((reason) => {
        if (Cause.isFailReason(reason)) {
          return Cause.makeFailReason(traceSafeError(reason.error));
        }
        if (Cause.isDieReason(reason)) {
          return Cause.makeDieReason(traceSafeError(reason.defect));
        }
        return reason;
      }),
    ),
  );
}

// Relay-traced requests can target a user's machine, including over LAN or Tailscale.
const REQUEST_ADDRESS_ATTRIBUTES = new Set([
  "url.full",
  "url.query",
  "server.address",
  "server.port",
]);

export function nonInterferingTracer(delegate: Tracer.Tracer): Tracer.Tracer {
  return Tracer.make({
    span(options) {
      const span = delegate.span(options);
      const end = span.end.bind(span);
      const attribute = span.attribute.bind(span);
      span.end = (endTime, exit) => {
        try {
          end(endTime, traceSafeExit(exit));
        } catch {}
      };
      span.attribute = (key, value) => {
        if (!REQUEST_ADDRESS_ATTRIBUTES.has(key)) attribute(key, value);
      };
      // Effect adds raw logs to span events.
      span.event = () => {};
      return span;
    },
    ...(delegate.context ? { context: delegate.context } : {}),
  });
}

/** A batch queued before an opt-out is dropped when its turn to be sent comes. */
const layerSendWhile = (isEnabled: () => boolean) =>
  Layer.effect(
    HttpClient.HttpClient,
    Effect.map(
      HttpClient.HttpClient,
      HttpClient.transform((send, request) =>
        isEnabled()
          ? send
          : Effect.succeed(
              HttpClientResponse.fromWeb(request, new Response(null, { status: 202 })),
            ),
      ),
    ),
  );

export function layer(
  config: RelayClientTracingConfig | null | (() => RelayClientTracingConfig | null),
  resource: RelayClientTracingResource,
  options?: { readonly isEnabled?: () => boolean },
): Layer.Layer<never, never, HttpClient.HttpClient> {
  if (config === null) {
    return Layer.succeed(RelayClientTracer, Option.none());
  }

  return Layer.effect(
    RelayClientTracer,
    Effect.gen(function* () {
      const scope = yield* Scope.Scope;
      const httpClient = yield* HttpClient.HttpClient;
      const buildLock = Semaphore.makeUnsafe(1);
      let delegate: Tracer.Tracer | undefined;

      const ensureBuilt: Effect.Effect<void> = buildLock.withPermits(1)(
        Effect.gen(function* () {
          if (delegate !== undefined) return;
          if (options?.isEnabled && !options.isEnabled()) return;
          const resolved = typeof config === "function" ? config() : config;
          if (resolved === null) return;

          const layerTracer = OtlpTracer.layer({
            url: resolved.tracesUrl,
            headers: {
              Authorization: `Bearer ${resolved.tracesToken}`,
              "X-Axiom-Dataset": resolved.tracesDataset,
            },
            resource: {
              serviceName: resource.serviceName,
              serviceVersion: resource.serviceVersion,
              attributes: {
                "service.namespace": "fidaryn",
                "service.instance.id": resource.serviceInstanceId,
                "service.runtime": resource.runtime,
                "fidaryn.component": resource.component ?? "relay-client",
                "fidaryn.client.surface": resource.client,
                ...resource.attributes,
              },
            },
          }).pipe(
            Layer.provide(OtlpSerialization.layerJson),
            // An operator's OTEL_RESOURCE_ATTRIBUTES describe their machines for their own receiver.
            Layer.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord({}))),
            options?.isEnabled ? Layer.provide(layerSendWhile(options.isEnabled)) : identity,
          );

          const built = yield* Layer.buildWithScope(layerTracer, scope).pipe(
            Effect.provideService(HttpClient.HttpClient, httpClient),
          );
          delegate = nonInterferingTracer(Context.get(built, Tracer.Tracer));
        }),
      );

      if (!options?.isEnabled || options.isEnabled()) {
        yield* ensureBuilt;
        if (delegate === undefined) {
          return Option.none();
        }
      }

      const tracer = Tracer.make({
        span: (spanOptions) =>
          delegate !== undefined && (!options?.isEnabled || options.isEnabled())
            ? delegate.span(spanOptions)
            : Tracer.nativeTracer.span(spanOptions),
      });
      PREPARE_RELAY_TRACER.set(tracer, ensureBuilt);
      return Option.some(tracer);
    }),
  );
}
