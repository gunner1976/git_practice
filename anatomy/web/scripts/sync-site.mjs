// Copy the built app shell (HTML, JS, CSS, environment maps) from web/dist to anatomy/site, which is committed.
// The models and the manifest are NOT copied: they are already tracked in web/public/assets, and the server
// installer (deploy/server-install.sh) lays the two directories over each other. Run via `npm run build:site`.
import { cpSync, existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(web, 'dist'), site = join(web, '..', 'site'), pub = join(web, 'public');
if (!existsSync(join(dist, 'index.html'))) { console.error('web/dist is missing: run `npm run build` first'); process.exit(1); }

rmSync(site, { recursive: true, force: true });
let files = 0, bytes = 0;
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const src = join(dir, name), rel = relative(dist, src);
    if (statSync(src).isDirectory()) { walk(src); continue; }
    if (existsSync(join(pub, rel))) continue;                 // came from web/public: tracked there already
    cpSync(src, join(site, rel), { recursive: true });
    files++; bytes += statSync(src).size;
  }
};
walk(dist);
console.log(`site: ${files} files, ${(bytes / 1e6).toFixed(1)} MB -> ${relative(process.cwd(), site)}`);
