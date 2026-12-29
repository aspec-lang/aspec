import { Prelude, type OperationShape, type ServiceShape } from "@aspec-lang/aspec-model";

export interface OpenApiSecurityResult {
  readonly securitySchemes: Record<string, Record<string, unknown>>;
  readonly defaultSecurity: readonly Record<string, string[]>[];
}

function extractAuthRequirement(
  authNode: ReturnType<NonNullable<ReturnType<ServiceShape["getTrait"]>>["toNode"]> | undefined,
  knownSchemes: readonly string[],
): Record<string, string[]>[] | undefined {
  if (!authNode || !authNode.isObjectNode()) return undefined;

  const schemesNode = authNode.getMember("schemes");
  const scopesNode = authNode.getMember("scopes");

  const schemes = schemesNode?.isArrayNode() ? schemesNode.elements.filter((e) => e.isStringNode()).map((e) => e.value) : knownSchemes;

  const scopes = scopesNode?.isArrayNode() ? scopesNode.elements.filter((e) => e.isStringNode()).map((e) => e.value) : [];

  return schemes.map((scheme) => ({ [scheme]: scopes }));
}

export function mapServiceSecurity(service: ServiceShape): OpenApiSecurityResult {
  const securitySchemes: Record<string, Record<string, unknown>> = {};

  // Indexer les emplacements `@httpApiKeys` par nom de schéma
  const apiKeyLocations = new Map<string, { location: string; parameter: string }>();
  const apiKeysNode = service.getTrait("aspec.http#httpApiKeys")?.toNode();
  if (apiKeysNode?.isArrayNode()) {
    for (const el of apiKeysNode.elements) {
      if (!el.isObjectNode()) continue;
      const scheme = el.getMember("scheme");
      const location = el.getMember("location");
      const parameter = el.getMember("parameter");
      if (scheme?.isStringNode() && location?.isStringNode() && parameter?.isStringNode()) {
        apiKeyLocations.set(scheme.value, { location: location.value, parameter: parameter.value });
      }
    }
  }

  // Construire `components.securitySchemes` depuis `@authSchemes`
  const schemesNode = service.getTrait(Prelude.id("authSchemes"))?.toNode();
  if (schemesNode?.isArrayNode()) {
    for (const el of schemesNode.elements) {
      if (!el.isObjectNode()) continue;
      const nameNode = el.getMember("name");
      const typeNode = el.getMember("type");
      if (!nameNode?.isStringNode() || !typeNode?.isStringNode()) continue;

      const name = nameNode.value;
      switch (typeNode.value) {
        case "bearer":
          securitySchemes[name] = { type: "http", scheme: "bearer" };
          break;
        case "basic":
          securitySchemes[name] = { type: "http", scheme: "basic" };
          break;
        case "apiKey": {
          const binding = apiKeyLocations.get(name);
          securitySchemes[name] = {
            type: "apiKey",
            in: binding?.location ?? "header",
            name: binding?.parameter ?? "X-API-Key",
          };
          break;
        }
        case "oauth2":
          securitySchemes[name] = { type: "oauth2", flows: {} };
          break;
        case "oidc":
          securitySchemes[name] = { type: "openIdConnect", openIdConnectUrl: "" };
          break;
        case "mutualTls":
          securitySchemes[name] = { type: "mutualTLS" };
          break;
      }
    }
  }

  const knownSchemeNames = Object.keys(securitySchemes);
  const serviceAuthNode = service.getTrait(Prelude.id("auth"))?.toNode();
  const defaultSecurity = extractAuthRequirement(serviceAuthNode, knownSchemeNames) ?? [];

  return { securitySchemes, defaultSecurity };
}

export function mapOperationSecurity(operation: OperationShape, knownSchemes: readonly string[]): Record<string, string[]>[] | undefined {
  if (operation.hasTrait(Prelude.id("public"))) {
    return [];
  }

  const opAuthNode = operation.getTrait(Prelude.id("auth"))?.toNode();
  return extractAuthRequirement(opAuthNode, knownSchemes);
}
