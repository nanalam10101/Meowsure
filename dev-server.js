// Local server that mimics Vercel: static files + /api/*.js handlers. `npm run dev`
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT || 3000);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' };

export function createServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    try {
      if (url.pathname.startsWith('/api/')) {
        const name = url.pathname.slice(5).replace(/[^a-z]/g, '');
        const mod = await import(pathToFileURL(path.join(root, 'api', `${name}.js`)).href);
        return await mod.default(req, res);
      }
      let file = path.join(root, decodeURIComponent(url.pathname));
      if (!file.startsWith(root)) { res.statusCode = 403; return res.end(); }
      if (url.pathname === '/' || !path.extname(file)) file = path.join(root, 'index.html');
      const data = await fs.readFile(file);
      res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
      res.end(data);
    } catch {
      res.statusCode = 404;
      res.end('not found');
    }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  createServer().listen(port, () => console.log(`Meowsure dev: http://localhost:${port}`));
}
