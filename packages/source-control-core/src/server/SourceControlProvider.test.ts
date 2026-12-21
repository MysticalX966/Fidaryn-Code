import { assert, it } from "@effect/vitest";

import {
  repositoryPathFromRemoteUrl,
  transportSafeSourceControlErrorValue,
} from "./SourceControlProvider.ts";

it("removes URL credentials, query parameters, and fragments from error transport values", () => {
  assert.strictEqual(
    transportSafeSourceControlErrorValue(
      "https://user:secret@example.test/org/repo/pull/42?token=secret#discussion",
    ),
    "https://example.test/org/repo/pull/42",
  );
});

it.each([
  ["git@github.com:Acme/widgets.git", "Acme/widgets"],
  ["github.com:Acme/widgets.git", "Acme/widgets"],
  ["gitlab.com:Acme/platform/widgets", "Acme/platform/widgets"],
  ["https://github.com/Acme/widgets.git", "Acme/widgets"],
  ["https://github.com/Acme/widgets.git?view=compact", "Acme/widgets"],
  ["https://github.com/Acme/widgets.git#section", "Acme/widgets"],
  ["C:/repos/widgets", null],
])("reads the repository path of %s", (remoteUrl, expected) => {
  assert.strictEqual(repositoryPathFromRemoteUrl(remoteUrl), expected);
});
