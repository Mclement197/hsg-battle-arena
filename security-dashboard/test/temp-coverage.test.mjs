import test from 'node:test';
import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import {join} from 'node:path';
import {homedir,tmpdir} from 'node:os';
import {command,parseCoverage,parseTests} from '../src/scan.mjs';
import {openArtifacts} from '../src/artifacts.mjs';
import {openTemporaryRoot} from '../src/temporary.mjs';

const expected=join(homedir(),'.cache/afp-security-tmp');
test('real command ignores untrusted inherited TMPDIR and passes a private disk-backed root to descendants',async()=>{
 const prior=process.env.TMPDIR;process.env.TMPDIR='/tmp/untrusted-scanner-root';
 try {
  const r=await command(process.execPath,['-e',
   'const fs=require("node:fs"),os=require("node:os"),cp=require("node:child_process");'+
   'const p=os.tmpdir(),s=fs.statSync(p),disk=fs.statfsSync(p);'+
   'const child=cp.execFileSync(process.execPath,["-e",'+JSON.stringify('process.stdout.write(require("node:fs").realpathSync(require("node:os").tmpdir()))')+'],{encoding:"utf8"});'+
   'console.log(JSON.stringify({path:fs.realpathSync(p),mode:s.mode&511,uid:s.uid,type:disk.type,child,TEMP:process.env.TEMP,TMP:process.env.TMP,TMPDIR:process.env.TMPDIR}));'
  ]);
  assert.equal(r.code,0);const got=JSON.parse(r.stdout);
  assert.equal(got.path,expected);assert.equal(got.child,expected);assert.equal(got.mode,0o700);assert.equal(got.uid,process.getuid());
  assert.notEqual(got.type,0x01021994);assert.notEqual(got.type,0x858458f6);
  assert.equal(got.TMPDIR,got.TMP);assert.equal(got.TMPDIR,got.TEMP);
 } finally {if(prior===undefined)delete process.env.TMPDIR;else process.env.TMPDIR=prior;}
});

test('real command generates complete nonempty LCOV through the held report descriptor and parses measured source totals',async t=>{
 const dir=await fs.mkdtemp(join(tmpdir(),'security-coverage-regression-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const store=await openArtifacts(dir);t.after(()=>store.close());
 const fixture=join(dir,'coverage.test.mjs');
 await fs.writeFile(fixture,"import test from 'node:test';import assert from 'node:assert/strict';import {parseCoverage} from "+JSON.stringify(new URL('../src/scan.mjs',import.meta.url).href)+";test('coverage fixture',()=>assert.equal(parseCoverage("+JSON.stringify('SF:security-dashboard/src/a.mjs\nLF:2\nLH:1\n')+").lines,50));");
 const destination=await store.report('coverage.lcov');
 const r=await command(process.execPath,['--test','--experimental-test-coverage','--test-reporter=tap','--test-reporter-destination=stdout','--test-reporter=lcov','--test-reporter-destination='+destination,fixture]);
 assert.equal(r.code,0);assert.doesNotMatch(r.stdout,/Could not report code coverage/);
 assert.equal(parseTests(r.stdout)?.failed,0);
 const lcov=await store.read('coverage.lcov');assert.match(lcov,/end_of_record/);
 const measured=parseCoverage(lcov);assert.ok(measured.totals.LF>0);assert.ok(measured.totals.LH>0);assert.ok(measured.lines>0&&measured.lines<=100);
 assert.ok(measured.totals.FNF>0);assert.ok(measured.totals.BRF>0);
});

test('temporary roots reject unsafe modes, noncanonical paths, symlinks and writable ancestors without repairing them',async t=>{
 const base=await fs.mkdtemp(join(expected,'validation-'));t.after(()=>fs.rm(base,{recursive:true,force:true}));
 const unsafe=join(base,'unsafe');await fs.mkdir(unsafe,{mode:0o755});await fs.chmod(unsafe,0o755);
 await assert.rejects(openTemporaryRoot(unsafe),/owner-only/);assert.equal((await fs.stat(unsafe)).mode&0o777,0o755);
 await assert.rejects(openTemporaryRoot(unsafe+'/../unsafe'),/canonical/);
 const link=join(base,'link');await fs.symlink(unsafe,link);await assert.rejects(openTemporaryRoot(link));
 const parent=join(base,'writable');await fs.mkdir(parent,{mode:0o777});await fs.chmod(parent,0o777);
 await assert.rejects(openTemporaryRoot(join(parent,'new-root')),/ancestor/);await assert.rejects(fs.access(join(parent,'new-root')));
});

test('pinned temporary root detects replacement and permission changes',async t=>{
 const base=await fs.mkdtemp(join(expected,'identity-'));t.after(()=>fs.rm(base,{recursive:true,force:true}));
 const path=join(base,'root');const root=await openTemporaryRoot(path);t.after(()=>root.close());
 await fs.chmod(path,0o755);await assert.rejects(root.verify(),/permissions changed/);await fs.chmod(path,0o700);
 await fs.rename(path,join(base,'old-root'));await fs.mkdir(path,{mode:0o700});await assert.rejects(root.verify(),/identity changed/);
});
