import { Prelude, RequiredTrait } from "@aspec-lang/aspec-model";
import type { HttpBodyMode, HttpNamedParameter, HttpOperationBinding } from "@aspec-lang/plugin-http";
import type { OpenApiSchemaMapper } from "../schema";
import { mapOperationSecurity } from "../security";
import { AspecValidationError } from "@aspec-lang/aspec-utils";
import { applyComposition, applyExtensions, collectExpandAliases } from "../composition";
import { mapFilterGroups } from "./filter.mapper";

function resolveBodyContentType(body: HttpBodyMode, headers: readonly HttpNamedParameter[]): string {
  if (body.kind === "member") {
    const mediaNode = body.member.getTrait(Prelude.id("mediaType"))?.toNode();
    if (mediaNode?.isStringNode()) {
      return mediaNode.value;
    }
    const contentTypeHeader = headers.find((h) => h.wireName.toLowerCase() === "content-type");
    const defaultNode = contentTypeHeader?.member.getTrait(Prelude.id("default"))?.toNode();
    if (defaultNode?.isStringNode()) {
      return defaultNode.value;
    }
  }
  return "application/json";
}

function buildMediaContent(
  body: HttpBodyMode,
  schemaMapper: OpenApiSchemaMapper,
  headers: readonly HttpNamedParameter[] = [],
): Record<string, unknown> | undefined {
  if (body.kind === "none") return undefined;

  if (body.kind === "structure") {
    return {
      "application/json": {
        schema: schemaMapper.refOrInline(body.structure),
      },
    };
  }

  if (body.kind === "member") {
    const contentType = resolveBodyContentType(body, headers);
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

  const groups = mapFilterGroups(binding, schemaMapper);
  const bodyless = ["get", "head", "delete"].includes(binding.method);

  if (groups && bodyless) {
    for (const [name, schema] of Object.entries(groups)) {
      parameters.push({ name, in: "query", required: "required" in schema, style: "deepObject", explode: true, schema });
    }
  }

  const expand = binding.method === "get" ? collectExpandAliases(operation.output?.target) : [];
  if (expand.length > 0) {
    if (parameters.some((p) => p.in === "query" && p.name === "expand")) {
      throw new AspecValidationError(`"${operation.id.toString()}" already has an "expand" query parameter.`, {
        code: "EXPAND_PARAMETER_CONFLICT",
        location: operation.source,
      });
    }
    parameters.push({
      name: "expand",
      in: "query",
      required: false,
      style: "form",
      explode: false,
      schema: { type: "array", items: { type: "string", enum: expand } },
    });
  }

  let requestContent = buildMediaContent(binding.inputBody, schemaMapper, binding.headerParams);
  let bodyRequired =
    binding.inputBody.kind === "member"
      ? binding.inputBody.member.hasTrait(RequiredTrait)
      : binding.inputBody.kind === "fields" && binding.inputBody.members.some((m) => m.hasTrait(RequiredTrait));

  if (groups && !bodyless) {
    const base = schemaMapper.buildObjectFromMembers(binding.inputBody.kind === "fields" ? binding.inputBody.members : []);
    const properties = { ...(base.properties as Record<string, unknown>), ...groups };
    requestContent = { "application/json": { schema: { ...base, properties, additionalProperties: false } } };
    bodyRequired ||= "required" in groups.filter;
  }

  const requestBody = requestContent ? { required: bodyRequired, content: requestContent } : undefined;

  const responseHeaders: Record<string, unknown> = {};
  for (const outH of binding.outputHeaders) {
    if (outH.wireName.toLowerCase() === "content-type") continue;
    responseHeaders[outH.wireName] = {
      schema: schemaMapper.mapMember(outH.member),
    };
  }

  const responseContent = buildMediaContent(binding.outputBody, schemaMapper, binding.outputHeaders);
  const responses: Record<string, unknown> = {
    [String(binding.successCode)]: {
      description: `Success (${binding.successCode})`,
      ...(Object.keys(responseHeaders).length > 0 ? { headers: responseHeaders } : {}),
      ...(responseContent ? { content: responseContent } : {}),
    },
  };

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

  applyComposition(operation, opObj);
  applyExtensions(operation, opObj);

  return opObj;
}
