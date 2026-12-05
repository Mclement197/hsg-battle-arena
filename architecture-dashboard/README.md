# Source architecture explorer

Reproducible prerequisite baseline of the existing released explorer. This records the December 1 source/asset/test snapshot before the separately reviewed game UML extension. It does not activate unfinished requirements work or change gameplay, services, proxy routes or credentials.

Requires Node 24+, npm and Python 3.10+. Run npm ci --ignore-scripts, npm test, then npm start from this directory. The server binds loopback only. npm run generate writes ignored dist artifacts. Existing infrastructure assets are preserved unchanged because the existing server preloads that route.

Graphviz WASM and Acorn are pinned MIT dependencies. Vendored draw.io scripts and Three.js include their MIT licenses. Generated output and dependencies are not committed.
