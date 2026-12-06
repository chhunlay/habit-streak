import { describe, expect, it } from 'vitest';
import { createAppsScriptBackend, isScriptUrl } from '../src/sync/appsScript';
import type { SyncRequest } from '../src/sync/types';

const URL = 'https://script.google.com/macros/s/AKfy-x_1/exec';
const req: SyncRequest = { key: 'k', cursor: 0, habits: [], checkins: [] };

function fakeFetch(respond: () => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return respond();
  }) as unknown as typeof fetch;
  return { fn, calls };
}

describe('isScriptUrl', () => {
  it('accepts the Web app /exec link, with or without spaces around it', () => {
    expect(isScriptUrl(URL)).toBe(true);
    expect(isScriptUrl(`  ${URL} `)).toBe(true);
    expect(isScriptUrl('https://script.google.com/a/macros/example.com/s/AKfy/exec')).toBe(true);
  });

  it('refuses the test /dev link, the editor link and plain http', () => {
    expect(isScriptUrl('https://script.google.com/macros/s/AKfy-x_1/dev')).toBe(false);
    expect(isScriptUrl('https://script.google.com/home/projects/abc/edit')).toBe(false);
    expect(isScriptUrl('http://script.google.com/macros/s/AKfy-x_1/exec')).toBe(false);
  });
});

describe('createAppsScriptBackend', () => {
  it('POSTs the request as plain text so the browser skips the CORS preflight', async () => {
    const f = fakeFetch(() => Response.json({ ok: true, cursor: 0, habits: [], checkins: [] }));
    await createAppsScriptBackend(URL, f.fn).sync(req);

    expect(f.calls[0].url).toBe(URL);
    expect(f.calls[0].init.method).toBe('POST');
    expect(f.calls[0].init.body).toBe(JSON.stringify(req));
    expect(new Headers(f.calls[0].init.headers).get('Content-Type')).toBe('text/plain;charset=utf-8');
  });

  it('returns a successful answer as it is', async () => {
    const answer = { ok: true, cursor: 9, habits: [], checkins: [] };
    const f = fakeFetch(() => Response.json(answer));
    expect(await createAppsScriptBackend(URL, f.fn).sync(req)).toEqual(answer);
  });

  it('passes on the script’s own error', async () => {
    const f = fakeFetch(() => Response.json({ ok: false, error: 'bad-key' }));
    expect(await createAppsScriptBackend(URL, f.fn).sync(req)).toEqual({ ok: false, error: 'bad-key' });
  });

  it('reports offline when the device has no internet', async () => {
    const f = fakeFetch(() => Promise.reject(new TypeError('Failed to fetch')));
    const backend = createAppsScriptBackend(URL, f.fn, () => false);
    expect(await backend.sync(req)).toEqual({ ok: false, error: 'offline' });
  });

  it('reports an unreachable script when online but the request fails (wrong access setting, deleted deployment)', async () => {
    const f = fakeFetch(() => Promise.reject(new TypeError('Failed to fetch')));
    const backend = createAppsScriptBackend(URL, f.fn, () => true);
    expect(await backend.sync(req)).toEqual({ ok: false, error: 'unreachable' });
  });

  it('treats JSON that is not a sync answer as a wrong link', async () => {
    for (const body of [null, { ok: true }, { ok: true, cursor: 1, habits: [] }, { ok: false }, { hello: 1 }]) {
      const f = fakeFetch(() => Response.json(body));
      expect(await createAppsScriptBackend(URL, f.fn).sync(req)).toEqual({ ok: false, error: 'bad-url' });
    }
  });

  it('reports a wrong link when Google answers with a web page', async () => {
    const f = fakeFetch(() => new Response('<!DOCTYPE html><html>Sign in</html>', { status: 200 }));
    expect(await createAppsScriptBackend(URL, f.fn).sync(req)).toEqual({ ok: false, error: 'bad-url' });
  });

  it('reports a server problem on an HTTP error', async () => {
    const f = fakeFetch(() => new Response('oops', { status: 500 }));
    expect(await createAppsScriptBackend(URL, f.fn).sync(req)).toEqual({ ok: false, error: 'server' });
  });
});
