import { getRelease } from '../../release-service.mjs';

export async function onRequestGet({ env }) {
  try {
    return Response.json(await getRelease(env), { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ error: 'Launcher temporarily unavailable' }, { status: 503 });
  }
}
