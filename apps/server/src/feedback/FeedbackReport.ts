import { AgentFeedbackKind, AgentFeedbackTrace } from "@fidaryn/contracts";
import { resolveFidarynMcpToolId } from "@fidaryn/shared/fidarynMcpToolPresentation";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as Struct from "effect/Struct";

// Code points, as the scrubber caps them, so a valid input stays a valid report after redaction.
const FeedbackText = Schema.String.check(Schema.isMaxCodePoints(300));

/** Turns the outline of a requested report covers at least. */
export const FEEDBACK_TRACE_TURNS = 5;

const reportFields = {
  kind: AgentFeedbackKind,
  subject: Schema.String.annotate({
    description: "FIDARYN tool name, `fidaryn` command, or `general`.",
  }),
  expected: FeedbackText,
  actual: FeedbackText,
  workaround: FeedbackText.annotate({ description: "What you did instead, or empty." }),
  // Annotate before the default: an annotation after it never reaches the JSON schema.
  userRequested: Schema.Boolean.annotate({ description: "The user asked for this report." }).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(false)),
  ),
};

export const FeedbackInput = Schema.Struct({
  ...reportFields,
  turns: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))
    .annotate({
      description: "How many recent turns, counting this one, the problem spans.",
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(1))),
});

export const FeedbackTrace = AgentFeedbackTrace;
export type FeedbackTrace = AgentFeedbackTrace;

const storedFields = {
  id: Schema.String,
  threadId: Schema.NullOr(Schema.String),
  createdAt: Schema.String,
  source: Schema.Literals(["mcp", "cli"]),
  sent: Schema.Boolean,
};

export const FeedbackReport = Schema.Struct({
  ...reportFields,
  ...storedFields,
  trace: Schema.NullOr(FeedbackTrace),
});

/** What `fidaryn_feedback` answers: the report, with only the size of what its trace attached. */
export const FeedbackSubmitResult = Schema.Struct({
  ...reportFields,
  ...storedFields,
  trace: Schema.NullOr(FeedbackTrace.mapFields(Struct.omit(["entries"]))),
});

export const FEEDBACK_AWAITING_APPROVAL_NOTE =
  "The user sees this report in a card and chooses there whether to send it and whether to include the conversation. Nothing is sent until they do, and you will not learn their choice. Do not wait for it or send it another way. Call again only if the user asks to change it; that shows a new card.";

/** What `fidaryn_feedback` answers for a requested report: shown to the user, not yet sent. */
export const FeedbackAwaitingApproval = Schema.Struct({
  status: Schema.Literal("awaiting_approval"),
  note: Schema.String,
});
export type FeedbackAwaitingApproval = typeof FeedbackAwaitingApproval.Type;

export const FEEDBACK_OFF_MESSAGE =
  "Agent feedback is off. Turn it on in FIDARYN Code under Settings > Labs, then try again.";

export class FeedbackOffError extends Schema.TaggedError<FeedbackOffError>()(
  "FeedbackOffError",
  {},
) {
  override get message() {
    return FEEDBACK_OFF_MESSAGE;
  }
}

export type FeedbackSource = "mcp" | "cli";

// Requested reports count when their card is shown, unprompted ones when stored.
export const MAX_REPORTS_PER_TURN = 3;
// Reports from no turn, such as `fidaryn feedback`, have no turn to count in.
export const MAX_REPORTS_OUTSIDE_TURNS_PER_HOUR = 10;

export class FeedbackLimitError extends Schema.TaggedError<FeedbackLimitError>()(
  "FeedbackLimitError",
  { scope: Schema.Literals(["turn", "hour", "cards"]) },
) {
  override get message() {
    switch (this.scope) {
      case "turn":
        return `This turn already sent ${MAX_REPORTS_PER_TURN} agent feedback reports; nothing was sent.`;
      case "cards":
        return `This turn already showed the user ${MAX_REPORTS_PER_TURN} agent feedback reports to approve; nothing was shown.`;
      case "hour":
        return `This machine already sent ${MAX_REPORTS_OUTSIDE_TURNS_PER_HOUR} agent feedback reports outside a turn in the last hour; nothing was sent.`;
    }
  }
}

export class FeedbackNotRequestedError extends Schema.TaggedError<FeedbackNotRequestedError>()(
  "FeedbackNotRequestedError",
  { source: Schema.Literals(["mcp", "cli"]) },
) {
  override get message() {
    return this.source === "cli"
      ? "Agent feedback is set to When I ask: ask your agent in a thread to send it, so you can approve what is sent."
      : "Agent feedback is set to When I ask: send a report only when the user asks for one.";
  }
}

export class FeedbackStorageError extends Schema.TaggedError<FeedbackStorageError>()(
  "FeedbackStorageError",
  { cause: Schema.Defect() },
) {
  override get message() {
    return "Could not save agent feedback.";
  }
}

/** The MCP client label `fidaryn feedback` signs in with, so its reports count as `cli`. */
export const FEEDBACK_CLI_CLIENT_LABEL = "fidaryn feedback cli";

/** Listed `fidaryn` command paths a report may name. A CLI test keeps this in step with binCli. */
export const FIDARYN_CLI_COMMANDS: ReadonlyArray<string> = [
  "fidaryn",
  "fidaryn help",
  "fidaryn serve",
  "fidaryn app",
  "fidaryn pair",
  "fidaryn auth",
  "fidaryn auth connect-device",
  "fidaryn auth connect-device approve",
  "fidaryn auth connect-device list",
  "fidaryn auth connect-device revoke",
  "fidaryn auth pairing",
  "fidaryn auth pairing create",
  "fidaryn auth pairing list",
  "fidaryn auth pairing revoke",
  "fidaryn auth session",
  "fidaryn auth session issue",
  "fidaryn auth session list",
  "fidaryn auth session revoke",
  "fidaryn environment",
  "fidaryn environment link",
  "fidaryn environment list",
  "fidaryn environment unlink",
  "fidaryn browser",
  "fidaryn browser setup",
  "fidaryn project",
  "fidaryn project add",
  "fidaryn project remove",
  "fidaryn project rename",
  "fidaryn thread",
  "fidaryn thread list",
  "fidaryn thread start",
  "fidaryn thread send",
  "fidaryn thread show",
  "fidaryn feedback",
  "fidaryn feedback list",
  "fidaryn workflow",
  "fidaryn workflow start",
  "fidaryn workflow list",
  "fidaryn workflow show",
  "fidaryn workflow resume",
  "fidaryn workflow cancel",
  "fidaryn workflow signal",
  "fidaryn workflow withdraw",
  "fidaryn workflow questions",
  "fidaryn workflow hooks",
  "fidaryn workflow store",
  "fidaryn workflow store list",
  "fidaryn workflow store set",
  "fidaryn workflow store delete",
  "fidaryn up",
  "fidaryn status",
  "fidaryn service",
  "fidaryn service install",
  "fidaryn service restart",
  "fidaryn service uninstall",
  "fidaryn service status",
  "fidaryn service protect",
  "fidaryn update",
  "fidaryn install",
  "fidaryn uninstall",
  "fidaryn theme",
  "fidaryn theme set",
  "fidaryn theme clear",
  "fidaryn theme show",
  "fidaryn trace",
  "fidaryn trace summary",
  "fidaryn doctor",
  "fidaryn policy",
  "fidaryn policy show",
  "fidaryn policy check",
  "fidaryn policy templates",
  "fidaryn policy settings",
  "fidaryn triage",
  "fidaryn connect",
  "fidaryn connect link",
  "fidaryn connect login",
  "fidaryn connect logout",
  "fidaryn connect publish",
  "fidaryn connect status",
  "fidaryn connect unlink",
];

export type FeedbackInput = typeof FeedbackInput.Type;
export type FeedbackReport = typeof FeedbackReport.Type;

export const FEEDBACK_SUBJECT_MESSAGE =
  "Set subject to the exact FIDARYN tool name, the fidaryn command, or `general`.";

// The shared resolver knows the presented tools; the prefix covers the rest, such as these.
// Codex also registers `fidaryn-code-direct` for FIDARYN tools it keeps out of Code Mode.
const FIDARYN_PREFIX =
  /^(?:mcp__fidaryn[-_]?code(?:[-_]direct)?__|fidaryn[-_]?code(?:[-_]direct)?[.:/])/iu;

/** The bare name of a registered FIDARYN tool however a provider prefixed it, else undefined. */
export const resolveFidarynToolName = (name: string, toolNames: ReadonlyArray<string>) => {
  const tool = resolveFidarynMcpToolId(name) ?? name.replace(FIDARYN_PREFIX, "");
  if (toolNames.includes(tool)) return tool;
  // OpenCode 2 prefixes tools with `fidaryn-code-<thread>_`, underscores and all: the longest name wins.
  if (!/^fidaryn-code-/iu.test(name)) return undefined;
  return toolNames
    .filter((candidate) => name.endsWith(`_${candidate}`))
    .toSorted((a, b) => b.length - a.length)[0];
};

/** The stored subject, or undefined when the value names no FIDARYN tool, `fidaryn` command, or `general`. */
export const resolveFeedbackSubject = (value: string, toolNames: ReadonlyArray<string>) => {
  const subject = value.trim();
  if (subject === "general" || FIDARYN_CLI_COMMANDS.includes(subject)) return subject;
  return resolveFidarynToolName(subject, toolNames);
};
