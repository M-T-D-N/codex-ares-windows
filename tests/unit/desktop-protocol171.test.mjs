import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {compareProfile,compareExportProfile} from '../../scripts/check-desktop-protocol.mjs';
import {protocol171Schemas} from '../protocol171-fixture.mjs';
const options={comparisonMode:'ares-effort-notification-0.171'};
const maps=s=>({desktop:new Map(Object.entries(s.desktop)),candidate:new Map(Object.entries(s.candidate))});
test('synthetic .171 permits only one source-shaped effort event, without context-window changes',()=>{
 const s=maps(protocol171Schemas());
 assert.deepEqual(compareProfile(s.desktop,s.candidate,options),{checked:4,candidateOnly:['v2/ReasoningEffortUpdatedNotification.json'],different:['ServerNotification.json','codex_app_server_protocol.schemas.json','codex_app_server_protocol.v2.schemas.json']});
 assert.throws(()=>compareProfile(s.desktop,s.candidate,{comparisonMode:'exact-byte-identical'}));
 assert.throws(()=>compareProfile(s.desktop,s.candidate),/notification|protocol|extension/i);
});
for(const [name,mutate]of [
 ['unknown document',s=>{s.candidate['v2/Unknown.json']={};}],
 ['missing ordinary document',s=>{delete s.candidate['v2/ThreadStartResponse.json'];}],
 ['effort event absent',s=>{delete s.candidate['v2/ReasoningEffortUpdatedNotification.json'];}],
 ['uint64 changed to number',s=>{s.candidate['v2/ReasoningEffortUpdatedNotification.json'].properties.step.type='number';}],
 ['negative unsigned minimum',s=>{s.candidate['ServerNotification.json'].definitions.ReasoningEffortUpdatedNotification.properties.evaluatorMs.minimum=-1;}],
 ['wrong requiredness',s=>{s.candidate['v2/ReasoningEffortUpdatedNotification.json'].required.push('fromEffort');}],
 ['unknown property',s=>{s.candidate['v2/ReasoningEffortUpdatedNotification.json'].properties.unknown={type:'string'};}],
 ['method position',s=>{const a=s.candidate['ServerNotification.json'].oneOf;[a[60],a[61]]=[a[61],a[60]];}],
 ['method reference',s=>{s.candidate['codex_app_server_protocol.schemas.json'].definitions.ServerNotification.oneOf[60].properties.params.$ref='#/definitions/Other';}],
 ['duplicate method',s=>{s.candidate['ServerNotification.json'].oneOf.push(structuredClone(s.candidate['ServerNotification.json'].oneOf[60]));}],
 ['unreviewed event description',s=>{s.candidate['ServerNotification.json'].oneOf[60].description='unreviewed';}],
 ['nested event definition',s=>{delete s.candidate['codex_app_server_protocol.v2.schemas.json'].definitions.ReasoningEffortUpdatedNotification.properties.toEffort;}],
 ['context-window insertion',s=>{s.candidate['v2/ThreadStartResponse.json'].properties.modelContextWindow={type:['integer','null']};}],
 ['ordinary response type',s=>{s.candidate['v2/ThreadStartResponse.json'].properties.model.type='integer';}],
 ['existing deprecation removed',s=>{delete s.candidate['ServerNotification.json'].oneOf[61].description;}],
 ['ordinary method reordered',s=>{const a=s.candidate['ServerNotification.json'].oneOf;[a[0],a[1]]=[a[1],a[0]];}],
])test('synthetic .171 rejects '+name,()=>{
 const s=protocol171Schemas();mutate(s);const m=maps(s);assert.throws(()=>compareProfile(m.desktop,m.candidate,options));
});
const hash=b=>createHash('sha256').update(b).digest('hex');
function exports(data){
 const files=new Map(Object.entries(data)),inventory=[...files].map(([path,value])=>{const bytes=Buffer.from(JSON.stringify(value,null,2)+'\n');return {path,bytes:bytes.length,sha256:hash(bytes)};}).sort((a,b)=>a.path.localeCompare(b.path,'en'));
 return {files,inventory,sha256:hash(JSON.stringify(inventory))};
}
for(const profile of ['stable','experimental'])test('synthetic '+profile+' .171 inventory is complete and preserves untouched bytes',()=>{
 const s=protocol171Schemas(profile),desktop=exports(s.desktop),candidate=exports(s.candidate);
 const result=compareExportProfile(desktop,candidate,{...options,profile});
 assert.equal(result.checked,profile==='stable'?331:483);assert.equal(result.candidate.files.length,result.checked+1);
 const untouched=candidate.inventory.find(row=>row.path==='v2/ThreadStartResponse.json');untouched.sha256='0'.repeat(64);
 assert.throws(()=>compareExportProfile(desktop,candidate,{...options,profile}),/Untouched.*bytes/);
});
test('partial synthetic .171 inventories cannot become accepted export evidence',()=>{
 const s=protocol171Schemas(),desktop=exports(s.desktop),candidate=exports(s.candidate);
 assert.throws(()=>compareExportProfile(desktop,candidate,{...options,profile:'stable'}),/Incomplete Desktop/);
 assert.throws(()=>compareExportProfile(desktop,candidate,options),/Explicit.*profile/);
});

test('0.177 uses its own exact notification position and rejects unrelated changes', () => {
  const sample = protocol171Schemas();
  const options177 = {comparisonMode: 'ares-effort-notification-0.177'};
  for (const profile of [sample.desktop, sample.candidate]) {
    const lists = [
      profile['ServerNotification.json'].oneOf,
      profile['codex_app_server_protocol.schemas.json'].definitions.ServerNotification.oneOf,
      profile['codex_app_server_protocol.v2.schemas.json'].definitions.ServerNotification.oneOf,
    ];
    for (const rows of lists) rows.unshift({properties: {method: {enum: ['synthetic/new']}}});
  }
  const prepared = maps(sample);
  assert.equal(compareProfile(prepared.desktop, prepared.candidate, options177).checked, 4);
  assert.throws(() => compareProfile(prepared.desktop, prepared.candidate, options));
  prepared.candidate.get('v2/ThreadStartResponse.json').unexpected = true;
  assert.throws(() => compareProfile(prepared.desktop, prepared.candidate, options177), /protocol difference/);
});

for (const [profile, count] of [['stable',335], ['experimental',501]]) {
  test('0.180 '+profile+' pins count, effort position and untouched bytes', () => {
    const sample = protocol171Schemas(profile);
    const options180 = {comparisonMode: 'ares-effort-notification-0.180', profile};
    for (const side of [sample.desktop, sample.candidate]) {
      for (const rows of [side['ServerNotification.json'].oneOf,
         side['codex_app_server_protocol.schemas.json'].definitions.ServerNotification.oneOf,
         side['codex_app_server_protocol.v2.schemas.json'].definitions.ServerNotification.oneOf]) {
        rows.unshift({properties: {method: {enum: ['synthetic/new']}}});
      }
    }
    const compare = () => compareExportProfile(exports(sample.desktop), exports(sample.candidate), options180);
    assert.throws(compare, /Incomplete Desktop/);
    for (let i=Object.keys(sample.desktop).length; i<count; i++) {
      for (const side of [sample.desktop, sample.candidate]) side['new'+i+'.json'] = {type:'string'};
    }
    assert.equal(compare().checked,count);
    const desktop = exports(sample.desktop), candidate = exports(sample.candidate);
    candidate.inventory.find(row=>row.path==='v2/ThreadStartResponse.json').sha256='0'.repeat(64);
    assert.throws(()=>compareExportProfile(desktop,candidate,options180),/Untouched.*bytes/);
    const rows = sample.candidate['ServerNotification.json'].oneOf;
    [rows[60],rows[61]]=[rows[61],rows[60]];
    assert.throws(compare,/notification/);
  });
}
