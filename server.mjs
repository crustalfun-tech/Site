import http from 'node:http';
import { createReadStream, readFileSync } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const root = path.dirname(fileURLToPath(import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2'
};
const securityHeaders = Object.fromEntries(
  readFileSync(path.join(root, '_headers'), 'utf8').split('\n')
    .map(line => line.match(/^  ([A-Za-z-]+):\s*(.+)$/))
    .filter(Boolean).map(match => [match[1], match[2].trim()])
);

export function createSiteServer({ env = process.env, fetchImpl = fetch } = {}) {
  const repo = env.LAUNCHER_REPO || 'crustalfun-tech/AuraSpace';
  const token = env.GITHUB_TOKEN;
  const assetName = env.LAUNCHER_ASSET_NAME;
  let cached = null;
  let pending = null;
  const configured = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) &&
    !repo.split('/').some(part => part === '.' || part === '..') && Boolean(token);
  const api = 'https://api.github.com/repos/' + repo;
  const headers = accept => ({
    Accept: accept, Authorization: 'Bearer ' + token,
    'User-Agent': 'Aura-Launcher-Site', 'X-GitHub-Api-Version': '2022-11-28'
  });

  async function latest() {
    if (!configured) throw new Error('GitHub is not configured');
    if (cached && Date.now() < cached.expires) return cached.value;
    if (pending) return pending;
    pending = (async () => {
      const response = await fetchImpl(api + '/releases/latest', {
        headers: headers('application/vnd.github+json'), signal: AbortSignal.timeout(15000)
      });
      if (!response.ok) throw new Error('GitHub release unavailable');
      const release = await response.json();
      const candidates = (Array.isArray(release.assets) ? release.assets : []).filter(a =>
        a.state === 'uploaded' && typeof a.name === 'string' && /\.exe$/i.test(a.name) &&
        Number.isSafeInteger(a.id) && a.id > 0 && (!assetName || a.name === assetName)
      );
      if (candidates.length !== 1 || typeof release.tag_name !== 'string' || !release.tag_name)
        throw new Error('Expected one matching EXE in the latest release');
      const asset = candidates[0];
      const value = { version: release.tag_name, file: asset.name, assetId: asset.id };
      cached = { value, expires: Date.now() + 30000 };
      return value;
    })();
    try { return await pending; } finally { pending = null; }
  }

  return http.createServer(async (req, res) => {
    for (const [key, value] of Object.entries(securityHeaders)) res.setHeader(key, value);
    const json = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(data));
    };
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/api/launcher' && req.method === 'GET') {
        return json(200, await latest());
      }
      if (url.pathname === '/api/launcher/download' && req.method === 'GET') {
        const release = await latest();
        if (url.searchParams.get('asset') !== String(release.assetId))
          return json(409, { error: 'Release changed. Open the download menu again.' });
        const abort = new AbortController();
        const onClose = () => { if (!res.writableFinished) abort.abort(); };
        res.on('close', onClose);
        try {
          const upstream = await fetchImpl(api + '/releases/assets/' + release.assetId, {
            headers: headers('application/octet-stream'), redirect: 'follow',
            signal: AbortSignal.any([abort.signal, AbortSignal.timeout(600000)])
          });
          if (!upstream.ok || !upstream.body ||
              (upstream.headers.get('content-type') || '').includes('application/json')) {
            await upstream.body?.cancel();
            throw new Error('GitHub asset unavailable');
          }
          const fallback = release.file.replace(/[^A-Za-z0-9._-]/g, '_');
          const encoded = encodeURIComponent(release.file).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
          res.writeHead(200, {
            'Content-Type': 'application/octet-stream',
            'Content-Disposition': 'attachment; filename="' + fallback + '"; filename*=UTF-8\'\'' + encoded,
            'Cache-Control': 'private, no-store'
          });
          await pipeline(Readable.fromWeb(upstream.body), res);
        } finally { res.off('close', onClose); }
        return;
      }
      if (url.pathname.startsWith('/api/')) return json(404, { error: 'Not found' });
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(405, { error: 'Method not allowed' });
      const pathname = decodeURIComponent(url.pathname);
      const relative = pathname === '/' ? 'index.html' : pathname.slice(1);
      const allowed = ['index.html', 'styles.css', 'site.js', 'js-flag.js'].includes(relative) ||
        relative.startsWith('assets/');
      if (!allowed || relative.includes('\\') || relative.split('/').some(p => !p || p === '.' || p === '..'))
        return json(404, { error: 'Not found' });
      const file = await realpath(path.join(root, relative));
      const expected = relative.startsWith('assets/') ? path.join(root, 'assets') + path.sep : root + path.sep;
      if (!file.startsWith(expected)) return json(404, { error: 'Not found' });
      const info = await stat(file);
      const type = types[path.extname(file).toLowerCase()];
      if (!info.isFile() || !type) return json(404, { error: 'Not found' });
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': info.size });
      if (req.method === 'HEAD') return res.end();
      await pipeline(createReadStream(file), res);
    } catch (error) {
      if (res.headersSent) { res.destroy(); return; }
      const isApi = (req.url || '').startsWith('/api/');
      const missing = error?.code === 'ENOENT' || error instanceof URIError;
      if (isApi) console.error('Launcher request failed:', error.message);
      json(isApi ? 503 : missing ? 404 : 500, { error: isApi ? 'Launcher temporarily unavailable' : 'Not found' });
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  createSiteServer().listen(port, '0.0.0.0', () => console.log('Aura site listening on port ' + port));
}
