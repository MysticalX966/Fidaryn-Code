// @effect-diagnostics nodeBuiltinImport:off - stable local usage fingerprints use SHA-256.
import * as NodeCrypto from "node:crypto";
import {
  LeaderboardDevicePoll,
  LeaderboardDeviceStart,
  LeaderboardError,
  LeaderboardProfile,
  LeaderboardUsageAccepted,
  type LeaderboardProfileUpdate,
  type LeaderboardStatus,
  type LeaderboardUsageRow,
  type LeaderboardLink,
  LeaderboardUsageUpload,
} from "@fidaryn/contracts";
import * as HostProcess from "@fidaryn/shared/HostProcess";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import * as Semaphore from "effect/Semaphore";
import {
  FetchHttpClient,
  HttpClient,
  HttpClientRequest,
  type HttpClientResponse,
} from "effect/http";

import packageJson from "../../package.json" with { type: "json" };
import * as ServerSecretStore from "../auth/ServerSecretStore.ts";
import * as ManagedPolicy from "../policy/ManagedPolicy.ts";
import { ProviderInstanceRegistry } from "../provider/ProviderInstanceRegistry.ts";
import { BUNDLED_MODEL_MANIFEST } from "../provider/ModelManifest.ts";
import * as UsageService from "../usage/UsageService.ts";
import { aggregateLeagueUsage, makeLeagueLedger, utcDay } from "./usage.ts";

type Status = typeof LeaderboardStatus.Type;
type Profile = typeof LeaderboardProfile.Type;
type Link = typeof LeaderboardLink.Type;
type ProfileUpdate = typeof LeaderboardProfileUpdate.Type;
const SECRET_NAME = "code-league";
const DEFAULT_BOARD = "https://leaderboard.fidaryn-code.com";
const BUNDLED_MODEL_IDS = new Set([
  ...Object.values(BUNDLED_MODEL_MANIFEST.currentModels).flat(),
  ...Object.values(BUNDLED_MODEL_MANIFEST.providers ?? {}).flatMap((provider) =>
    provider.models.map((model) => model.slug),
  ),
]);
const State = Schema.Struct({
  base: Schema.String,
  token: Schema.String,
  enabled: Schema.Boolean,
  participationStart: Schema.NullOr(Schema.String),
  excludedThrough: Schema.optionalKey(Schema.String),
  lastUpload: Schema.NullOr(Schema.String),
  sent: Schema.Record(Schema.String, Schema.String),
  modelNames: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
});
type State = typeof State.Type;

interface PendingLink {
  readonly code: string;
  readonly nextPoll: number;
  readonly intervalMs: number;
  readonly expiresAt: number;
}

function failure(message: string) {
  return new LeaderboardError({ message });
}

function parseBase(value: string) {
  const url = new URL(value);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/" ||
    (url.protocol !== "https:" &&
      !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)))
  )
    throw failure("Invalid Code League server URL.");
  return url.origin;
}

function retryAt(value: string | undefined, now: number) {
  if (value === undefined) return now + 60_000;
  const seconds = Number(value);
  const date = Number.isFinite(seconds) ? now + seconds * 1000 : Date.parse(value);
  return Number.isFinite(date) ? Math.max(now + 1000, date) : now + 60_000;
}

function dayGroups(rows: ReadonlyArray<LeaderboardUsageRow>) {
  const groups = new Map<string, LeaderboardUsageRow[]>();
  for (const row of rows) {
    const bucket = groups.get(row.date);
    if (bucket) bucket.push(row);
    else groups.set(row.date, [row]);
  }
  return groups;
}

interface LeagueService {
  readonly status: (includeHistory?: boolean) => Effect.Effect<Status, LeaderboardError>;
  readonly connect: Effect.Effect<Link, LeaderboardError>;
  readonly enable: (includeHistory: boolean) => Effect.Effect<void, LeaderboardError>;
  readonly uploadNow: Effect.Effect<void, LeaderboardError>;
  readonly pause: Effect.Effect<void, LeaderboardError>;
  readonly update: (patch: ProfileUpdate) => Effect.Effect<Profile, LeaderboardError>;
  readonly exportData: Effect.Effect<string, LeaderboardError>;
  readonly deleteAll: Effect.Effect<void, LeaderboardError>;
  readonly disconnect: Effect.Effect<void, LeaderboardError>;
}

export class LeaderboardService extends Context.Service<LeaderboardService, LeagueService>()(
  "fidaryn/leaderboard/LeaderboardService",
) {}

const decodeState = Schema.decodeUnknownOption(Schema.fromJsonString(State));
const encodeState = Schema.encodeEffect(Schema.fromJsonString(State));
const encodeUsage = Schema.encodeEffect(LeaderboardUsageUpload);

export const makeWithLedger = Effect.fn("LeaderboardService.make")(function* (
  ledger: Effect.Success<typeof makeLeagueLedger>,
) {
  const http = yield* HttpClient.HttpClient;
  const secrets = yield* ServerSecretStore.ServerSecretStore;
  const policy = yield* ManagedPolicy.ManagedPolicy;
  const env = yield* HostProcess.Environment;
  const usageService = yield* UsageService.UsageService;
  const registry = yield* ProviderInstanceRegistry;
  const lock = yield* Semaphore.make(1);
  const base = Effect.try({
    try: () => parseBase(env.FIDARYN_LEADERBOARD_URL || DEFAULT_BOARD),
    catch: () => failure("Invalid Code League server URL."),
  });
  const load = secrets
    .get(SECRET_NAME)
    .pipe(Effect.orElseSucceed(() => ({ _tag: "None" }) as const));
  const initial = yield* load;
  const decoded =
    initial._tag === "Some" ? decodeState(new TextDecoder().decode(initial.value)) : null;
  let state = decoded?._tag === "Some" ? decoded.value : null;
  let profile: Profile | null = null;
  let pending: PendingLink | null = null;
  let connection: Status["connection"] = state ? "connected" : "disconnected";
  let retryAfter = 0;
  let nextProfileRefresh = 0;
  let nextUploadAttempt = 0;
  let excludedThrough = state?.excludedThrough;
  let suspended = false;

  const blockedBy = (): Status["blockedBy"] => {
    if (ManagedPolicy.deniedBy(policy, "leaderboard") !== undefined) return "policy";
    return /^(1|true|yes|on)$/i.test(env.DO_NOT_TRACK?.trim() ?? "") ? "do-not-track" : null;
  };
  const suspendUpload = Effect.sync(() => {
    suspended = true;
  });
  const persist = Effect.fn("LeaderboardService.persist")(function* (next: State | null) {
    yield* (
      next === null
        ? secrets.remove(SECRET_NAME)
        : encodeState(next).pipe(
            Effect.flatMap((encoded) =>
              secrets.set(SECRET_NAME, new TextEncoder().encode(encoded)),
            ),
          )
    ).pipe(Effect.mapError(() => failure("Could not save Code League settings on this host.")));
    state = next;
  });

  const request = Effect.fn("LeaderboardService.request")(function* (
    method: "GET" | "POST" | "PATCH" | "DELETE",
    path: string,
    body?: unknown,
    auth = false,
  ) {
    const now = yield* Clock.currentTimeMillis;
    if (now < retryAfter) return yield* failure("Code League is rate-limited. Try again later.");
    const origin = yield* base;
    if (auth && (state === null || state.base !== origin)) {
      return yield* failure("Connect this host to Code League again.");
    }
    const req = HttpClientRequest.make(method)(`${origin}/api/v1${path}`).pipe(
      HttpClientRequest.setHeader("Accept", "application/json"),
      auth && state ? HttpClientRequest.bearerToken(state.token) : (request) => request,
    );
    const response = yield* (
      body === undefined ? Effect.succeed(req) : HttpClientRequest.bodyJson(req, body)
    ).pipe(
      Effect.flatMap(http.execute),
      Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
      Effect.timeout(8000),
      Effect.mapError(() => failure("Could not reach Code League.")),
    );
    if (response.status === 401 && auth) {
      profile = null;
      connection = "revoked";
      if (state) yield* persist({ ...state, enabled: false });
    }
    if (response.status === 429) retryAfter = retryAt(response.headers["retry-after"], now);
    return response;
  });
  const readJson = <A, I>(
    response: HttpClientResponse.HttpClientResponse,
    schema: Schema.Codec<A, I, never, never>,
  ) =>
    response.json.pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(schema)),
      Effect.timeout(8000),
      Effect.mapError(() => failure("Code League returned an unreadable response.")),
    );

  const refreshProfile = Effect.fn("LeaderboardService.refreshProfile")(function* () {
    if (!state || connection !== "connected") return;
    const now = yield* Clock.currentTimeMillis;
    nextProfileRefresh = now + 60_000;
    const response = yield* request("GET", "/me", undefined, true);
    if (response.status === 200) profile = yield* readJson(response, LeaderboardProfile);
  });

  const poll = Effect.fn("LeaderboardService.poll")(function* () {
    if (!pending) return;
    const now = yield* Clock.currentTimeMillis;
    if (pending.expiresAt <= now) {
      pending = null;
      connection = "expired";
      return;
    }
    if (pending.nextPoll > now) return;
    const code = pending.code;
    pending = { ...pending, nextPoll: now + pending.intervalMs };
    const response = yield* request("POST", "/device/poll", { device_code: code });
    switch (response.status) {
      case 200: {
        const linked = yield* readJson(response, LeaderboardDevicePoll);
        if (!/^fcl_[A-Za-z0-9_-]+$/.test(linked.upload_token)) {
          return yield* failure("Code League returned an invalid device token.");
        }
        yield* persist({
          base: yield* base,
          token: linked.upload_token,
          enabled: false,
          participationStart: null,
          lastUpload: null,
          sent: {},
          ...(excludedThrough === undefined ? {} : { excludedThrough }),
        });
        pending = null;
        connection = "connected";
        yield* refreshProfile().pipe(Effect.ignore);
        break;
      }
      case 403:
      case 410:
        pending = null;
        connection = response.status === 403 ? "denied" : "expired";
        break;
    }
  });

  const upload = Effect.fn("LeaderboardService.uploadNow")(function* () {
    if (!state?.enabled || suspended || blockedBy() !== null || connection !== "connected") return;
    const todayMs = yield* Clock.currentTimeMillis;
    const today = utcDay(todayMs);
    const from = [utcDay(todayMs, 399), state.participationStart ?? "", state.excludedThrough ?? ""]
      .sort()
      .at(-1)!;
    const records = yield* ledger
      .read(from, today)
      .pipe(Effect.mapError(() => failure("Could not read the local Code League totals.")));
    const rates = yield* usageService.getCachedRates;
    const instances = yield* registry.listInstances;
    const kinds = new Map<string, LeaderboardUsageRow["cost_kind"]>();
    for (const instance of instances) {
      const { auth } = yield* instance.snapshot.getSnapshot;
      const type = auth.type?.toLowerCase();
      kinds.set(
        instance.instanceId,
        instance.driverKind === "ollama"
          ? "local"
          : type === "apikey"
            ? "api"
            : ["chatgpt", "pro", "max", "team", "enterprise"].includes(type ?? "")
              ? "subscription"
              : "unknown",
      );
    }
    const modelNames = { ...state.modelNames };
    const publicModel = (model: string) => {
      const key = NodeCrypto.createHash("sha256").update(model).digest("hex");
      return (modelNames[key] ??=
        rates.has(model) || BUNDLED_MODEL_IDS.has(model) ? model : "other");
    };
    const daily = dayGroups(
      aggregateLeagueUsage(
        records
          .filter((row) => row.date > (state?.excludedThrough ?? ""))
          .map((row) => ({
            ...row,
            authKind: kinds.get(row.instanceId ?? "") ?? "unknown",
          })),
        rates,
        publicModel,
      ),
    );
    if (Object.keys(modelNames).length !== Object.keys(state.modelNames ?? {}).length) {
      yield* persist({ ...state, modelNames });
    }
    const hashes = Object.fromEntries(
      [...daily].map(([day, rows]) => [
        day,
        NodeCrypto.createHash("sha256").update(JSON.stringify(rows)).digest("hex"),
      ]),
    );
    const resendFrom = utcDay(todayMs, 1);
    const rows = [...daily].flatMap(([day, bucket]) =>
      day >= resendFrom || state?.sent[day] !== hashes[day] ? bucket : [],
    );
    for (let offset = 0; offset < rows.length; offset += 500) {
      if (suspended || blockedBy() !== null || !state.enabled) return;
      const body = yield* encodeUsage({
        schema: 1,
        app_version: packageJson.version,
        days: rows.slice(offset, offset + 500),
      }).pipe(Effect.mapError(() => failure("Could not encode Code League totals.")));
      const response = yield* request("POST", "/usage", body, true);
      if (response.status !== 200) return yield* failure("Could not upload Code League totals.");
      yield* readJson(response, LeaderboardUsageAccepted);
    }
    yield* persist({ ...state, lastUpload: today, sent: hashes });
    if (rows.length > 0) yield* refreshProfile().pipe(Effect.ignore);
  });

  const status = Effect.fn("LeaderboardService.status")(function* (includeHistory = false) {
    const now = yield* Clock.currentTimeMillis;
    const today = utcDay(now);
    const origin = yield* base.pipe(Effect.orElseSucceed(() => ""));
    if (state && state.base !== origin) {
      connection = "revoked";
      profile = null;
    }
    const cutoff = excludedThrough === undefined ? "" : utcDay(Date.parse(excludedThrough), -1);
    const historyFrom =
      !includeHistory || state?.participationStart != null
        ? null
        : yield* ledger
            .oldest([utcDay(now, 399), cutoff].sort().at(-1)!, today)
            .pipe(Effect.orElseSucceed(() => null));
    const blocked = blockedBy();
    return {
      connection,
      enabled:
        state?.enabled === true && !suspended && connection === "connected" && blocked === null,
      blockedBy: blocked,
      profile,
      historyFrom,
      historyDays: historyFrom
        ? Math.floor((Date.parse(today) - Date.parse(historyFrom)) / 86_400_000) + 1
        : 0,
      historyChoiceAvailable: state?.participationStart == null,
    } satisfies Status;
  }, lock.withPermit);

  const connect = Effect.fn("LeaderboardService.connect")(function* () {
    if (blockedBy() !== null) return yield* failure("Code League is disabled on this host.");
    if (connection === "connected") return yield* failure("Disconnect the current device first.");
    const response = yield* request("POST", "/device/start", { app_version: packageJson.version });
    if (response.status !== 200) return yield* failure("Could not start Code League sign-in.");
    const link = yield* readJson(response, LeaderboardDeviceStart);
    const origin = yield* base;
    const url = yield* Effect.try({
      try: () => new URL(link.verification_url),
      catch: () => failure("Code League returned an invalid sign-in URL."),
    });
    if (url.origin !== origin || url.username || url.password) {
      return yield* failure("Code League returned an invalid sign-in URL.");
    }
    const now = yield* Clock.currentTimeMillis;
    pending = {
      code: link.device_code,
      intervalMs: link.interval * 1000,
      nextPoll: now + link.interval * 1000,
      expiresAt: now + link.expires_in * 1000,
    };
    connection = "pending";
    return { userCode: link.user_code, verificationUrl: url.href };
  });

  const enable = Effect.fn("LeaderboardService.enable")(function* (includeHistory: boolean) {
    if (!state || connection !== "connected" || blockedBy() !== null) {
      return yield* failure("Connect this host to Code League before enabling uploads.");
    }
    const now = yield* Clock.currentTimeMillis;
    const participationStart = state.participationStart ?? utcDay(now, includeHistory ? 399 : 0);
    yield* persist({ ...state, participationStart, enabled: true, lastUpload: null });
    suspended = false;
    nextUploadAttempt = 0;
  }, lock.withPermit);

  const pause = Effect.fn("LeaderboardService.pause")(function* () {
    if (state?.enabled) yield* persist({ ...state, enabled: false });
  });

  const update = Effect.fn("LeaderboardService.update")(function* (patch: ProfileUpdate) {
    const response = yield* request("PATCH", "/me", patch, true);
    if (response.status !== 200)
      return yield* failure("Could not update your Code League profile.");
    profile = yield* readJson(response, LeaderboardProfile);
    return profile;
  }, lock.withPermit);

  const exportData = Effect.fn("LeaderboardService.export")(function* () {
    const response = yield* request("GET", "/me/export", undefined, true);
    if (response.status !== 200) return yield* failure("Could not export your Code League data.");
    return yield* response.text.pipe(
      Effect.timeout(8000),
      Effect.mapError(() => failure("Could not read your Code League export.")),
    );
  });

  const deleteAll = Effect.fn("LeaderboardService.deleteAll")(function* () {
    yield* pause();
    const response = yield* request("DELETE", "/me/data", undefined, true);
    if (response.status !== 204) return yield* failure("Could not delete your Code League data.");
    excludedThrough = utcDay(yield* Clock.currentTimeMillis);
    profile = null;
    connection = "deleted";
    yield* persist(null);
  });

  const disconnect = Effect.fn("LeaderboardService.disconnect")(function* () {
    yield* pause();
    if (state && connection === "connected") {
      const response = yield* request("DELETE", "/device", undefined, true);
      if (response.status !== 204 && response.status !== 401) {
        return yield* failure("Could not disconnect your Code League device.");
      }
    }
    pending = null;
    profile = null;
    connection = "disconnected";
    yield* persist(null);
  });

  const tick = Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis;
    if (now < retryAfter) return;
    if (pending) yield* poll().pipe(Effect.ignore);
    if (!state || connection !== "connected") return;
    const origin = yield* base.pipe(Effect.orElseSucceed(() => ""));
    if (origin !== state.base) {
      connection = "revoked";
      profile = null;
      return;
    }
    if (now >= nextProfileRefresh) yield* refreshProfile().pipe(Effect.ignore);
    if (!state.enabled || state.lastUpload === utcDay(now) || now < nextUploadAttempt) return;
    nextUploadAttempt = now + 60_000;
    yield* upload().pipe(Effect.ignore);
  });
  yield* Effect.addFinalizer(() =>
    lock.withPermit(upload().pipe(Effect.ignore)).pipe(Effect.timeout(4000), Effect.ignore),
  );
  yield* Effect.forever(Effect.sleep(1000).pipe(Effect.andThen(lock.withPermit(tick)))).pipe(
    Effect.forkScoped,
  );

  return LeaderboardService.of({
    status,
    connect: lock.withPermit(connect()),
    enable,
    uploadNow: lock.withPermit(upload()),
    pause: suspendUpload.pipe(Effect.andThen(lock.withPermit(pause()))),
    update,
    exportData: lock.withPermit(exportData()),
    deleteAll: suspendUpload.pipe(Effect.andThen(lock.withPermit(deleteAll()))),
    disconnect: suspendUpload.pipe(Effect.andThen(lock.withPermit(disconnect()))),
  });
});

export const layer = Layer.effect(
  LeaderboardService,
  makeLeagueLedger.pipe(Effect.flatMap(makeWithLedger)),
);
