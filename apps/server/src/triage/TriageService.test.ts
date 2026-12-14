import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, it } from "@effect/vitest";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";

import * as ServerConfig from "../config.ts";
import * as TriageService from "./TriageService.ts";

const TestLayer = ServerConfig.layerTest(process.cwd(), { prefix: "fidaryn-triage-service-" }).pipe(
  Layer.provideMerge(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer)),
);

it.effect("starts triage from local files only, without cloning or contacting upstream", () =>
  Effect.gen(function* () {
    const triage = yield* Layer.build(TriageService.layer).pipe(
      Effect.map(Context.get(TriageService.TriageService)),
    );
    const { prompt } = yield* triage.prepare({ client: {} });
    assert.include(prompt, "triage-playbook.md");

    const fs = yield* FileSystem.FileSystem;
    const config = yield* ServerConfig.ServerConfig;
    const sessions = `${config.stateDir}/triage`;
    const [session] = yield* fs.readDirectory(sessions);
    const context = yield* fs.readFileString(`${sessions}/${session}/context.md`);
    assert.notInclude(context, "github.com");
    assert.notInclude(context, "## Source");
    assert.isFalse(yield* fs.exists(`${config.baseDir}/source`));
  }).pipe(Effect.provide(TestLayer)),
);
