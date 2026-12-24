import assert from 'node:assert/strict';
import {readFile,readdir,writeFile,lstat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {execFileSync} from 'node:child_process';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const effortMethod='turn/reasoningEffort/updated';
// Exact 0.167 insertions established from the four raw unequal exports. These
// are file/location/value exceptions, never a recursive name-based projection.
const notification={properties:{
 evaluatorMs:{format:'uint64',minimum:0,type:'integer'},fromEffort:{type:['string','null']},
 leaseSteps:{format:'uint32',minimum:0,type:'integer'},step:{format:'uint64',minimum:0,type:'integer'},
 threadId:{type:'string'},toEffort:{type:'string'},turnId:{type:'string'},
},required:['evaluatorMs','leaseSteps','step','threadId','toEffort','turnId'],type:'object'};
const notificationDocument={$schema:'http://json-schema.org/draft-07/schema#',...notification,title:'ReasoningEffortUpdatedNotification'};
const contextWindow={default:null,
 description:"Usable context tokens from this thread's resolved model and configuration. Includes the model's configured headroom; unknown metadata yields null.",
 format:'int64',type:['integer','null']};
const method=ref=>({properties:{method:{enum:[effortMethod],title:'Turn/reasoningEffort/updatedNotificationMethod',type:'string'},params:{$ref:ref}},
 required:['method','params'],title:'Turn/reasoningEffort/updatedNotification',type:'object'});
function at(root,path){
 let value=root;
 for(const key of path){assert(value&&typeof value==='object'&&Object.hasOwn(value,key),'Missing reviewed protocol location: /'+path.join('/'));value=value[key];}
 return value;
}
function removeExact(root,path,expected){
 assert.deepEqual(at(root,path),expected,'Unexpected extension value at /'+path.join('/'));
 delete at(root,path.slice(0,-1))[path.at(-1)];
}
function removeMethod(root,path,ref){
 const rows=at(root,path);
 assert(Array.isArray(rows)&&rows.length===87,'Unexpected notification inventory at /'+path.join('/'));
 assert.deepEqual(rows[64],method(ref),'Unexpected notification at /'+path.join('/')+'/64');
 rows.splice(64,1);
}
function withoutReviewedInsertions(name,value){
 const result=structuredClone(value);
 if(name==='ServerNotification.json'){
  removeExact(result,['definitions','ReasoningEffortUpdatedNotification'],notification);
  removeMethod(result,['oneOf'],'#/definitions/ReasoningEffortUpdatedNotification');
 }else if(name==='codex_app_server_protocol.schemas.json'){
  removeExact(result,['definitions','v2','ReasoningEffortUpdatedNotification'],notificationDocument);
  removeExact(result,['definitions','v2','ThreadStartResponse','properties','modelContextWindow'],contextWindow);
  removeMethod(result,['definitions','ServerNotification','oneOf'],'#/definitions/v2/ReasoningEffortUpdatedNotification');
 }else if(name==='codex_app_server_protocol.v2.schemas.json'){
  removeExact(result,['definitions','ReasoningEffortUpdatedNotification'],notificationDocument);
  removeExact(result,['definitions','ThreadStartResponse','properties','modelContextWindow'],contextWindow);
  removeMethod(result,['definitions','ServerNotification','oneOf'],'#/definitions/ReasoningEffortUpdatedNotification');
 }else if(name==='v2/ThreadStartResponse.json'){
  removeExact(result,['properties','modelContextWindow'],contextWindow);
 }
 return result;
}
const effort171Mode='ares-effort-notification-0.171';
const effortNotifications = new Map([
  ['ares-effort-notification-0.180', {count: 88, index: 61, version: '0.180', stable: 335, experimental: 501}],
  [effort171Mode, {count: 87, index: 60, version: '0.171', stable: 331, experimental: 483}],
  ['ares-effort-notification-0.177', {count: 88, index: 61, version: '0.177', stable: 333, experimental: 495}],
]);
const effortFiles=['ServerNotification.json','codex_app_server_protocol.schemas.json','codex_app_server_protocol.v2.schemas.json'];
function withoutEffortNotification(name,value,layout){
 const result=structuredClone(value);
 const removeEffortMethod=(path,ref)=>{
  const rows=at(result,path);
  assert(Array.isArray(rows)&&rows.length===layout.count+1,`Unexpected ${layout.version} notification inventory at /`+path.join('/'));
  assert.deepEqual(rows[layout.index],method(ref),`Unexpected ${layout.version} notification at /`+path.join('/')+ '/' + layout.index);
  rows.splice(layout.index,1);
 };
 if(name==='ServerNotification.json'){
  removeExact(result,['definitions','ReasoningEffortUpdatedNotification'],notification);
  removeEffortMethod(['oneOf'],'#/definitions/ReasoningEffortUpdatedNotification');
 }else if(name==='codex_app_server_protocol.schemas.json'){
  removeExact(result,['definitions','v2','ReasoningEffortUpdatedNotification'],notificationDocument);
  removeEffortMethod(['definitions','ServerNotification','oneOf'],'#/definitions/v2/ReasoningEffortUpdatedNotification');
 }else if(name==='codex_app_server_protocol.v2.schemas.json'){
  removeExact(result,['definitions','ReasoningEffortUpdatedNotification'],notificationDocument);
  removeEffortMethod(['definitions','ServerNotification','oneOf'],'#/definitions/ReasoningEffortUpdatedNotification');
 }
 return result;
}
export function compareProfile(desktop,candidate,{comparisonMode='ares-additive-0.167'}={}){
  if(comparisonMode==='exact-byte-identical'){
    assert.deepEqual([...candidate.keys()].sort(),[...desktop.keys()].sort(),'Exact protocol inventory mismatch');
    for(const [name,value]of desktop)assert.deepEqual(candidate.get(name),value,'Unexpected exact protocol difference: '+name);
    return {checked:desktop.size,candidateOnly:[],different:[]};
  }
  const layout=effortNotifications.get(comparisonMode);
  if(layout){
    const ownOnly=[...candidate.keys()].filter(key=>!desktop.has(key)).sort();
    assert.deepEqual([...desktop.keys()].filter(key=>!candidate.has(key)),[],'Candidate lacks Desktop schema files');
    assert.deepEqual(ownOnly,['v2/ReasoningEffortUpdatedNotification.json'],`Unexpected ${layout.version} candidate-only protocol files`);
    assert.deepEqual(candidate.get(ownOnly[0]),notificationDocument,`Unexpected ${layout.version} notification schema`);
    for(const name of effortFiles)assert(desktop.has(name),`Desktop lacks reviewed ${layout.version} protocol file: `+name);
    for(const [name,a]of desktop){
      if(effortFiles.includes(name)){
        const path=name==='ServerNotification.json'?['oneOf']:['definitions','ServerNotification','oneOf'];
        const rows=at(a,path);
        assert(Array.isArray(rows)&&rows.length===layout.count,`Unexpected Desktop ${layout.version} notification inventory`);
        assert.equal(at(rows[layout.index],['properties','method','enum'])[0],'thread/compacted',`Unexpected Desktop ${layout.version} insertion boundary`);
      }
      assert.deepEqual(withoutEffortNotification(name,candidate.get(name),layout),a,`Unexpected ${layout.version} protocol difference: `+name);
    }
    return {checked:desktop.size,candidateOnly:ownOnly,different:[...effortFiles].sort()};
  }
  assert.equal(comparisonMode,'ares-additive-0.167','Unreviewed protocol comparison mode');
  const ownOnly=[...candidate.keys()].filter(key=>!desktop.has(key)).sort();
  assert.deepEqual([...desktop.keys()].filter(key=>!candidate.has(key)),[],'Candidate lacks Desktop schema files');
  assert.deepEqual(ownOnly,['v2/ReasoningEffortUpdatedNotification.json'],'Unexpected candidate-only protocol files');
  assert.deepEqual(candidate.get(ownOnly[0]),notificationDocument,'Unexpected candidate-only notification schema');
  for(const name of ['ServerNotification.json','codex_app_server_protocol.schemas.json','codex_app_server_protocol.v2.schemas.json','v2/ThreadStartResponse.json'])
    assert(desktop.has(name),'Desktop lacks reviewed protocol file: '+name);
  const rows=[];
  for(const [name,a] of desktop){
    const b=candidate.get(name);
    assert.deepEqual(a,withoutReviewedInsertions(name,b),'Unexpected protocol difference: '+name);
    rows.push({path:name,equal:JSON.stringify(a)===JSON.stringify(b)});
  }
  return {checked:rows.length,candidateOnly:ownOnly,different:rows.filter(row=>!row.equal).map(row=>row.path).sort()};
}
export function compareExportProfile(desktop,candidate,{comparisonMode='ares-additive-0.167',profile}={}){
 const compared=compareProfile(desktop.files,candidate.files,{comparisonMode});
 if(comparisonMode==='exact-byte-identical')assert.deepEqual(candidate.inventory,desktop.inventory,'Exact raw schema inventories differ: '+profile);
 const layout=effortNotifications.get(comparisonMode);
 if(layout){
  const expected=['stable','experimental'].includes(profile) ? layout[profile] : null;
  assert(expected,'Explicit stable or experimental '+layout.version+' profile required');
  assert.equal(desktop.inventory.length,expected,'Incomplete Desktop '+layout.version+' schema inventory: '+profile);
  assert.equal(candidate.inventory.length,expected+1,'Incomplete candidate '+layout.version+' schema inventory: '+profile);
  const original=new Map(desktop.inventory.map(row=>[row.path,row]));
  for(const row of candidate.inventory){
   if(row.path==='v2/ReasoningEffortUpdatedNotification.json'||effortFiles.includes(row.path))continue;
   assert.deepEqual(row,original.get(row.path),'Untouched '+layout.version+' schema bytes changed: '+row.path);
  }
 }
 return {...compared,desktop:{sha256:desktop.sha256,files:desktop.inventory},candidate:{sha256:candidate.sha256,files:candidate.inventory}};
}
export async function schemaFiles(root){
  const state=await lstat(root);assert(state.isDirectory()&&!state.isSymbolicLink(),'Schema root must be an ordinary directory');
  const files=new Map(),inventory=[];
  async function visit(dir,prefix=''){
    for(const row of await readdir(dir,{withFileTypes:true})){
      const name=prefix+row.name,path=join(dir,row.name);
      assert(!row.isSymbolicLink(),'Schema inventory contains a link');
      if(row.isDirectory())await visit(path,name+'/');
      else if(row.isFile()&&row.name.endsWith('.json')){
        const bytes=await readFile(path);files.set(name,JSON.parse(bytes));inventory.push({path:name,bytes:bytes.length,sha256:hash(bytes)});
      }
    }
  }
  await visit(root);inventory.sort((a,b)=>a.path.localeCompare(b.path,'en'));
  return {files,inventory,sha256:hash(JSON.stringify(inventory))};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const {values}=parseArgs({options:Object.fromEntries(['evidence','desktop-native','candidate-native','out'].map(key=>[key,{type:'string'}]))});
  assert(Object.values(values).length===4,'Supply exact evidence/native/output paths');
  const lock=JSON.parse(await readFile(new URL('../patches/codex/upstream.lock.json',import.meta.url),'utf8'));
  const pinnedVersion = new Map([['ares-effort-notification-0.177','codex-cli 0.177.3'],['ares-effort-notification-0.180','codex-cli 0.180.0']]).get(lock.desktop.schemaComparison);
  const baseline = lock.desktop.sourceProtocolBaseline;
  if (pinnedVersion) {
    assert.equal(lock.nativeVersion, pinnedVersion, 'Unreviewed native contract version');
    assert.equal(baseline.packageVersion, lock.desktop.observedPackageVersion, 'Desktop baseline package mismatch');
    assert.equal(hash(await readFile(resolve(values['desktop-native']))), baseline.desktopNativeSha256, 'Desktop binary differs from the measured baseline');
  }
  let desktopReference=null;
  if(lock.desktop.schemaComparison===effort171Mode){
    assert.equal(lock.nativeVersion,'codex-cli 0.171.0-alpha.13.2','Unreviewed effort-notification native version');
    assert.equal(lock.desktop.observedPackageVersion,'26.1120.6357.0','Unreviewed effort-notification Desktop package');
    const entry=lock.desktop.protocolEvidence;
    assert.equal(entry.path,'patches/codex/desktop-26.1120.6357.0.protocol.json','Unreviewed Desktop reference path');
    const bytes=await readFile(new URL('../'+entry.path,import.meta.url));
    assert.equal(hash(bytes),entry.sha256,'Pinned Desktop reference hash mismatch');
    desktopReference=JSON.parse(bytes);
    assert.equal(desktopReference.packageVersion,lock.desktop.observedPackageVersion,'Pinned Desktop reference package mismatch');
    assert.equal(hash(await readFile(resolve(values['desktop-native']))),desktopReference.desktopNative.sha256,'Pinned Desktop binary mismatch');
  }
  const profiles={};
  for(const name of ['stable','experimental']){
    const desktop=await schemaFiles(join(values.evidence,'schema-desktop-'+name));
    const candidate=await schemaFiles(join(values.evidence,'schema-candidate-'+name));
    if (pinnedVersion) {
      assert.equal(desktop.sha256, baseline.profiles[name].desktop, 'Desktop export differs from the measured baseline: ' + name);
      assert.equal(candidate.sha256, baseline.profiles[name].candidate, 'Candidate export differs from the reconstructed source contract: ' + name);
    }
    if(desktopReference)assert.deepEqual(desktop.inventory,desktopReference.profiles[name].desktop.files,'Desktop export differs from pinned 0.171 inventory: '+name);
    profiles[name]=compareExportProfile(desktop,candidate,{comparisonMode:lock.desktop.schemaComparison,profile:name});
  }
  const version=p=>execFileSync(resolve(p),['--version'],{encoding:'utf8',windowsHide:true,timeout:10000}).trim();
  const desktopVersion=version(values['desktop-native']);
  if (pinnedVersion) assert.equal(desktopVersion,baseline.desktopNativeVersion,'Desktop version differs from the measured baseline');
  const candidateVersion=version(values['candidate-native']);
  assert.equal(candidateVersion,lock.nativeVersion,'Candidate native version differs from source lock');
  const proof={schema:1,status:'static_text_contract_checked',schemaComparison:lock.desktop.schemaComparison??'ares-additive-0.167',packageVersion:lock.desktop.observedPackageVersion,displayVersion:lock.desktop.observedVersion,
    desktopNative:{version:desktopVersion,sha256:hash(await readFile(values['desktop-native']))},
    candidateNative:{version:candidateVersion,sha256:hash(await readFile(values['candidate-native'])),sourceIdentity:lock.sourcePreparation.sourceContentSha256},profiles,
    limitations:['Static schemas are not GUI/provider acceptance.',effortNotifications.has(lock.desktop.schemaComparison)?'Only the exact effort-update notification is projected; all other contracts and untouched file bytes remain exact.':lock.desktop.schemaComparison==='exact-byte-identical'?'No Ares protocol extensions are projected; exact contract equality does not establish Ares feature completeness.':'Optional Ares modelContextWindow and effort-update notification are intentionally projected for comparison.','Physical Windows symlink acceptance and current-account policy behavior are separate.'],guiAcceptance:'NOT_RUN',modelCalls:0};
  await writeFile(resolve(values.out),JSON.stringify(proof,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify({status:proof.status,profiles:Object.fromEntries(Object.entries(profiles).map(([name,p])=>[name,{checked:p.checked,different:p.different}])),guiAcceptance:'NOT_RUN',modelCalls:0}));
}
