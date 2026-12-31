import { NamingConvention } from "@aspec-lang/aspec-codegen";
import { FieldTrait, type MemberShape, type OperationShape } from "@aspec-lang/aspec-model";
import { AspecValidationError } from "@aspec-lang/aspec-utils";
import { HttpBindingResolver } from "@aspec-lang/plugin-http";

const protoName = (member: MemberShape) => member.getTrait(FieldTrait)?.name ?? NamingConvention.toSnakeCase(member.memberName);

export function googleApiHttpOption(operation: OperationShape, basePath: string): string | undefined {
  const binding = HttpBindingResolver.resolveOperation(operation, basePath);
  if (!binding) return undefined;

  const fail = (reason: string): never => {
    throw new AspecValidationError(`Operation "${operation.id.toString()}" cannot use google.api.http: ${reason}.`, {
      code: "UNSUPPORTED_GOOGLE_API_HTTP",
      location: operation.source,
    });
  };

  if (binding.headerParams.length || binding.outputHeaders.length) fail("headers are not supported");
  if (binding.outputStatusMember) fail("@httpStatus is not supported");
  if (binding.filterParams.length) fail("@filterable is not supported yet");
  if (binding.queryParams.some((q) => q.wireName !== q.member.memberName)) fail("renamed query parameters are not supported");
  if (binding.inputBody.kind === "fields" && binding.queryParams.length) fail("@httpQuery cannot be mixed with body fields");

  const path = binding.pathParams.reduce((result, p) => result.replace(`{${p.wireName}}`, `{${protoName(p.member)}}`), binding.fullPath);
  const parts = [
    ["get", "put", "post", "delete", "patch"].includes(binding.method)
      ? `${binding.method}: "${path}"`
      : `custom: { kind: "${binding.method.toUpperCase()}" path: "${path}" }`,
  ];

  const { inputBody, outputBody } = binding;
  if (inputBody.kind === "member") parts.push(`body: "${protoName(inputBody.member)}"`);
  else if (inputBody.kind !== "none") parts.push(`body: "*"`);
  if (outputBody.kind === "member") parts.push(`response_body: "${protoName(outputBody.member)}"`);

  return `(google.api.http) = { ${parts.join(" ")} }`;
}
