// Serves the static export the way GitHub Pages does: `npm run preview`.
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';

const root = resolve('out');
const base = process.env.BASE_PATH ?? '';
const port = Number(process.env.PORT ?? 4173);
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json', '.txt': 'text/plain',
};
const isFile = (path) => statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;

createServer((request, response) => {
  const send = (status, file) => {
    response.writeHead(status, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
    if (request.method === 'HEAD') response.end();
    else createReadStream(file).pipe(response);
  };
  let path;
  try {
    path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  } catch {
    response.writeHead(400).end();
    return;
  }
  if (base && (path === '/' || path === base)) {
    response.writeHead(302, { location: `${base}/` }).end();
    return;
  }
  if (path.startsWith(`${base}/`) && !path.includes('\0')) {
    const file = join(root, normalize(path.slice(base.length)));
    const inside = file === root || file.startsWith(root + sep);
    const found = inside && [file, join(file, 'index.html')].find(isFile);
    if (found) return send(200, found);
  }
  const missing = join(root, '404.html');
  if (isFile(missing)) send(404, missing);
  else response.writeHead(404).end('Not found. Run `npm run build` first.');
}).listen(port, 'localhost', () => console.log(`http://localhost:${port}${base}/`));
