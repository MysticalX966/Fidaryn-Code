import {
  FIDARYN_PROJECT_FILE_NAME,
  type EnvironmentId,
  type ProjectReadFileResult,
  type FidarynProjectFile,
} from "@fidaryn/contracts";
import { parseFidarynProjectFile } from "@fidaryn/shared/fidarynProjectFile";
import { executeAtomQuery } from "@fidaryn/client-runtime/state/runtime";
import { AsyncResult } from "effect/reactivity";

import {
  getProjectFileQueryAtom,
  resolveProjectFileQueryData,
} from "~/components/files/projectFilesQueryState";
import { appAtomRegistry } from "~/rpc/atomRegistry";

function toFidarynProjectFile(
  environmentId: EnvironmentId,
  workspaceRoot: string,
  result: ProjectReadFileResult | null,
): FidarynProjectFile | null {
  const data = resolveProjectFileQueryData(
    environmentId,
    workspaceRoot,
    FIDARYN_PROJECT_FILE_NAME,
    result,
  );
  if (data === null || data.exists === false || data.truncated) return null;
  return parseFidarynProjectFile(data.contents);
}

export async function readFidarynProjectFile(
  environmentId: EnvironmentId,
  workspaceRoot: string,
): Promise<FidarynProjectFile | null> {
  const result = await executeAtomQuery(
    appAtomRegistry,
    getProjectFileQueryAtom(environmentId, workspaceRoot, FIDARYN_PROJECT_FILE_NAME),
    { reportDefect: false, reportFailure: false },
  );
  return toFidarynProjectFile(
    environmentId,
    workspaceRoot,
    result._tag === "Success" ? result.value : null,
  );
}

/** The project's fidaryn.json from an earlier read, or `undefined` when none has loaded yet. */
export function peekFidarynProjectFile(
  environmentId: EnvironmentId,
  workspaceRoot: string,
): FidarynProjectFile | null | undefined {
  const result = appAtomRegistry.get(
    getProjectFileQueryAtom(environmentId, workspaceRoot, FIDARYN_PROJECT_FILE_NAME),
  );
  return AsyncResult.isSuccess(result)
    ? toFidarynProjectFile(environmentId, workspaceRoot, result.value)
    : undefined;
}
