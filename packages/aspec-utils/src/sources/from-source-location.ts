import type { SourceLocation } from "./location";

export interface FromSourceLocation{
    get source(): SourceLocation;
}