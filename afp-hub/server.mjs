import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createGitHubMetrics, renderMetrics } from './github-metrics.mjs';
import { securityHandler } from '/home/mathis/hsg-battle-arena/security-dashboard/src/handler.mjs';
const handleSecurity = securityHandler();

const root = dirname(fileURLToPath(import.meta.url));
const routes = new Map([
  ['/hub-assets/join-qr.svg', { file: join(root, 'hub-assets', 'join-qr.svg'), type: 'image/svg+xml' }],
  ['/hub-assets/favicon-home-32.png', { file: join(root, 'hub-assets', 'favicon-home-32.png'), type: 'image/png' }],
  ['/hub-assets/favicon-home-180.png', { file: join(root, 'hub-assets', 'favicon-home-180.png'), type: 'image/png' }],
  ['/hub-assets/favicon-usage-32.png', { file: join(root, 'hub-assets', 'favicon-usage-32.png'), type: 'image/png' }],
  ['/hub-assets/favicon-usage-180.png', { file: join(root, 'hub-assets', 'favicon-usage-180.png'), type: 'image/png' }],
  ['/hub-assets/favicon-graphs.svg', { file: join(root, 'hub-assets', 'favicon-graphs.svg'), type: 'image/svg+xml' }],
  ['/hub-assets/favicon-graphs-32.png', { file: join(root, 'hub-assets', 'favicon-graphs-32.png'), type: 'image/png' }],
  ['/hub-assets/favicon-graphs-180.png', { file: join(root, 'hub-assets', 'favicon-graphs-180.png'), type: 'image/png' }],
  ['/hub-assets/favicon-infrastructure.svg', { file: join(root, 'hub-assets', 'favicon-infrastructure.svg'), type: 'image/svg+xml' }],
  ['/hub-assets/favicon-infrastructure-32.png', { file: join(root, 'hub-assets', 'favicon-infrastructure-32.png'), type: 'image/png' }],
  ['/hub-assets/favicon-infrastructure-180.png', { file: join(root, 'hub-assets', 'favicon-infrastructure-180.png'), type: 'image/png' }],
  ['/hub-assets/favicon-security.svg', { file: join(root, 'hub-assets', 'favicon-security.svg'), type: 'image/svg+xml' }],
  ['/hub-assets/favicon-security-32.png', { file: join(root, 'hub-assets', 'favicon-security-32.png'), type: 'image/png' }],
  ['/hub-assets/favicon-security-180.png', { file: join(root, 'hub-assets', 'favicon-security-180.png'), type: 'image/png' }],
  ['/favicon.ico', { file: join(root, 'hub-assets', 'favicon.ico'), type: 'image/x-icon' }],
  ['/hub-assets/favicon.ico', { file: join(root, 'hub-assets', 'favicon.ico'), type: 'image/x-icon' }],
  ['/hub-assets/favicon.svg', { file: join(root, 'hub-assets', 'favicon.svg'), type: 'image/svg+xml' }],
  ...['OFL-Barlow.txt', 'OFL-BarlowCondensed.txt'].map(file => [`/hub-assets/${file}`, { file: join(root, 'hub-assets', file), type: 'text/plain; charset=utf-8' }]),
  ...['barlow-400.ttf', 'barlow-700.ttf', 'barlow-condensed-800.ttf'].map(file => [`/hub-assets/${file}`, { file: join(root, 'hub-assets', file), type: 'font/ttf' }]),
  ...['arena-library.webp', 'tryhard.webp', 'trischli-warrior.webp'].map(file => [`/hub-assets/${file}`, { file: join(root, 'hub-assets', file), type: 'image/webp' }]),
  ['/hub-assets/github-logo.png', { file: join(root, 'hub-assets', 'github-logo.png'), type: 'image/png' }],
  ['/', { file: join(root, 'index.html'), type: 'text/html; charset=utf-8' }],
  ['/hub-assets/hub.css', { file: join(root, 'hub-assets', 'hub.css'), type: 'text/css; charset=utf-8' }],
  ['/hub-assets/hub.js', { file: join(root, 'hub-assets', 'hub.js'), type: 'text/javascript; charset=utf-8' }],
]);
const headers = {
  'Content-Security-Policy': "default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
};

export function startHub(port = Number(process.env.PORT ?? 18890), { getMetrics = createGitHubMetrics() } = {}) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new RangeError('PORT must be an integer from 0 to 65535');
  const server = createServer(async (request, response) => {
    if (await handleSecurity(request, response)) return;
    const method = request.method;
    const route = routes.get(request.url);
    if (method !== 'GET' && method !== 'HEAD') {
      response.writeHead(405, { ...headers, Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Method Not Allowed');
      return;
    }
    const isMetrics = request.url === '/hub-assets/github.json';
    if (!route && !isMetrics) {
      response.writeHead(404, { ...headers, 'Content-Type': 'text/plain; charset=utf-8' });
      response.end(method === 'HEAD' ? undefined : 'Not Found');
      return;
    }
    try {
      let body;
      let type;
      let status = 200;
      if (isMetrics) {
        const metrics = await getMetrics();
        body = Buffer.from(JSON.stringify(metrics));
        type = 'application/json; charset=utf-8';
        if (metrics.status === 'unavailable') status = 503;
      } else {
        body = await readFile(route.file);
        type = route.type;
        if (request.url === '/') {
          const metrics = await getMetrics();
          body = Buffer.from(body.toString('utf8').replace(/<!-- github-metrics -->[\s\S]*?<!-- \/github-metrics -->/, () => renderMetrics(metrics)));
        }
      }
      response.writeHead(status, { ...headers, ...(route?.csp ? { 'Content-Security-Policy': route.csp } : {}), 'Content-Type': type, 'Content-Length': body.byteLength });
      response.end(method === 'HEAD' ? undefined : body);
    } catch {
      response.writeHead(500, { ...headers, 'Content-Type': 'text/plain; charset=utf-8' });
      response.end(method === 'HEAD' ? undefined : 'Internal Server Error');
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      server.off('error', reject);
      resolve(server);
    });
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  startHub().then(server => {
    console.log(`Hub listening on http://127.0.0.1:${server.address().port}`);
  }).catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
