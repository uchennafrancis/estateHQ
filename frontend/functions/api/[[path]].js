/**
 * Cloudflare Pages serves the web app. This passes /api to the backend, so the browser sees one
 * site and the session cookie works exactly as it does behind Caddy.
 */
export async function onRequest({ request, env }) {
  const offline = () =>
    Response.json({ detail: 'estateHQ is offline at the moment. Please try again later.' }, { status: 503 });
  if (!env.API_ORIGIN) return offline();
  const { pathname, search } = new URL(request.url);
  try {
    const response = await fetch(new Request(new URL(pathname + search, env.API_ORIGIN), request), { redirect: 'manual' });
    // 502 and 530 are Cloudflare's own pages for a tunnel that is not running.
    return response.status === 502 || response.status === 530 ? offline() : response;
  } catch {
    return offline();
  }
}
