import {promises as fs,constants as C} from 'node:fs';
import {resolve,relative,dirname,basename,isAbsolute} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
export const SECRET_CONFIG=fileURLToPath(new URL('../gitleaks.toml',import.meta.url));
const excluded=/(?:^|\/)(?:node_modules|evidence|graft|art|vendor|assets|\.git)(?:\/|$)/;
const envFile=file=>/^\.env(?:\..+)?$/.test(basename(file));
const candidate=file=>!excluded.test(file)&&(envFile(file)||/\.(?:m?js|cjs|json|md|ya?ml|toml|html|css|ts|tsx|env|txt|pem|key)$/.test(file));
const hash=value=>createHash('sha256').update(value).digest('hex');
const same=(a,b)=>a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeMs===b.mtimeMs;
// No values leave this module. Missing/unreadable/changed selected input is a
// failed scan, not an exclusion. Only explicit binary/size/path limits may skip.
export async function stageSecrets({root,apps,store,prefix,execute}) {
 const roots=[...Object.values(apps),'.github','docs'];
 const run=async args=>{const r=await execute('git',args,{cwd:root,timeout:10000});if(r.failed||r.code!==0)throw new Error('Secret inventory unavailable');return r.stdout.split('\0').filter(Boolean);};
 const visible=await run(['ls-files','-z','--cached','--others','--exclude-standard']);
 const ignored=await run(['ls-files','-z','--others','--ignored','--exclude-standard','--',...['.env','.env.*','*.pem','*.key'].flatMap(p=>[p,':(glob)**/'+p])]);
 const inScope=file=>!file.includes('/')||roots.some(p=>file.startsWith(p+'/'));
 const selected=[...new Set([...visible,...ignored])].filter(f=>inScope(f)&&candidate(f)).sort();
 const scope={files:0,bytes:0,ignoredCredentialFiles:0,environmentFiles:0,excludedOversize:0,excludedBinary:0,policyVersion:2,history:false};
 const manifest=new Set();
 for(const file of selected) {
  if(file.includes('\0')||file.split('/').some(p=>!p||p==='.'||p==='..')||isAbsolute(file))throw new Error('Unsafe secret inventory');
  const path=resolve(root,file);if(relative(root,path).startsWith('..')||await fs.realpath(path)!==path)throw new Error('Secret input link or escape');
  const before=await fs.lstat(path);if(!before.isFile()||before.isSymbolicLink())throw new Error('Secret input not regular');
  if(before.size>1024*1024){scope.excludedOversize++;continue;}
  if(scope.bytes+before.size>32*1024*1024||scope.files>=3000)throw new Error('Secret source budget exceeded');
  const fd=await fs.open(path,C.O_RDONLY|C.O_NOFOLLOW|C.O_NONBLOCK);let data;
  try {if(!same(before,await fd.stat()))throw new Error('Secret input changed');data=await fd.readFile();if(!same(before,await fd.stat())||data.length!==before.size)throw new Error('Secret input changed');}finally{await fd.close();}
  if(data.includes(0)){scope.excludedBinary++;continue;}
  await store.directory(prefix+'/source'+(dirname(file)==='.'?'':'/'+dirname(file)),{create:true});await store.write(prefix+'/source/'+file,data);
  manifest.add(file);scope.files++;scope.bytes+=data.length;if(ignored.includes(file))scope.ignoredCredentialFiles++;if(envFile(file))scope.environmentFiles++;
 }
 return {manifest,scope};
}
export function secretFindings(raw,{staging,manifest,apps}) {
 if(!Array.isArray(raw)||raw.length>5000)throw new Error('Invalid secret report');
 // Gitleaks 8.30.1 uses EndColumn=0 for some multiline private-key matches.
 // Preserve that sentinel; do not invent an overlapping span.
 const normalized=raw.map(f=>{
  if(!f||typeof f.File!=='string'||typeof f.RuleID!=='string'||!/^[-a-z0-9]{1,100}$/.test(f.RuleID)||!Number.isSafeInteger(f.StartLine)||f.StartLine<1||!Number.isSafeInteger(f.StartColumn)||f.StartColumn<1||!Number.isSafeInteger(f.EndLine)||f.EndLine<f.StartLine||!Number.isSafeInteger(f.EndColumn)||f.EndColumn<0||(f.EndColumn!==0&&f.EndLine===f.StartLine&&f.EndColumn<f.StartColumn))throw new Error('Invalid secret finding');
  const file=relative(staging,f.File);if(!manifest.has(file))throw new Error('Secret report outside inventory');
  return {file,rule:f.RuleID,line:f.StartLine,column:f.StartColumn,endLine:f.EndLine,endColumn:f.EndColumn};
 });
 // Prefer a specific rule over a generic one only when spans overlap. Keep
 // distinct same-line occurrences; never compare/hash candidate secret values.
 const generic=new Set(['generic-api-key','client-public-secret','database-credential-url']);
 const overlap=(a,b)=>a.file===b.file&&a.line===b.line&&a.endLine===b.endLine&&a.column<=b.endColumn&&b.column<=a.endColumn;
 const result=[];
 for(const f of normalized.sort((a,b)=>Number(generic.has(a.rule))-Number(generic.has(b.rule))||a.rule.localeCompare(b.rule))) {
  if(result.some(p=>p.file===f.file&&p.rule===f.rule&&p.line===f.line&&p.column===f.column&&p.endLine===f.endLine&&p.endColumn===f.endColumn))continue;
  if(generic.has(f.rule)&&result.some(p=>overlap(p,f)))continue;
  result.push(f);
 }
 return result.map(f=>({source:'secrets',kind:'secret',component:Object.entries(apps).find(([,path])=>f.file.startsWith(path+'/'))?.[0]||'security',key:hash(JSON.stringify([f.file,f.rule,String(f.line),f.column,f.endLine,f.endColumn])),severity:'high',confidence:'medium',evidence:{file:f.file,rule:f.rule,line:f.line,column:f.column,endLine:f.endLine,endColumn:f.endColumn,identityVersion:2,redacted:true}}));
}
export async function scanSecrets({root,apps,store,prefix,tool,execute,config=SECRET_CONFIG}) {
 try{await fs.access(tool,C.X_OK);}catch{return {status:'unavailable',findings:[]};}
 const artifact=name=>prefix+'/'+name;
 const base=['--config',config,'--redact=100','--no-banner','--no-color','--ignore-gitleaks-allow','--gitleaks-ignore-path',await store.scanDirectory(artifact('scanner-policy'),{create:true}),'--max-target-megabytes','1','--max-archive-depth','0','--max-decode-depth','5','--report-format','json','--exit-code','1'];
 const invoke=async(source,name,timeout)=>{
  const report=await store.report(artifact(name));
  try {
   const r=await execute(tool,['dir',source,...base,'--report-path',report],{cwd:root,timeout});
   if(r.failed||![0,1].includes(r.code))throw new Error('Secret scanner failed');
   const raw=JSON.parse(await store.read(artifact(name)));
   if(!Array.isArray(raw)||(r.code===1)!==(raw.length>0))throw new Error('Inconsistent secret report');
   return raw;
  }finally{await store.remove(artifact(name));}
 };
 try {
  const probe=await store.scanDirectory(artifact('scanner-probe'),{create:true});
  const synthetic=['AK','IA','ABCDEFGHIJKLMNOP'].join('');await store.write(artifact('scanner-probe/probe.js'),'const credential="'+synthetic+'";');
  const found=await invoke(probe,'probe-report.json',10000);
  if(!found.some(f=>f.RuleID==='aws-access-token')||JSON.stringify(found).includes(synthetic))throw new Error('Secret traversal/redaction control failed');
  const staging=await store.scanDirectory(artifact('source'),{create:true});
  const {manifest,scope}=await stageSecrets({root,apps,store,prefix,execute});
  scope.traversalControl='verified synthetic positive control';
  const raw=await invoke(staging,'gitleaks-raw.json',90000);
  const findings=secretFindings(raw,{staging,manifest,apps});
  await store.atomic(artifact('gitleaks-redacted.json'),findings);
  return {status:'ok',findings,scope};
 }finally {
  for(const name of ['source','scanner-probe','scanner-policy'])await store.remove(artifact(name),{recursive:true});
 }
}
