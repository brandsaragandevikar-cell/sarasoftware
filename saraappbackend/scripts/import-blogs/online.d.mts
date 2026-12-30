import type { Services } from './store.mjs';
export function onlineServices(api: string, login: { email: string; password: string }, options?: { fetch?: typeof fetch; pause?: number }): Promise<Services>;
