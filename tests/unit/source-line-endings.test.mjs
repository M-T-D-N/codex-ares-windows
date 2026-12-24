import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {readLineEndingOverlay,applyLineEndingOverlay} from '../../scripts/source-line-endings.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
function fixture(t){
 assert(process.env.ARES_TEST_TEMP,'Task-owned test temp required');
 mkdirSync(process.env.ARES_TEST_TEMP,{recursive:true});
 const root=mkdtempSync(join(process.env.ARES_TEST_TEMP,'crlf-source-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const path='codex-rs/state/migrations/0001_threads.sql',prior=Buffer.from('CREATE TABLE example(id INTEGER);\n');
 const prepared=Buffer.from('CREATE TABLE example(id INTEGER);\r\n');
 const row={path,priorSha256:sha(prior),preparedSha256:sha(prepared)};
 const base={[path]:{mode:'100644',sha256:sha(prior)}},modified={[path]:{mode:'100644',sha256:sha(prepared)}};
 const overlay={upstream:'synthetic-base',previousSourceIdentity:'before',preparedSourceIdentity:'after',sqlLineEndingsOnly:[row]};
 const lock={commit:'synthetic-base',sourcePreparation:{sourceContentSha256:'after',reviewedPredecessorIdentity:'before',lineEndingOverlay:{path:'patches/codex/crlf-overlay-evidence.json',changedFileCount:1}}};
 mkdirSync(join(root,'patches/codex'),{recursive:true});mkdirSync(join(root,'source/codex-rs/state/migrations'),{recursive:true});
 const save=()=>{const bytes=Buffer.from(JSON.stringify(overlay));writeFileSync(join(root,lock.sourcePreparation.lineEndingOverlay.path),bytes);lock.sourcePreparation.lineEndingOverlay.sha256=sha(bytes);};
 save();writeFileSync(join(root,'source',path),prior);
 return {root,row,base,modified,overlay,lock,save,prior,prepared};
}
test('pinned SQL overlay changes only newline bytes and preserves manifest ownership',t=>{
 const f=fixture(t),rows=readLineEndingOverlay(f.root,f.lock,f.base,f.modified);
 assert.deepEqual(applyLineEndingOverlay(join(f.root,'source'),rows),[f.row.path]);
 assert.deepEqual(readFileSync(join(f.root,'source',f.row.path)),f.prepared);
 assert.throws(()=>applyLineEndingOverlay(join(f.root,'source'),rows),/input bytes mismatch/);
});
test('a new port binds its pre-overlay bytes independently of the historical protocol reference',t=>{
 const f=fixture(t),spec=f.lock.sourcePreparation.lineEndingOverlay;
 const identity=sha(f.row.path+'\0'+f.row.priorSha256+'\n');
 f.lock.sourcePreparation.reviewedPredecessorIdentity='earlier-protocol-reference';
 spec.inputSourceIdentity=identity;f.overlay.previousSourceIdentity=identity;f.save();
 assert.equal(readLineEndingOverlay(f.root,f.lock,f.base,f.modified).length,1);
 f.modified['new.rs']={mode:'100644',sha256:sha('new content')};
 assert.throws(()=>readLineEndingOverlay(f.root,f.lock,f.base,f.modified),/Pre-overlay source inventory/);
});
for(const [name,mutate]of [
 ['corrupt evidence',f=>writeFileSync(join(f.root,f.lock.sourcePreparation.lineEndingOverlay.path),'{}')],
 ['unexpected target',f=>{f.row.path='../outside.sql';f.save();}],
 ['duplicate target',f=>{f.overlay.sqlLineEndingsOnly.push({...f.row});f.lock.sourcePreparation.lineEndingOverlay.changedFileCount=2;f.save();}],
 ['mode drift',f=>{f.modified[f.row.path].mode='100755';}],
 ['unrelated prepared bytes',f=>{f.row.preparedSha256=sha('ALTER TABLE other;\r\n');f.modified[f.row.path].sha256=f.row.preparedSha256;f.save();}],
])test('SQL overlay rejects '+name,t=>{
 const f=fixture(t);mutate(f);
 assert.throws(()=>applyLineEndingOverlay(join(f.root,'source'),readLineEndingOverlay(f.root,f.lock,f.base,f.modified)));
});
