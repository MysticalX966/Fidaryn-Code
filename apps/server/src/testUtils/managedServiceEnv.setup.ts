import { SERVICE_LAUNCHER_CONTEXT_ENV } from "../cloud/serviceProtocol.ts";

// Agents inside a managed FIDARYN service inherit its home and launcher context; CI has neither.
for (const name of ["FIDARYN_HOME", "FIDARYN_BOOT_SERVICE_UNIT", SERVICE_LAUNCHER_CONTEXT_ENV]) {
  delete process.env[name];
}
