import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,lstatSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join,resolve,sep} from 'node:path';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export function readLineEndingOverlay(root,lock,base,modified){
 const spec=lock.sourcePreparation?.lineEndingOverlay;
 if(spec===undefined)return [];
 assert.equal(spec.path,'patches/codex/crlf-overlay-evidence.json','Unexpected line-ending overlay path');
 const bytes=readFileSync(join(root,spec.path));
 assert.equal(sha(bytes),spec.sha256,'Line-ending overlay checksum mismatch');
 const overlay=JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''));
 assert.equal(overlay.upstream,lock.commit,'Overlay upstream mismatch');
 assert.equal(overlay.preparedSourceIdentity,lock.sourcePreparation.sourceContentSha256,'Overlay source mismatch');
 const inputIdentity=Object.hasOwn(spec,'inputSourceIdentity')?spec.inputSourceIdentity:lock.sourcePreparation.reviewedPredecessorIdentity;
 assert.equal(overlay.previousSourceIdentity,inputIdentity,'Overlay predecessor mismatch');
 const rows=overlay.sqlLineEndingsOnly;
 assert(Array.isArray(rows)&&rows.length===spec.changedFileCount,'Overlay inventory mismatch');
 const seen=new Set();
 for(const row of rows){
  assert.match(row.path,/^codex-rs\/state\/(?:[a-z_]+\/)*[0-9]+_[a-z0-9_]+\.sql$/,'Unexpected overlay target');
  assert(!seen.has(row.path),'Duplicate overlay target');seen.add(row.path);
  assert.equal(base[row.path]?.sha256,row.priorSha256,'Overlay base content mismatch');
  assert.equal(modified[row.path]?.sha256,row.preparedSha256,'Overlay prepared content mismatch');
  assert.equal(base[row.path]?.mode,'100644','Overlay base mode mismatch');
  assert.equal(modified[row.path]?.mode,'100644','Overlay target mode mismatch');
  assert.notEqual(modified[row.path]?.state,'deleted','Overlay target deleted');
 }
 if(Object.hasOwn(spec,'inputSourceIdentity')){
  const inputs=new Map(rows.map(row=>[row.path,row.priorSha256]));
  const expected={...base,...modified};
  const regular=Object.keys(expected).filter(path=>expected[path].state!=='deleted'&&expected[path].mode!=='120000').sort();
  const identity=sha(regular.map(path=>path+'\0'+(inputs.get(path)??expected[path].sha256)+'\n').join(''));
  assert.equal(identity,inputIdentity,'Pre-overlay source inventory mismatch');
 }
 return rows;
}

export function applyLineEndingOverlay(source,rows){
 const owner=resolve(source),changed=[];
 for(const row of rows){
  const path=resolve(owner,row.path);
  assert(path.startsWith(owner+sep),'Overlay escaped source');
  let part=owner;
  for(const name of row.path.split('/')){
   part=join(part,name);assert(!lstatSync(part).isSymbolicLink(),'Overlay target is redirected');
  }
  const prior=readFileSync(path);
  assert.equal(sha(prior),row.priorSha256,'Overlay input bytes mismatch: '+row.path);
  const text=prior.toString('utf8');
  assert(Buffer.from(text,'utf8').equals(prior)&&!text.includes('\r'),'Overlay input must be exact UTF-8 LF text');
  const prepared=Buffer.from(text.replaceAll('\n','\r\n'),'utf8');
  assert.equal(sha(prepared),row.preparedSha256,'Overlay is not a line-ending-only conversion: '+row.path);
  writeFileSync(path,prepared);changed.push(row.path);
 }
 return changed;
}
