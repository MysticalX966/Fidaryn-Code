import { expect } from "e2e";

import { test, WEB } from "./fidaryn.ts";

test(
  "A seeded thread opens by its link and shows its history",
  WEB,
  async ({ fidaryn, app, screen }) => {
    const project = await fidaryn.project("demo");
    const thread = await fidaryn.thread({
      project,
      title: "Earlier work",
      messages: ["first", "second"],
    });
    await fidaryn.open(thread);

    await expect(screen.getByText("second fixture turn complete", { exact: false })).toBeVisible();
    await app.screenshot("thread");
  },
);
