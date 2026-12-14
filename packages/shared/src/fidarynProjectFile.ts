import * as Exit from "effect/Exit";
import * as Schema from "effect/Schema";

import { FidarynProjectFile } from "@fidaryn/contracts";

import { fromLenientJson } from "./schemaJson.ts";

export const FidarynProjectFileFromJson = fromLenientJson(FidarynProjectFile);

const decodeFidarynProjectFile = Schema.decodeExit(FidarynProjectFileFromJson);

export function parseFidarynProjectFile(contents: string): FidarynProjectFile | null {
  const decoded = decodeFidarynProjectFile(contents);
  return Exit.isSuccess(decoded) ? decoded.value : null;
}
