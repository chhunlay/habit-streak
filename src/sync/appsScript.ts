import type { SyncBackend, SyncRequest, SyncResponse } from './types';

// Sync through an Apps Script web app on the user's own Google Sheet
// (apps-script/Code.gs).

// Personal: /macros/s/<id>/exec · Google Workspace: /a/macros/<domain>/s/<id>/exec
const SCRIPT_URL = /^https:\/\/script\.google\.com\/(a\/macros\/[^/]+|macros)\/s\/[\w-]+\/exec$/;

/** True for a deployed Web app link; the /dev test link and editor links don't work from the app. */
export function isScriptUrl(url: string): boolean {
  return SCRIPT_URL.test(url.trim());
}

const isArray = Array.isArray;

/** A reply in the shape the script sends; anything else came from somewhere else. */
function isSyncResponse(body: unknown): body is SyncResponse {
  if (!body || typeof body !== 'object') return false;
  const r = body as Record<string, unknown>;
  if (r.ok === true) return typeof r.cursor === 'number' && isArray(r.habits) && isArray(r.checkins);
  return r.ok === false && typeof r.error === 'string';
}

export function createAppsScriptBackend(
  url: string,
  fetchFn: typeof fetch = fetch,
  isOnline: () => boolean = () => navigator.onLine !== false,
): SyncBackend {
  return {
    async sync(req: SyncRequest): Promise<SyncResponse> {
      let res: Response;
      try {
        // text/plain is a "simple" request: Apps Script can't answer a CORS preflight
        res = await fetchFn(url.trim(), {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(req),
          redirect: 'follow',
        });
      } catch {
        // Google's sign-in and error pages have no CORS header, so a wrong
        // access setting fails here too, just like having no internet
        return { ok: false, error: isOnline() ? 'unreachable' : 'offline' };
      }
      if (!res.ok) return { ok: false, error: 'server' };

      // A Google sign-in or error page means the link or its access setting is wrong
      let body: unknown;
      try {
        body = await res.json();
      } catch {
        return { ok: false, error: 'bad-url' };
      }
      return isSyncResponse(body) ? body : { ok: false, error: 'bad-url' };
    },
  };
}
