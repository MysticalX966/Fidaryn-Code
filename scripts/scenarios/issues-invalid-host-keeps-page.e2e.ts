import { expect } from "e2e";

import { test, WEB } from "./fidaryn.ts";

test(
  "An invalid host filter keeps the Issues page open",
  WEB,
  async ({ fidaryn, app, browser }) => {
    await fidaryn.project("demo");
    await fidaryn.open("/issues?host=true");

    await app.screenshot("issues-invalid-host");
    await expect(browser.locator("h1")).toHaveText("Issues");
  },
);
