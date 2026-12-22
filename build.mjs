import { mkdir, cp } from 'node:fs/promises';
import path from 'node:path';

await mkdir('dist', { recursive: true });
for (const file of ['index.html', 'styles.css', 'site.js', 'js-flag.js', '_headers', 'assets'])
  await cp(file, path.join('dist', file), { recursive: true, force: true });
