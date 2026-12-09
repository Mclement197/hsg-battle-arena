import { randomUUID } from 'node:crypto';
import http from 'node:http';
import { open, lstat, realpath } from 'node:fs/promises';
import { constants } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { scan, buildModel, readContained } from './model.mjs';
import { render } from './render.mjs';
export const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const security = {
  'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Frame-Options': 'DENY'
};
export async function createDashboard({ root = repoRoot, pollMs = 1000, basePath = '', publicOrigin = null, cooldownMs = 10000, scanSource = scan, renderModel = render, now = Date.now } = {}) {
  if (!/^([/][a-zA-Z0-9_-]+)*$/.test(basePath)) throw new Error('Invalid base path');
  if (publicOrigin && new URL(publicOrigin).origin !== publicOrigin) throw new Error('Invalid public origin');
  const assets = {};
  for (const [name, type] of [['index.html','text/html; charset=utf-8'], ['app.js','text/javascript; charset=utf-8'], ['styles.css','text/css; charset=utf-8'], ['infrastructure.html','text/html; charset=utf-8'], ['infrastructure.css','text/css; charset=utf-8'], ['infrastructure.js','text/javascript; charset=utf-8'], ['infrastructure-interactions.js','text/javascript; charset=utf-8'], ['label-layout.js','text/javascript; charset=utf-8'], ['infrastructure-data.js','text/javascript; charset=utf-8'], ['vendor/three.module.js','text/javascript; charset=utf-8'], ['vendor/three.core.js','text/javascript; charset=utf-8'], ['vendor/OrbitControls.js','text/javascript; charset=utf-8'], ['vendor/GLTFLoader.js','text/javascript; charset=utf-8'], ['vendor/BufferGeometryUtils.js','text/javascript; charset=utf-8'], ['vendor/SkeletonUtils.js','text/javascript; charset=utf-8'], ['assets/infrastructure.glb','model/gltf-binary']]) {
    // Only this fixed binary asset bypasses the source-text scanner allowlist.
    let bytes;
    if(name==='assets/infrastructure.glb'){
      const base=new URL('../public/',import.meta.url),url=new URL(name,base);
      for(const relative of ['assets/','assets/infrastructure.glb'])if((await lstat(new URL(relative,base))).isSymbolicLink())throw Error('Symlink excluded');
      if(!(await realpath(url)).startsWith(await realpath(base)+'/'))throw Error('Asset outside public');
      const handle=await open(url,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
      try{if(process.platform==='linux'&&!(await realpath('/proc/self/fd/'+handle.fd)).startsWith(await realpath(base)+'/'))throw Error('Opened asset outside public');const stat=await handle.stat();if(!stat.isFile()||stat.size>512*1024)throw Error('Model size/type limit');const buffer=Buffer.alloc(512*1024+1);const {bytesRead}=await handle.read(buffer,0,buffer.length,0);if(bytesRead>512*1024)throw Error('Model grew beyond limit');bytes=buffer.subarray(0,bytesRead);}finally{await handle.close();}
    }else bytes = await readContained(repoRoot, 'architecture-dashboard/public/' + name);
    const body = name.endsWith('.html') ? bytes.toString('utf8').replaceAll('{{BASE_PATH}}', basePath) : bytes;
    assets['/' + name] = { body, type };
  }
  const instance = randomUUID();
  let current = null, status = 'loading', checkedAt = null, generatedAt = null, closed = false, timer = null;
  let running = null, forceRequested = false, lastManualAt = -Infinity, generation = 0;
  let job = { phase: 'scan', id: 0 };
  function refresh(force = false) {
    forceRequested ||= force;
    if (running) return running;
    clearTimeout(timer);
    job = { phase: 'scan', id: job.id + 1 };
    running = (async () => {
      try {
        const snapshot = await scanSource(root);
        if (forceRequested || snapshot.revision !== current?.model.metadata.revision) {
          job.phase = 'render';
          const model = buildModel(snapshot), diagrams = await renderModel(model);
          if (!closed) { current = { model, diagrams }; generatedAt = new Date().toISOString(); generation++; }
        }
        status = 'ready'; job.phase = 'done';
      } catch { status = current ? 'stale' : 'unavailable'; job.phase = 'error'; }
      finally {
        checkedAt = new Date().toISOString(); forceRequested = false; running = null;
        if (!closed) timer = setTimeout(() => void refresh(), pollMs);
      }
    })();
    return running;
  }
  await refresh();
  if (!current) { closed = true; clearTimeout(timer); throw new Error('Architecture scan/render unavailable. Check Node 24, python3 and npm ci.'); }
  const server = http.createServer(async (req, res) => {
    function send(code, body, type = 'application/json; charset=utf-8', extra = {}) {
      res.writeHead(code, { ...security, 'Content-Type': type, ...extra }); res.end(req.method === 'HEAD' ? undefined : body);
    }
    const host = req.headers.host;
    const localHost = /^(?:127\.0\.0\.1|localhost)(?::[0-9]{1,5})?$/.test(host || '');
    const publicHost = publicOrigin && host === new URL(publicOrigin).host;
    if (!localHost && !publicHost) return send(421, '{"error":"Unknown host"}');
    const expectedOrigin = publicHost ? publicOrigin : 'http://' + host;
    // Never normalize traversal into an allowlisted route.
    if (!req.url.startsWith('/') || req.url.startsWith('//') || /(?:%|\\|\.\.)/.test(req.url) || req.url.length > 1024) return send(404, '{"error":"Not found"}');
    const requested = req.url.split('?')[0];
    if (basePath && requested !== basePath && !requested.startsWith(basePath + '/')) return send(404, '{"error":"Not found"}');
    const pathname = requested.slice(basePath.length) || '/';
    // Cross-site navigation to public diagrams/static entry is safe; metadata APIs stay same-origin.
    const publicResource = pathname === '/' || pathname === '/infrastructure' || Boolean(assets[pathname]) || /^\/diagrams\/(overview|game|usage|component|sequence|class|all)\.(svg|drawio)$/.test(pathname);
    const crossOrigin = (req.headers.origin && req.headers.origin !== expectedOrigin) ||
      (req.headers['sec-fetch-site'] && !['same-origin', 'none'].includes(req.headers['sec-fetch-site']));
    if (crossOrigin && (!publicOrigin || !publicResource)) return send(403, '{"error":"Cross-origin access denied"}');
    if (req.method === 'POST' && pathname === '/api/regenerate') {
      // Origin checks are NOT owner authentication. This public operation only
      // repeats the existing bounded, nonprivileged deterministic scan/render.
      if (req.headers.origin !== expectedOrigin || crossOrigin) return send(403, JSON.stringify({error:'Same-origin request required'}));
      if (req.url.includes('?') || req.headers['content-type'] !== 'application/json') return send(415, JSON.stringify({error:'Expected application/json with no query'}));
      if (req.headers['content-length'] !== '2' || req.headers['transfer-encoding']) return send(413, JSON.stringify({error:'Expected empty JSON object'}));
      let body = '';
      try { for await (const chunk of req) { body += chunk; if (body.length > 2) break; } }
      catch { return send(400, JSON.stringify({error:'Invalid body'})); }
      if (body !== '{}') return send(400, JSON.stringify({error:'Expected empty JSON object'}));
      if (running && job.manual) return send(202, JSON.stringify({ job, generation, coalesced: true }));
      const remaining = cooldownMs - (now() - lastManualAt);
      if (remaining > 0) return send(429, JSON.stringify({error:'Regeneration cooling down'}), undefined, { 'Retry-After': String(Math.ceil(remaining / 1000)) });
      lastManualAt = now(); void refresh(true); job.manual = true;
      return send(202, JSON.stringify({ job, generation }));
    }
    if (!['GET','HEAD'].includes(req.method)) return send(405, JSON.stringify({error:'Method not allowed'}), undefined, { Allow: 'GET, HEAD' });
    if (basePath && requested === basePath) return send(308, '', 'text/plain; charset=utf-8', { Location: basePath + '/' + req.url.slice(requested.length) });
    const asset = assets[pathname === '/' ? '/index.html' : pathname === '/infrastructure' ? '/infrastructure.html' : pathname];
    // Same-origin fonts belong only to the two redesigned HTML shells, never the APIs or other assets.
    if (asset) return send(200, asset.body, asset.type, ['/', '/index.html', '/infrastructure', '/infrastructure.html'].includes(pathname)
      ? { 'Content-Security-Policy': security['Content-Security-Policy'] + "; font-src 'self'" } : {});
    if (pathname === '/api/model') return send(200, JSON.stringify({ ...current.model, status, checkedAt, generatedAt, pollMs, generation, generationId: instance + '-' + generation, job, retryAfterMs: Math.max(0, cooldownMs - (now() - lastManualAt)) }));
    const artifact = /^\/diagrams\/(overview|game|usage|component|sequence|class|all)\.(svg|drawio)$/.exec(pathname);
    if (artifact) {
      const [, id, type] = artifact;
      const body = current.diagrams[type === 'svg' ? 'svg' : 'drawio'][id];
      if (!body) return send(404, '{"error":"Not found"}');
      return send(200, body, type === 'svg' ? 'image/svg+xml' : 'application/xml; charset=utf-8', type === 'drawio' ? { 'Content-Disposition': 'attachment; filename="hsg-' + id + '.drawio"' } : {});
    }
    if (pathname.startsWith('/sources/')) {
      const file = current.model.files.find(f => f.path === pathname.slice(9));
      // Only extracted metadata. This intentionally never returns source text.
      if (file) return send(200, JSON.stringify(file, null, 2));
    }
    return send(404, '{"error":"Not found"}');
  });
  server.maxConnections = 64; server.requestTimeout = 5000; server.headersTimeout = 5000; server.maxRequestsPerSocket = 100;
  return {
    server,
    async listen(port = 0) {
      await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
      return 'http://127.0.0.1:' + server.address().port;
    },
    async close() { closed = true; clearTimeout(timer); await running; await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }); }
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.argv[2] ?? process.env.PORT ?? 0);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Port must be 0–65535');
  const app = await createDashboard({ basePath: process.env.BASE_PATH ?? '', publicOrigin: process.env.PUBLIC_ORIGIN || null });
  console.log('Architecture dashboard: ' + await app.listen(port) + (process.env.BASE_PATH ?? '') + ' (loopback origin; source polling every 1s)');
  for (const signal of ['SIGTERM','SIGINT']) process.once(signal, () => { void app.close().then(() => process.exit(0)); });
}
