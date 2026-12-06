export const DEFAULT_STUDIO_PORT: number;

export interface NormalizedRenderDatabaseUrl {
  readonly connectionUrl: string;
  readonly host: string;
  readonly database: string;
  readonly sslAdded: boolean;
}

export interface ParsedStudioCliArgs {
  readonly help: boolean;
  readonly port: number;
  readonly studioArgs: string[];
}

export interface ResolvedPrismaPaths {
  readonly prismaCliPath: string;
  readonly schemaPath: string;
}

export function stripSurroundingQuotes(value: string): string;
export function extractUrlCandidate(rawInput: string): string;
export function normalizeRenderDatabaseUrl(rawInput: string): NormalizedRenderDatabaseUrl;
export function maskDatabaseUrl(databaseUrl: string): string;
export function parsePort(rawPort: string): number;
export function parseStudioCliArgs(argv: string[]): ParsedStudioCliArgs;
export function resolvePrismaPaths(backendDir: string): ResolvedPrismaPaths;
