// Synthetic reviewed metadata/aggregate fixtures only: no live state or transcript reads.
import metadata from '../data/public-metadata.json' with {type:'json'};
import {opaqueId,makeRange} from '../src/telemetry.mjs';
import {installationSnapshot} from '../src/installation-usage.mjs';
import {publicSnapshot} from '../src/handler.mjs';
import {readInstallationSkills} from '../src/installation-skills.mjs';
import {validateLedger,digest} from '../plugin/installation-ledger.mjs';
export const fixtureNow=new Date('2026-12-03T12:00:00.000Z');
export async function snapshotFixture({now=fixtureNow,identities=8100,days=30,unavailable=false}={}) {
  const range=makeRange(now,days),start=range.start+'T00:00:00.000Z';
  const totals={input:1,output:0,cacheRead:0,cacheWrite:0,totalTokens:1,totalCost:0,missingCostEntries:0};
  const authority={updatedAt:+now,cacheStatus:{status:'fresh',refreshedAt:+now},totals,daily:[{date:range.end,...totals}]};
  const snapshot=installationSnapshot(authority,range,now),agents=Object.keys(metadata.agents),names=Object.keys(metadata.skills).slice(0,146);
  snapshot.catalogCoverage={status:'available',source:'skills.status',sampledAt:now.toISOString(),agents:agents.map(agentId=>({agentId,status:'available',sampledAt:now.toISOString()})),excludedAgentCount:0,unreviewedSkillCount:0};
  snapshot.skillCatalog=agents.flatMap(agentId=>names.map(name=>({id:opaqueId('skill',agentId,name),agentId,name,description:metadata.skills[name].description,descriptionSource:'approved_public',source:'managed',eligible:true,disabled:false,modelVisible:true,userInvocable:true,observedReads:null,lastObservedAt:null}))).slice(0,1274);
  const ledger={schemaVersion:4,scope:'installation',observedSince:start,activatedAt:start,legacyIdentityCount:0,revision:identities+1,previousHash:'a'.repeat(64),seenIds:[],daily:[]},daily=new Map();
  for(let i=0;i<identities;i++){
    const agentId=agents[i%agents.length],name=names[Math.floor(i/agents.length)%names.length],d=Math.floor(i/(agents.length*names.length))%days;
    const date=new Date(Date.parse(range.end+'T12:00:00.000Z')-d*86400000).toISOString().slice(0,10);
    const at=new Date(Math.min(Date.parse(date+'T12:00:00.000Z'),+now)).toISOString();
    ledger.seenIds.push([digest('synthetic-'+i),name,at,agentId]);
    const key=name+'/'+date,row=daily.get(key)??{name,date,count:0,lastUsedAt:at};row.count++;daily.set(key,row);
  }
  ledger.daily=[...daily.values()];validateLedger(ledger);
  if(!unavailable){
    const body=JSON.stringify(ledger),health={schemaVersion:2,scope:'installation',observedSince:start,heartbeatAt:now.toISOString(),gaps:false,state:'ok',checkpoint:{bytes:Buffer.byteLength(body),sha256:digest(body),revision:ledger.revision,format:'ledger'}};
    snapshot.installationDetails.range=range;
    snapshot.installationDetails.skills=await readInstallationSkills({skillObservationScope:'installation',allowlistPath:'/synthetic/policy',skillEventsPath:'/synthetic/ledger'},snapshot,now,{policy:async()=>new Set(names),read:async p=>p.endsWith('.status.json')?JSON.stringify(health):body});
  }
  return {snapshot:publicSnapshot(snapshot),authority,ledger};
}
