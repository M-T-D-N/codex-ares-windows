import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const script=fileURLToPath(new URL('../backend-discovery.ps1',import.meta.url));
for(const engine of ['powershell.exe','pwsh.exe'])test('public bounded backend discovery and current-run binding ('+engine+')',()=>{
 const result=spawnSync(engine,['-NoProfile','-NonInteractive','-File',script],{encoding:'utf8',windowsHide:true,timeout:30000});
 assert.equal(result.error,undefined);assert.equal(result.status,0,result.stderr);
 assert.match(result.stdout,/PASS [0-9]+ synthetic checks; host/);
 assert.match(result.stdout,/no operating actions or model calls/);
});
