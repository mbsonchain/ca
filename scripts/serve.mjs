import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const root = resolve('dist');
const { redirects } = JSON.parse(await readFile('vercel.json', 'utf8'));
const types = { '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const pathname = decodeURIComponent(url.pathname).replace(/\/$/, '') || '/';
    for (const { source, has, destination } of redirects) {
      const match = pathname.match(new RegExp('^' + source.replace(':town', '([a-z-]+)') + '$'));
      if (!match || has?.some(({ key, value }) => url.searchParams.get(key) !== value)) continue;
      res.writeHead(308, { Location: destination.replace(':town', match[1]) + url.search }).end();
      return;
    }
    let path = resolve(root, pathname === '/' ? 'index.html' : `.${pathname}`);
    if (!path.startsWith(root + sep)) { res.writeHead(403).end(); return; }
    if (!extname(path)) path += '.html';
    let status = 200;
    if (!await stat(path).then(s => s.isFile()).catch(() => false)) { path = resolve(root, '404.html'); status = 404; }
    res.writeHead(status, { 'Content-Type': types[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(await readFile(path));
  } catch { res.writeHead(400).end('Bad request'); }
});
server.listen(4175, '127.0.0.1', () => console.log('Local: http://127.0.0.1:4175'));
