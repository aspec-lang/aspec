import { BasePathTrait, HttpBodyTrait, HttpErrorTrait, HttpHeaderTrait, HttpPathTrait, HttpQueryTrait, HttpStatusTrait } from "./http-bindings.traits";
import { HttpTrait } from "./http.trait";

export * from "./http-bindings.traits";
export * from "./http.trait";

export const traits = [HttpTrait, HttpPathTrait, HttpQueryTrait, HttpHeaderTrait, HttpBodyTrait, HttpStatusTrait, HttpErrorTrait, BasePathTrait];
