import test from 'node:test';
import assert from 'node:assert/strict';
import { createSiteServer } from './server.mjs';
import { getRelease, selectRelease } from './release-service.mjs';

test('prefers the setup installer when portable and setup are both published', () => {
  const release = { tag_name: 'v0.9.7', assets: [
    { id: 11, name: 'Aura-Launcher-0.9.7.exe', state: 'uploaded' },
    { id: 12, name: 'Aura-Launcher-Setup-0.9.7.exe', state: 'uploaded' },
    { id: 13, name: 'Aura-Launcher-Setup-0.9.7.exe.blockmap', state: 'uploaded' }
  ] };
  assert.deepEqual(selectRelease(release), {
    version: 'v0.9.7', file: 'Aura-Launcher-Setup-0.9.7.exe', assetId: 12
  });
  assert.equal(selectRelease(release, 'Aura-Launcher-0.9.7.exe').assetId, 11);
});

async function start(t, options) {
  const server = createSiteServer(options);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  return 'http://127.0.0.1:' + server.address().port;
}

test('serves release metadata and streams only the matching EXE', async t => {
  const calls = [];
  const base = await start(t, {
    env: { GITHUB_TOKEN: 'test-secret', LAUNCHER_REPO: 'owner/private' },
    fetchImpl: async (url, options) => {
      calls.push(url);
      assert.equal(options.headers.Authorization, 'Bearer test-secret');
      if (url.includes('/releases?')) {
        return Response.json([{ tag_name: 'v1.2.3', assets: [
          { id: 7, name: 'Aura.exe', state: 'uploaded' },
          { id: 8, name: 'checksums.txt', state: 'uploaded' }
        ] }]);
      }
      assert.equal(url, 'https://api.github.com/repos/owner/private/releases/assets/7');
      assert.equal(options.headers.Accept, 'application/octet-stream');
      return new Response(new Uint8Array([77, 90, 1, 2]), {
        headers: { 'Content-Type': 'application/octet-stream' }
      });
    }
  });
  const page = await fetch(base);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /connect-src 'self'/);
  assert.equal((await fetch(base + '/assets/logo.png')).status, 200);
  for (const file of ['/server.mjs', '/.env', '/README.md', '/assets/%2e%2e%2fserver.mjs'])
    assert.equal((await fetch(base + file)).status, 404);
  const meta = await (await fetch(base + '/api/launcher')).json();
  assert.deepEqual(meta, { version: 'v1.2.3', file: 'Aura.exe', assetId: 7 });
  assert.equal((await fetch(base + '/api/launcher/download?asset=8')).status, 409);
  const binary = await fetch(base + '/api/launcher/download?asset=7');
  assert.match(binary.headers.get('content-disposition'), /attachment; filename="Aura.exe"/);
  assert.deepEqual([...new Uint8Array(await binary.arrayBuffer())], [77, 90, 1, 2]);
  assert.equal(calls.length, 2);
});

test('fails closed without credentials or an unambiguous EXE', async t => {
  const missing = await start(t, { env: {} });
  assert.equal((await fetch(missing + '/api/launcher')).status, 503);
  const ambiguous = await start(t, {
    env: { GITHUB_TOKEN: 'test' },
    fetchImpl: async () => Response.json([{ tag_name: 'v2', assets: [
      { id: 1, name: 'another.exe', state: 'uploaded' },
      { id: 2, name: 'portable.exe', state: 'uploaded' }
    ] }])
  });
  assert.equal((await fetch(ambiguous + '/api/launcher')).status, 503);
});

test('skips published releases without executables and ignores prereleases', async () => {
  const result = await getRelease({ GITHUB_TOKEN: 'test' }, async () => Response.json([
    { tag_name: 'v1.0.1', assets: [] },
    { tag_name: 'v1.0.0', assets: [] },
    { tag_name: 'v0.9.10-beta', prerelease: true, assets: [{ id: 3, name: 'beta.exe', state: 'uploaded' }] },
    { tag_name: 'v0.9.9', assets: [{ id: 12, name: 'Aura-Setup.exe', state: 'uploaded' }] }
  ]));
  assert.deepEqual(result, { version: 'v0.9.9', file: 'Aura-Setup.exe', assetId: 12 });
});
