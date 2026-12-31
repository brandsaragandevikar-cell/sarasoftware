type Settings = Record<string, string>;

export const DB: { container: string; image: string; port: number; user: string; password: string; name: string };
export const LOCAL_URL: string;
export function sourceSettings(rawUrl: string): Settings;
export function backupName(now?: Date): string;
export function localSettings(key?: string): { server: Settings; cms: Settings; website: Settings };
export function startDatabase(): Promise<void>;
export function databaseExists(name: string): boolean;
export function saveBackup(settings: Settings): string;
export function loadBackup(file: string): void;
export function withoutRenderSettings(tables: string): string;
