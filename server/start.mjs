import { createServer } from 'node:http';
import { createReadStream, existsSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createEventParser } from './event-parser.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
for (const file of ['.env.local', '.env']) {
  const path = join(root, file);
  if (existsSync(path)) process.loadEnvFile(path);
}
const dist = join(root, 'dist');
if (!existsSync(join(dist, 'index.html'))) throw new Error('Run npm run build before starting the production server.');
const parseEvent = createEventParser(process.env.GEMINI_API_KEY, process.env.GEMINI_MODEL);
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };

const server = createServer(async (req, res) => {
  const path = req.url?.split('?')[0] ?? '/';
  if (path === '/api/parse-event') return parseEvent(req, res);
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  const home = path === '/' || path === '/index.html';
  if (!home && !/^\/assets\/[\w-]+\.(?:css|js)$/.test(path)) {
    res.writeHead(404).end();
    return;
  }
  const file = join(dist, home ? 'index.html' : path.slice(1));
  try {
    const { size } = await stat(file);
    res.writeHead(200, {
      'Content-Type': home ? types['.html'] : types[path.slice(path.lastIndexOf('.'))],
      'Content-Length': size,
      'Cache-Control': home ? 'no-cache' : 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'HEAD') res.end();
    else createReadStream(file).on('error', () => res.destroy()).pipe(res);
  } catch { res.writeHead(404).end(); }
});
server.listen(Number(process.env.PORT || 3000), process.env.HOST || '0.0.0.0');
