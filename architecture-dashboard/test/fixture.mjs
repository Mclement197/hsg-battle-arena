import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
export async function fixture() {
  const root = await mkdtemp(path.join(tmpdir(), 'hsg-architecture-test-'));
  async function put(relative, body) { await mkdir(path.dirname(path.join(root, relative)), { recursive: true }); await writeFile(path.join(root, relative), body); }
  for (const p of ['AGENTS.md','README.md','docs/project-proposal.md','game/package.json','usage-dashboard/package.json','architecture-dashboard/package.json']) await put(p, '{}');
  await put('game/src/engine.mjs', engine(15000));
  await put('game/src/server.mjs', "import {Arena} from './engine.mjs';\nexport function createGameServer() {}\n");
  await put('game/public/app.js', 'export class ArenaClient {}');
  for (const [name, symbol] of [['handler','handle'],['live-usage','createLiveUsageSource'],['process-reader','executeUntilClosed'],['collect','collectSnapshot'],['installation-usage','collectInstallation'],['active-agents','createActiveAgentsSource']]) await put('usage-dashboard/src/' + name + '.mjs', 'export function ' + symbol + '() {}');
  await put('usage-dashboard/public/app.js', 'const secret = "UNPUBLISHED_RAW_TELEMETRY";');
  await put('usage-dashboard/plugin/observer.mjs', 'export function createObserver() {}');
  return { root, put, cleanup: () => rm(root, { recursive: true, force: true }) };
}
export function engine(turnMs) {
  return 'export const RULES = Object.freeze({turnMs:' + turnMs + ',maxHp:100,attack:20,heal:15,special:30,specialCooldownOwnTurns:3});\nexport class Arena { join() {} start() {} vote() {} advance() {} openTurn() {} }';
}
