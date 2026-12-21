import { makeSecretProviderDefinitionRegistry } from "@fidaryn/secret-provider-core/shared/definition";
import * as OnePassword from "@fidaryn/secret-provider-onepassword/shared/definition";

export const builtInSecretProviderDefinitions = makeSecretProviderDefinitionRegistry([
  OnePassword.definition,
]);
