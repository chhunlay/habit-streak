import type { SyncBackend, SyncRequest, SyncResponse } from './types';

// Sync through an Apps Script web app on the user's own Google Sheet
// (apps-script/Code.gs).

const SCRIPT_URL = /^https:\/\/script\.google\.com\/(a\/[^/]+\/)?macros\/s\/[\w-]+\/exec$/;

/** True for a deployed Web app link; the /dev test link and editor links don't work from the app. */
export function isScriptUrl(url: string): boolean {
  return SCRIPT_URL.test(url.trim());
}

export function createAppsScriptBackend(url: string, fetchFn: typeof fetch = fetch): SyncBackend {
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
        return { ok: false, error: 'offline' };
      }
      if (!res.ok) return { ok: false, error: 'server' };

      // A Google sign-in or error page means the link or its access setting is wrong
      try {
        return (await res.json()) as SyncResponse;
      } catch {
        return { ok: false, error: 'bad-url' };
      }
    },
  };
}
