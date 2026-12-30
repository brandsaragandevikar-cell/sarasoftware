/**
 * The two services that storeArticles needs, through the CMS addresses of a running server. For the live system, whose
 * database and photo storage cannot be reached from this computer.
 */
export async function onlineServices(api, login, { fetch = globalThis.fetch, pause = 3000 } = {}) {
  let token;
  const signIn = async () => {
    const res = await fetch(`${api}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(login), signal: AbortSignal.timeout(90_000) });
    const body = await res.json().catch(() => ({}));
    token = (body.data ?? body).access_token;
    if (!res.ok || !token) throw new Error(`Login: ${body.message ?? res.status}`);
  };

  /** `body` is a function: a form can be sent only once. A login that ended is renewed. */
  const send = async (path, { method = 'GET', headers = {}, body } = {}, renewed = false) => {
    const res = await fetch(`${api}/admin/website/${path}`, { method, headers: { ...headers, Authorization: `Bearer ${token}` }, body: body?.(), signal: AbortSignal.timeout(90_000) });
    if (res.status === 401 && !renewed) {
      await signIn();
      return send(path, { method, headers, body }, true);
    }
    const answer = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(`${path}: ${res.status} ${[answer.message].flat().join(', ')}`), { status: res.status });
    return answer.data ?? answer;
  };

  /** A photo may be sent again: the server saves the same photo only once. */
  const sendPhoto = async (file, tries = 3) => {
    const body = () => {
      const form = new FormData();
      form.append('file', new Blob([file.buffer], { type: file.mimetype }), file.originalname);
      return form;
    };
    try {
      return await send('upload-image', { method: 'POST', body });
    } catch (err) {
      if (tries === 1 || (err.status && err.status < 500)) throw err;
      await new Promise((done) => setTimeout(done, pause));
      return sendPhoto(file, tries - 1);
    }
  };

  await signIn();
  // One photo after the other: the live server has little memory
  let last = Promise.resolve();
  return {
    content: {
      list: (resource) => send(resource),
      create: (resource, item) => send(resource, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: () => JSON.stringify(item) }),
    },
    media: {
      saveImage: (file) => {
        const mine = last.then(() => sendPhoto(file));
        last = mine.catch(() => {});
        return mine;
      },
    },
  };
}
