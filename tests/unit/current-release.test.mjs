import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateCompanionRelease} from '../../src/launch.mjs';
import {validateRequiredEvidence} from '../../src/luna/policy.mjs';
test('0.162 companion set is complete and release-matched',()=>{
 const names=['codex-code-mode-host.exe','codex-command-runner.exe','codex-windows-sandbox-setup.exe','codex-windows-sandbox-service.exe'];
 const manifest={native:{sourceRelease:'0.162.0-alpha.17.2',path:'bundle/codex.exe'},companions:names.map(n=>({path:'bundle/'+n,sourceRelease:'0.162.0-alpha.17.2'}))};
 validateCompanionRelease(manifest);assert.throws(()=>validateCompanionRelease({...manifest,companions:manifest.companions.slice(0,3)}));
});
test('missing current task evidence is rejected before evaluator allocation',()=>{
 assert.throws(()=>validateRequiredEvidence({context:{}}),e=>e.category==='required_evidence_missing');
 validateRequiredEvidence({context:{originalTurnPrompt:'synthetic goal',latestUserPrompt:'synthetic correction'}});
});
test('context diagnostics cross package boundary as one UUID',()=>{
 const s=readFileSync(new URL('../../scripts/start.ps1',import.meta.url),'utf8');
 assert.match(s,/ContextTraceThreadId must be one exact/);assert.ok(s.includes("$packagedArgs+=' -ContextTraceThreadId '+$ContextTraceThreadId"));
 assert.ok(s.includes('$env:CODEX_CONTEXT_TRACE_THREAD_ID=$ContextTraceThreadId'));
});
test('launcher admits the four locked companions for the current candidate', () => {
  const lock = JSON.parse(readFileSync(new URL('../../patches/codex/upstream.lock.json', import.meta.url), 'utf8'));
  const release = lock.nativeVersion.replace(/^codex-cli /, '');
  const companions = lock.companions.map(({name}) => ({path: 'bundle/' + name, sourceRelease: release}));
  const manifest = {native: {path: 'bundle/codex.exe', sourceRelease: release}, companions};
  assert.equal(companions.length, 4);
  validateCompanionRelease(manifest);
  for (const missing of companions) {
    assert.throws(() => validateCompanionRelease({...manifest, companions: companions.filter(c => c !== missing)}), /release combination/);
  }
  const mixed = companions.map((c, i) => i === 0 ? {...c, sourceRelease: '0.177.2'} : c);
  assert.throws(() => validateCompanionRelease({...manifest, companions: mixed}), /release combination/);
});
