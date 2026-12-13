import { assert, describe, it } from "@effect/vitest";
import * as Schema from "effect/Schema";

import {
  ForgejoCombinedStatus,
  ForgejoComment,
  ForgejoPullRequest,
  ForgejoReview,
  forgejoChangeRequest,
  forgejoCombinedChecksState,
  forgejoComment,
  forgejoReview,
} from "./forgejoPullRequestJson.ts";

const decodeForgejoComment = Schema.decodeSync(ForgejoComment);
const decodeForgejoPullRequest = Schema.decodeSync(ForgejoPullRequest);
const decodeForgejoReview = Schema.decodeSync(ForgejoReview);
const decodeForgejoCombinedStatus = Schema.decodeSync(ForgejoCombinedStatus);

describe("forgejoComment", () => {
  const createdAt = "2026-10-10T19:52:40Z";
  const comment = (updatedAt: string | null | undefined) =>
    forgejoComment(
      decodeForgejoComment({
        id: 29061,
        body: "Performance: five rounds complete",
        user: { login: "forgejo-actions" },
        created_at: createdAt,
        ...(updatedAt === undefined ? {} : { updated_at: updatedAt }),
      }),
    );

  it.each([undefined, null, createdAt, "2026-10-10T19:52:40.000Z"])(
    "reads no edit from an updated_at of %s",
    (updatedAt) => {
      const mapped = comment(updatedAt);
      assert.strictEqual(mapped.createdAt, "2026-10-10T19:52:40.000Z");
      assert.isUndefined(mapped.editedAt);
    },
  );

  it("reads a later updated_at as an edit, in UTC milliseconds", () => {
    const mapped = comment("2026-10-10T20:04:50Z");
    assert.strictEqual(mapped.id, "29061");
    assert.strictEqual(mapped.author?.login, "forgejo-actions");
    assert.strictEqual(mapped.editedAt, "2026-10-10T20:04:50.000Z");
  });
});

describe("forgejoChangeRequest", () => {
  const headBranch = (
    head: { ref: string; label?: string; repo: { full_name: string } | null },
    flow?: number,
  ) =>
    forgejoChangeRequest(
      decodeForgejoPullRequest({
        number: 7,
        title: "Merged feature",
        body: null,
        html_url: "https://forgejo.test/maria/project/pulls/7",
        user: null,
        state: "closed",
        merged: true,
        ...(flow === undefined ? {} : { flow }),
        head: { ...head, sha: "head" },
        base: { ref: "main", label: "main", sha: "base", repo: null },
        created_at: "2026-10-10T19:52:40Z",
        updated_at: "2026-10-12T00:00:00Z",
        closed_at: "2026-10-12T00:00:00Z",
        merged_at: "2026-10-12T00:00:00Z",
        labels: null,
      }),
    ).headBranch;

  it("reads a deleted head branch from its label", () => {
    const head = { ref: "refs/pull/7/head", label: "feature" };
    const repo = { full_name: "maria/project" };
    assert.strictEqual(headBranch({ ...head, repo }, 0), "feature");
    // A deleted fork leaves no repository to say whose `feature` that was.
    assert.strictEqual(headBranch({ ...head, repo: null }), "refs/pull/7/head");
    // An AGit label is a `user/topic` name, not a branch.
    assert.strictEqual(headBranch({ ...head, label: "alice/topic", repo }, 1), "refs/pull/7/head");
  });

  it("keeps the ref when the server sends no label", () => {
    assert.strictEqual(headBranch({ ref: "feature", repo: null }), "feature");
  });

  const changeRequest = (fields: {
    readonly title?: string;
    readonly state?: string;
    readonly draft?: boolean;
    readonly mergeable?: boolean;
  }) =>
    forgejoChangeRequest(
      decodeForgejoPullRequest({
        number: 8,
        title: fields.title ?? "Feature",
        body: null,
        html_url: "https://forgejo.test/maria/project/pulls/8",
        user: null,
        state: fields.state ?? "open",
        merged: false,
        ...(fields.draft === undefined ? {} : { draft: fields.draft }),
        ...(fields.mergeable === undefined ? {} : { mergeable: fields.mergeable }),
        head: { ref: "feature", sha: "head", repo: null },
        base: { ref: "main", sha: "base", repo: null },
        created_at: "2026-10-10T19:52:40Z",
        updated_at: "2026-10-12T00:00:00Z",
        closed_at: null,
        merged_at: null,
        labels: null,
      }),
    );

  it.each([
    [{ mergeable: true }, "mergeable"],
    [{ mergeable: false }, "conflicting"],
    // Forgejo reports no conflict for drafts and WIP-titled pull requests.
    [{ mergeable: false, draft: true }, "unknown"],
    [{ mergeable: false, title: "WIP: Feature" }, "unknown"],
    [{ mergeable: false, title: "[WIP] Feature" }, "unknown"],
    // A closed pull request's mergeability says nothing about the branch.
    [{ mergeable: false, state: "closed" }, "unknown"],
    [{}, "unknown"],
  ] as const)("reads %o as %s mergeability", (fields, mergeability) => {
    assert.strictEqual(changeRequest(fields).mergeability, mergeability);
  });
});

describe("forgejoReview", () => {
  it.each([
    ["REQUEST_CHANGES", false, "CHANGES_REQUESTED"],
    ["REQUEST_CHANGES", true, "DISMISSED"],
    ["APPROVED", true, "DISMISSED"],
  ])("reads %s with dismissed %s as %s", (state, dismissed, reviewState) => {
    const mapped = forgejoReview(
      decodeForgejoReview({
        id: 8,
        body: "",
        user: { login: "maria" },
        state,
        dismissed,
        submitted_at: "2026-10-10T19:52:40Z",
        comments_count: 0,
      }),
    );
    assert.strictEqual(mapped.reviewState, reviewState);
  });
});

describe("forgejoCombinedChecksState", () => {
  const combined = (fields: {
    readonly state: string;
    readonly total_count?: number;
    readonly statuses?: ReadonlyArray<{ context: string; status: string }>;
  }) =>
    decodeForgejoCombinedStatus({
      state: fields.state,
      ...(fields.total_count === undefined ? {} : { total_count: fields.total_count }),
      ...(fields.statuses === undefined
        ? {}
        : {
            statuses: fields.statuses.map((status) => ({
              ...status,
              description: null,
              target_url: null,
              updated_at: "2026-10-12T00:00:00Z",
            })),
          }),
    });

  it.each([
    [
      { state: "success", total_count: 1, statuses: [{ context: "ci", status: "success" }] },
      "passing",
    ],
    [{ state: "failure", total_count: 1 }, "failing"],
    [{ state: "error", total_count: 1 }, "failing"],
    [{ state: "pending", total_count: 1 }, "pending"],
    // Gitea reports an empty status list as pending; an empty list is no checks.
    [{ state: "pending", total_count: 0, statuses: [] }, null],
    // A page holding fewer statuses than the commit has cannot call the rest passing.
    [
      { state: "success", total_count: 2, statuses: [{ context: "ci", status: "success" }] },
      "pending",
    ],
    [{ state: "unknown", total_count: 1 }, null],
  ] as const)("reads %o as %s", (fields, expected) => {
    assert.strictEqual(forgejoCombinedChecksState(combined(fields)), expected);
  });
});
