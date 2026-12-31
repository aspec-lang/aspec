import { BasePathTrait, HttpBodyTrait, HttpErrorTrait, HttpHeaderTrait, HttpPathTrait, HttpQueryTrait, HttpStatusTrait } from "./http-bindings.traits";
import { FilterableTrait, HttpExtensionsTrait } from "./http-extras.traits";
import { HttpTrait } from "./http.trait";

export * from "./http-bindings.traits";
export * from "./http.trait";
export * from "./http-extras.traits";

export const traits = [
  HttpTrait,
  HttpPathTrait,
  HttpQueryTrait,
  HttpHeaderTrait,
  HttpBodyTrait,
  HttpStatusTrait,
  HttpErrorTrait,
  BasePathTrait,
  HttpExtensionsTrait,
  FilterableTrait,
];
