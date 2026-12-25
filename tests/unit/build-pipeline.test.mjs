import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,rm,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const root=fileURLToPath(new URL('../..',import.meta.url)),harness=fileURLToPath(new URL('../build-pipeline.ps1',import.meta.url));
const full=['restore','npm','source','v8','cli','companions','source','bundle','doctor','contract'];
for(const engine of ['powershell.exe','pwsh.exe'])for(const scenario of ['success','restore-only','restore','npm','source','cli','companions','source-after','missing-binary','lock-after','bundle','contract','doctor','build-only','skip-bundle']){
 test(`actual setup/build wrapper ordering and failure propagation: ${scenario} (${engine})`,async t=>{
  assert(process.env.ARES_TEST_TEMP);await mkdir(process.env.ARES_TEST_TEMP,{recursive:true});const dir=await mkdtemp(join(process.env.ARES_TEST_TEMP,'pipeline-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  const result=spawnSync(engine,['-NoProfile','-NonInteractive','-File',harness,'-Root',dir,'-Public',root,'-Case',scenario],{encoding:'utf8',windowsHide:true,timeout:15000});
  assert.equal(result.error,undefined);assert.equal(result.status,0,result.stderr);const r=JSON.parse(result.stdout);
  const expected=scenario==='restore-only'?['restore']:scenario==='build-only'?full.filter(x=>x!=='contract'):scenario==='skip-bundle'?full.slice(2,7):['source-after','missing-binary','lock-after'].includes(scenario)?full.slice(0,7):scenario==='success'?full:full.slice(0,full.indexOf(scenario)+1);
  assert.deepEqual(r.trace,expected,r.error??'');assert.equal(r.modelCalls,0);assert.equal(r.desktopStarted,false);assert.equal(r.foreignBuildRecordPreserved,true,'existing Cargo evidence must survive every wrapper path');
  const marker={success:'DESKTOP_CONTRACT_VERIFIED','build-only':'BUNDLE_VERIFIED_DESKTOP_NOT_RUN','skip-bundle':'NATIVE_BUILT_ONLY','restore-only':'SOURCE_VERIFIED_ONLY'}[scenario];
  if(marker){
   assert.equal(r.error,null);assert.equal(r.output.trim(),marker);
   if(r.build)assert.equal(r.build.verification,marker);
  }else assert(r.error,'Failure must propagate');
  if(['cli','companions','source-after','missing-binary','lock-after'].includes(scenario)){assert.equal(r.build.status,'build_failed');assert.notEqual(r.build.exitCode,0);assert.deepEqual(r.build.binaries,[]);}
  if(['success','build-only','skip-bundle','bundle','contract','doctor'].includes(scenario)){
   const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
   assert.equal(r.build.schema,1);assert.equal(r.build.sourceVerifiedAfterBuild,true);
   assert.equal(r.build.lockSha256,sha(await readFile(join(dir,'patches/codex/upstream.lock.json'))));
   assert.equal(r.build.cargoLockSha256,sha('fixture lock'));
   assert.equal(r.build.cargoIncremental,'0');assert.equal(r.build.profile,'dev');assert.equal(r.build.jobs,2);
   const lock=JSON.parse((await readFile(join(dir,'patches/codex/upstream.lock.json'),'utf8')).replace(/^\uFEFF/,''));
   assert.equal(r.build.rustc,lock.build.rustcVersion);assert.equal(r.build.cargo,lock.build.cargoVersion);assert.equal(r.build.targetTriple,lock.build.target);
   assert.deepEqual(r.build.stages,[{name:'cli',exitCode:0},{name:'companions',exitCode:0}]);
   const names=['codex.exe','codex-code-mode-host.exe','codex-command-runner.exe','codex-windows-sandbox-setup.exe','codex-windows-sandbox-service.exe'];
   assert.deepEqual(r.build.binaries,names.map(name=>({name,sha256:sha('synthetic-'+name)})));
  }
  if(['bundle','contract','doctor'].includes(scenario))assert.equal(r.partialBundlePreserved,true);
  const post={success:'bundled_contract_verified','build-only':'bundled_contract_not_run','skip-bundle':'bundle_not_run',bundle:'bundle_failed',contract:'contract_failed',doctor:'bundle_failed'};
  if(post[scenario])assert.equal(r.build.postBuild,post[scenario]);
 });
}

for(const engine of ['powershell.exe','pwsh.exe']){
 for(const scenario of ['rust-empty','rust-existing','rust-install','rust-wrong']){
  test('isolated rustup home: '+scenario+' ('+engine+')',async()=>{
   assert(process.env.ARES_TEST_TEMP);
   const dir=await mkdtemp(join(process.env.ARES_TEST_TEMP,'rust-home-'));
   const result=spawnSync(engine,['-NoProfile','-NonInteractive','-File',harness,'-Root',dir,'-Public',root,'-Case',scenario],
     {encoding:'utf8',windowsHide:true,timeout:15000});
   assert.equal(result.error,undefined);assert.equal(result.status,0,result.stderr);
   const r=JSON.parse(result.stdout);
   assert.equal(r.toolchain,'unrelated-default');
   if(scenario==='rust-empty'||scenario==='rust-wrong'){
    assert.deepEqual(r.trace,['restore','which']);
    assert.match(r.error,scenario==='rust-empty'?/unavailable offline/:/differs from the build lock/);
    assert.equal(r.build,null);
   }else{
    assert.equal(r.error,null);
    const expected=scenario==='rust-existing'?['which']:['which','install','which'];
    assert.deepEqual(r.trace,['restore',...expected,...full.slice(1)]);
    assert.equal(r.build.verification,'DESKTOP_CONTRACT_VERIFIED');
   }
  });
 }
}

test('Windows workflow uses the dispatch disk limit on the workspace and reports the largest drive',async()=>{
 const yaml=await readFile(join(root,'.github/workflows/build-windows.yml'),'utf8');
 assert.match(yaml,/min_free_disk_gb:[\s\S]*?type: number\s+required: true\s+default: 32/);
 assert.match(yaml,/MIN_FREE_DISK_GB: \$\{\{ inputs\.min_free_disk_gb \}\}/);
 const step=yaml.match(/- name: Check workspace disk[^\n]*\n +run: \|\n((?: {10}[^\n]*\n)+)/);
 assert.ok(step);
 const command=`
 $ErrorActionPreference='Stop'
 function Get-PSDrive($PSProvider){
   if($PSProvider -ne 'FileSystem'){throw 'missing FileSystem provider'}
   [pscustomobject]@{Name=$PWD.Drive.Name;Free=32GB}
   [pscustomobject]@{Name='LargestFixture';Free=55GB}
 }
 function Get-CimInstance { [pscustomobject]@{TotalVisibleMemorySize=$ramKiB;FreePhysicalMemory=5000000} }
 function Get-Command($Name,$CommandType,$ErrorAction){[pscustomobject]@{Source=$Name;Version='fixture'}}
 $preflight={`+step[1]+`}
 $ramKiB=16MB
 $env:MIN_FREE_DISK_GB='32'
 & $preflight
 foreach($limit in '33','0','-1','bad','1.5','19'){
   $env:MIN_FREE_DISK_GB=$limit
   if($limit -eq '19'){$ramKiB=4MB}
   $failed=$false
   try { & $preflight } catch {
     if($_.Exception.Message -notmatch '^(Requires |min_free_disk_gb must)'){throw}
     $failed=$true
   }
   if(!$failed){throw "accepted invalid capacity: $limit"}
 }
 `;
 const run=spawnSync('pwsh.exe',['-NoProfile','-NonInteractive','-Command',command],{encoding:'utf8',windowsHide:true,timeout:15000});
 assert.equal(run.status,0,run.stderr);
 assert.match(run.stdout,/Largest=LargestFixture freeBytes=59055800320/);
 assert.match(run.stdout,/Workspace=\w+ freeBytes=34359738368 minimumGiB=32/);
});

for(const engine of ['powershell.exe','pwsh.exe']){
 for(const entry of ['setup','build-native']){
  test('V8 path budget before restore or build: '+entry+' ('+engine+')',()=>{
   const command=String.raw`
    $ErrorActionPreference='Stop'
    function Get-ItemPropertyValue($LiteralPath,$Name){
      if($Name -ne 'LongPathsEnabled' -or $LiteralPath -ne 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem'){return 0}
      if($policy -eq 'missing'){throw 'missing'}
      return $policy
    }
    Import-Module (Join-Path $PSHOME 'Modules/Microsoft.PowerShell.Utility/Microsoft.PowerShell.Utility.psd1') -ErrorAction Stop
    function New-Item {throw 'past-guard'}
    function Get-Command {throw 'past-guard'}
    $env:RUSTUP_HOME='C:\rust'
    foreach($policy in 0,1,2,'missing'){
      foreach($len in 10,11,12,67){
        $env:CARGO_HOME='C:\'+('a'*($len-3))
        $expected=if($len -le 11 -or $policy -eq 1){'^past-guard$'}else{"^CARGO_HOME length $len exceeds 11 .*subst"}
        try{ & $env:TEST_ENTRY -SourceDir $PWD.Path; throw 'accepted' }
        catch{ if($_.Exception.Message -notmatch $expected){throw} }
      }
    }
    '16 validated'
   `;
   const run=spawnSync(engine,['-NoProfile','-NonInteractive','-Command',command],
     {env:{...process.env,TEST_ENTRY:join(root,'scripts',entry+'.ps1')},encoding:'utf8',windowsHide:true,timeout:15000});
   assert.equal(run.status,0,run.stderr);
   assert.match(run.stdout,/16 validated/);
  });
 }
}
