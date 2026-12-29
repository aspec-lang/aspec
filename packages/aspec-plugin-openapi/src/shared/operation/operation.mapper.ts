import { Prelude, RequiredTrait } from "@aspec-lang/aspec-model";
import type { HttpBodyMode, HttpOperationBinding } from "@aspec-lang/plugin-http";
import type { OpenApiSchemaMapper } from "../schema";
import { mapOperationSecurity } from "../security";

function buildMediaContent(body: HttpBodyMode, schemaMapper: OpenApiSchemaMapper): Record<string, unknown> | undefined {
  if (body.kind === "none") return undefined;

  if (body.kind === "structure") {
    return {
      "application/json": {
        schema: schemaMapper.refOrInline(body.structure),
      },
    };
  }

  if (body.kind === "member") {
    const mediaNode = body.member.getTrait(Prelude.id("mediaType"))?.toNode();
    const contentType = mediaNode?.isStringNode() ? mediaNode.value : "application/json";
    return {
      [contentType]: {
        schema: schemaMapper.mapMember(body.member),
      },
    };
  }

  return {
    "application/json": {
      schema: schemaMapper.buildObjectFromMembers(body.members),
    },
  };
}

export function mapHttpOperationToOpenApi(
  binding: HttpOperationBinding,
  schemaMapper: OpenApiSchemaMapper,
  knownSecuritySchemes: readonly string[],
): Record<string, unknown> {
  const { operation } = binding;
  const parameters: Record<string, unknown>[] = [];

  for (const p of binding.pathParams) {
    parameters.push({
      name: p.wireName,
      in: "path",
      required: true,
      schema: schemaMapper.mapMember(p.member),
    });
  }

  for (const q of binding.queryParams) {
    parameters.push({
      name: q.wireName,
      in: "query",
      required: q.member.hasTrait(RequiredTrait),
      schema: schemaMapper.mapMember(q.member),
    });
  }

  for (const h of binding.headerParams) {
    parameters.push({
      name: h.wireName,
      in: "header",
      required: h.member.hasTrait(RequiredTrait),
      schema: schemaMapper.mapMember(h.member),
    });
  }

  // Corps de la requête
  const requestContent = buildMediaContent(binding.inputBody, schemaMapper);
  const requestBody = requestContent
    ? {
        required:
          binding.inputBody.kind === "member"
            ? binding.inputBody.member.hasTrait(RequiredTrait)
            : binding.inputBody.kind === "fields" && binding.inputBody.members.some((m) => m.hasTrait(RequiredTrait)),
        content: requestContent,
      }
    : undefined;

  // Réponse nominale
  const responseHeaders: Record<string, unknown> = {};
  for (const outH of binding.outputHeaders) {
    responseHeaders[outH.wireName] = {
      schema: schemaMapper.mapMember(outH.member),
    };
  }

  const responseContent = buildMediaContent(binding.outputBody, schemaMapper);
  const responses: Record<string, unknown> = {
    [String(binding.successCode)]: {
      description: `Success (${binding.successCode})`,
      ...(Object.keys(responseHeaders).length > 0 ? { headers: responseHeaders } : {}),
      ...(responseContent ? { content: responseContent } : {}),
    },
  };

  // Réponses d'erreur (`@error` + `@httpError`)
  for (const errBinding of binding.errors) {
    const errSchema = schemaMapper.refOrInline(errBinding.errorShape);
    const docNode = errBinding.errorShape.getTrait(Prelude.id("documentation"))?.toNode();
    responses[String(errBinding.statusCode)] = {
      description: docNode?.isStringNode() ? docNode.value : errBinding.code,
      content: {
        "application/json": {
          schema: errSchema,
        },
      },
    };
  }

  const opObj: Record<string, unknown> = {
    operationId: operation.id.name,
    ...(parameters.length > 0 ? { parameters } : {}),
    ...(requestBody ? { requestBody } : {}),
    responses,
  };

  const titleNode = operation.getTrait(Prelude.id("title"))?.toNode();
  if (titleNode?.isStringNode()) opObj.summary = titleNode.value;

  const docNode = operation.getTrait(Prelude.id("documentation"))?.toNode();
  if (docNode?.isStringNode()) opObj.description = docNode.value;

  const tagsNode = operation.getTrait(Prelude.id("tags"))?.toNode();
  if (tagsNode?.isArrayNode()) {
    opObj.tags = tagsNode.elements.filter((e) => e.isStringNode()).map((e) => e.value);
  }

  if (operation.hasTrait(Prelude.id("deprecated"))) {
    opObj.deprecated = true;
  }

  const security = mapOperationSecurity(operation, knownSecuritySchemes);
  if (security !== undefined) {
    opObj.security = security;
  }

  return opObj;
}
