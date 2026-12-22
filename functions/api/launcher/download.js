import { getRelease, githubHeaders, repositoryApi } from '../../../release-service.mjs';

export async function onRequestGet({ env, request }) {
  try {
    const release = await getRelease(env);
    if (new URL(request.url).searchParams.get('asset') !== String(release.assetId))
      return Response.json({ error: 'Release changed' }, { status: 409 });
    let upstream = await fetch(repositoryApi(env) + '/releases/assets/' + release.assetId, {
      headers: githubHeaders(env, 'application/octet-stream'), redirect: 'manual'
    });
    if (upstream.status >= 300 && upstream.status < 400) {
      const location = new URL(upstream.headers.get('location'));
      if (location.protocol !== 'https:' || !location.hostname.endsWith('.githubusercontent.com'))
        throw new Error('Unexpected asset location');
      upstream = await fetch(location.href);
    }
    if (!upstream.ok || !upstream.body || /json/i.test(upstream.headers.get('content-type') || ''))
      throw new Error('Asset unavailable');
    const fallback = release.file.replace(/[^A-Za-z0-9._-]/g, '_');
    const encoded = encodeURIComponent(release.file).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
    return new Response(upstream.body, { headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': 'attachment; filename="' + fallback + '"; filename*=UTF-8\'\'' + encoded,
      'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff'
    } });
  } catch {
    return Response.json({ error: 'Launcher temporarily unavailable' }, { status: 503 });
  }
}
