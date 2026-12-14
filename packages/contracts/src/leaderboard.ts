import * as Schema from "effect/Schema";

export const LEADERBOARD_PROVIDERS = [
  "claude",
  "codex",
  "cursor",
  "opencode",
  "ollama",
  "deepseek",
  "grok",
  "kiro",
  "antigravity",
  "pi",
  "muse",
  "fx",
  "other",
] as const;

export const LeaderboardProvider = Schema.Literals(LEADERBOARD_PROVIDERS);
export const LeaderboardCostKind = Schema.Literals(["api", "subscription", "local", "unknown"]);
export const LeaderboardVisibility = Schema.Literals(["public", "unlisted", "private"]);

const Day = Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/));
const Count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));
const PositiveInt = Schema.Int.check(Schema.isGreaterThan(0));

export const LeaderboardUsageRow = Schema.Struct({
  date: Day,
  provider: LeaderboardProvider,
  model: Schema.String,
  input_tokens: Count,
  output_tokens: Count,
  cache_read_tokens: Count,
  cache_write_tokens: Count,
  reasoning_tokens: Count,
  turns: Count,
  est_cost_usd: Schema.NullOr(
    Schema.Number.check(Schema.isFinite(), Schema.isGreaterThanOrEqualTo(0)),
  ),
  cost_kind: LeaderboardCostKind,
});
export type LeaderboardUsageRow = typeof LeaderboardUsageRow.Type;

export const LeaderboardUsageUpload = Schema.Struct({
  schema: Schema.Literal(1),
  app_version: Schema.String,
  days: Schema.Array(LeaderboardUsageRow).check(Schema.isMaxLength(500)),
});
export const LeaderboardUsageAccepted = Schema.Struct({ accepted: Count });

export const LeaderboardDeviceStart = Schema.Struct({
  device_code: Schema.String,
  user_code: Schema.String,
  verification_url: Schema.String,
  expires_in: PositiveInt,
  interval: PositiveInt,
});
export const LeaderboardDevicePoll = Schema.Struct({
  upload_token: Schema.String,
  handle: Schema.String,
  profile_url: Schema.String,
});

export const LeaderboardProfile = Schema.Struct({
  handle: Schema.String,
  profile_url: Schema.String,
  visibility: LeaderboardVisibility,
  show_cost: Schema.Boolean,
  season: Schema.Struct({
    id: Schema.String,
    rank: Schema.Int,
    division: Schema.String,
    movement: Schema.Int,
  }),
  streak_days: Count,
  last_upload_at: Schema.NullOr(Schema.String),
  team: Schema.NullOr(Schema.Struct({ name: Schema.String, slug: Schema.String })),
});

export const LeaderboardProfileUpdate = Schema.Struct({
  visibility: Schema.optionalKey(LeaderboardVisibility),
  show_cost: Schema.optionalKey(Schema.Boolean),
});

export const LeaderboardStatus = Schema.Struct({
  connection: Schema.Literals([
    "disconnected",
    "pending",
    "connected",
    "revoked",
    "expired",
    "denied",
    "deleted",
  ]),
  enabled: Schema.Boolean,
  blockedBy: Schema.NullOr(Schema.Literals(["policy", "do-not-track"])),
  profile: Schema.NullOr(LeaderboardProfile),
  historyFrom: Schema.NullOr(Day),
  historyDays: Count,
  historyChoiceAvailable: Schema.Boolean,
});

export const LeaderboardLink = Schema.Struct({
  userCode: Schema.String,
  verificationUrl: Schema.String,
});

export const LeaderboardAction = Schema.Union([
  Schema.Struct({
    action: Schema.Literals(["connect", "pause", "disconnect", "deleteAll", "export"]),
  }),
  Schema.Struct({ action: Schema.Literal("enable"), includeHistory: Schema.Boolean }),
  Schema.Struct({ action: Schema.Literal("update"), patch: LeaderboardProfileUpdate }),
]);

export const LeaderboardActionResult = Schema.Struct({
  status: LeaderboardStatus,
  link: Schema.optionalKey(LeaderboardLink),
  exportJson: Schema.optionalKey(Schema.String),
});

export class LeaderboardError extends Schema.TaggedError<LeaderboardError>()("LeaderboardError", {
  message: Schema.String,
}) {}
