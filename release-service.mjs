export function repositoryApi(env) {
  const repo = env.LAUNCHER_REPO || 'crustalfun-tech/AuraSpace';
  if (!env.GITHUB_TOKEN || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) ||
      repo.split('/').some(part => part === '.' || part === '..')) throw new Error('Not configured');
  return 'https://api.github.com/repos/' + repo;
}

export function githubHeaders(env, accept) {
  return { Accept: accept, Authorization: 'Bearer ' + env.GITHUB_TOKEN,
    'User-Agent': 'Aura-Launcher-Site', 'X-GitHub-Api-Version': '2022-11-28' };
}

export function selectRelease(release, assetName) {
  const assets = (Array.isArray(release.assets) ? release.assets : []).filter(a =>
    a.state === 'uploaded' && typeof a.name === 'string' && /\.exe$/i.test(a.name) &&
    Number.isSafeInteger(a.id) && a.id > 0 && (!assetName || a.name === assetName)
  );
  // Prefer the installer when a release also includes a portable executable.
  const installers = assets.filter(a => /(?:^|[-_. ])setup(?:[-_. ]|$)/i.test(a.name));
  const choices = !assetName && installers.length === 1 ? installers : assets;
  if (choices.length !== 1 || typeof release.tag_name !== 'string' || !release.tag_name)
    throw new Error('Expected one matching EXE');
  return { version: release.tag_name, file: choices[0].name, assetId: choices[0].id };
}

export async function getRelease(env, fetchImpl = fetch) {
  const api = repositoryApi(env);
  const signal = AbortSignal.timeout(15000);
  // A published release can exist before its installer has been uploaded.
  for (let page = 1; page <= 5; page++) {
    const response = await fetchImpl(api + '/releases?per_page=100&page=' + page, {
      headers: githubHeaders(env, 'application/vnd.github+json'), signal
    });
    if (!response.ok) throw new Error('Release unavailable');
    const releases = await response.json();
    if (!Array.isArray(releases)) throw new Error('Invalid release list');
    for (const release of releases) {
      if (release.draft || release.prerelease) continue;
      const hasExe = Array.isArray(release.assets) && release.assets.some(a =>
        a.state === 'uploaded' && typeof a.name === 'string' && /\.exe$/i.test(a.name) &&
        Number.isSafeInteger(a.id) && a.id > 0 && (!env.LAUNCHER_ASSET_NAME || a.name === env.LAUNCHER_ASSET_NAME));
      if (hasExe) return selectRelease(release, env.LAUNCHER_ASSET_NAME);
    }
    if (releases.length < 100) break;
  }
  throw new Error('No published installer available');
}
