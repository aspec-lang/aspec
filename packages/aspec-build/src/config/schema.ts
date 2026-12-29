export interface AspecBuildConfig {
  readonly edition: string;
  readonly sources: readonly string[];
  readonly dependencies: readonly string[];
  readonly plugins: Readonly<Record<string, Record<string, unknown>>>;
}
