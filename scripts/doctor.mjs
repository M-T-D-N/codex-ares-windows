import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {verifyBundle} from './verify-bundle.mjs';
import {parseArgs} from 'node:util';

const root=fileURLToPath(new URL('..',import.meta.url));
const sha=data=>createHash('sha256').update(data).digest('hex');
const lock=JSON.parse(await readFile(join(root,'patches/codex/upstream.lock.json'),'utf8'));
if(sha(await readFile(join(root,'patches/codex/native.patch')))!==lock.patch.sha256)throw new Error('Native patch changed');
if(sha(await readFile(join(root,'package-lock.json')))!==lock.build.nodeLockSha256)throw new Error('Node lock changed');
if(lock.sourcePreparation.lineEndingOverlay){
 const {readLineEndingOverlay}=await import('./source-line-endings.mjs');
 const read=async p=>JSON.parse(await readFile(join(root,p),'utf8'));
 readLineEndingOverlay(root,lock,await read('patches/codex/base-files.json'),(await read('patches/codex/modified-files.json')).files);
}
const {values} = parseArgs({options:{'require-bundle':{type:'boolean'}}});
const result = await verifyBundle(root, lock, values['require-bundle']);
console.log(JSON.stringify({status:'pass', ...result, modelCalls:0, credentialRead:false,
  desktopStarted:false, guiCompatibility:'NOT_RUN_FOR_PUBLIC_BYTES'}));
