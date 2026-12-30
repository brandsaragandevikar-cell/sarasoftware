import { describe, expect, it } from 'vitest';
import { onlineServices } from './online.mjs';

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Plays the live server. `answers` gives other answers for the first calls of an address. */
function fakeServer(answers: Record<string, Response[]> = {}) {
  const calls: { path: string; method: string; auth: string | null; body: any }[] = [];
  let logins = 0;
  let open = 0;
  let mostOpen = 0;
  const fetch = async (url: string, init: any = {}) => {
    const path = `${init.method ?? 'GET'} ${new URL(url).pathname}`;
    calls.push({ path, method: init.method ?? 'GET', auth: init.headers?.Authorization ?? null, body: init.body });
    mostOpen = Math.max(mostOpen, ++open);
    await new Promise((r) => setTimeout(r, 1));
    open -= 1;
    const other = answers[path]?.shift();
    if (other) return other;
    if (path.endsWith('/auth/login')) return reply(200, { success: true, data: { access_token: `t${++logins}`, user: {} } });
    if (path.endsWith('/upload-image')) return reply(201, { success: true, data: { url: '/uploads/website/a.webp', width: 10, height: 20 } });
    if (path.startsWith('GET')) return reply(200, { success: true, data: [{ id: '1', slug: 'one' }] });
    return reply(201, { success: true, data: { id: 'new', removed: [] } });
  };
  return { fetch, calls, mostOpen: () => mostOpen };
}
const login = { email: 'staff@example.com', password: 'not-a-real-one' };
const file = { buffer: Buffer.from('photo'), originalname: 'a.webp', mimetype: 'image/webp' };
const start = (server: ReturnType<typeof fakeServer>) => onlineServices('https://server.example/api', login, { fetch: server.fetch as any, pause: 0 });

describe('import through the CMS of a running server', () => {
  it('logs in once, and reads and stores with that login', async () => {
    const server = fakeServer();
    const { content, media } = await start(server);
    expect(await content.list('blog')).toEqual([{ id: '1', slug: 'one' }]);
    expect(await content.create('blog', { slug: 'two' })).toEqual({ id: 'new', removed: [] });
    expect(await media.saveImage(file)).toEqual({ url: '/uploads/website/a.webp', width: 10, height: 20 });
    expect(server.calls.map((c) => c.path)).toEqual(['POST /api/auth/login', 'GET /api/admin/website/blog', 'POST /api/admin/website/blog', 'POST /api/admin/website/upload-image']);
    expect(server.calls.slice(1).every((c) => c.auth === 'Bearer t1')).toBe(true);
    expect(JSON.parse(server.calls[2].body)).toEqual({ slug: 'two' });
    expect(server.calls[3].body.get('file').name).toBe('a.webp');
  });

  it('says it plainly when the login is wrong', async () => {
    await expect(start(fakeServer({ 'POST /api/auth/login': [reply(401, { message: 'Invalid credentials' })] }))).rejects.toThrow('Invalid credentials');
  });

  it('logs in again when the login ends in the middle', async () => {
    const server = fakeServer({ 'POST /api/admin/website/blog': [reply(401, { message: 'Unauthorized' })] });
    const { content } = await start(server);
    await content.create('blog', { slug: 'two' });
    expect(server.calls.at(-1)).toMatchObject({ path: 'POST /api/admin/website/blog', auth: 'Bearer t2' });
  });

  it('sends photos one at a time, and once more when the server was busy', async () => {
    const server = fakeServer({ 'POST /api/admin/website/upload-image': [reply(502, {})] });
    const { media } = await start(server);
    await Promise.all([1, 2, 3, 4].map(() => media.saveImage(file)));
    expect(server.mostOpen()).toBe(1);
    expect(server.calls.filter((c) => c.path.endsWith('upload-image'))).toHaveLength(5);
  });

  it('never sends an article twice by itself: a second one could be stored', async () => {
    const server = fakeServer({ 'POST /api/admin/website/blog': [reply(502, { message: 'Bad gateway' })] });
    const { content } = await start(server);
    await expect(content.create('blog', { slug: 'two' })).rejects.toThrow('502');
    expect(server.calls.filter((c) => c.path === 'POST /api/admin/website/blog')).toHaveLength(1);
  });
});
