import test from 'node:test';
import assert from 'node:assert/strict';
import {validateCompanionRelease} from '../../src/launch.mjs';
const names=['codex-code-mode-host.exe','codex-command-runner.exe','codex-windows-sandbox-setup.exe'];
function fixture(release, service=false) {
  return {native:{path:'D:/example/candidate/codex.exe',sourceRelease:release},
    companions:[...names,...(service?['codex-windows-sandbox-service.exe']:[])].map(name=>({path:'D:/example/candidate/'+name,sourceRelease:release}))};
}
test('existing 0.160 release still requires its frozen three companions',()=>{
  validateCompanionRelease(fixture('0.160.0'));
  assert.throws(()=>validateCompanionRelease(fixture('0.160.0',true)),/release combination/);
});
test('0.162 includes same-source sandbox service and rejects incomplete set',()=>{
  validateCompanionRelease(fixture('0.162.0-alpha.2',true));
  assert.throws(()=>validateCompanionRelease(fixture('0.162.0-alpha.2')),/release combination/);
});
for(const mode of ['mixed-release','different-directory','duplicate','extra']) {
  test('0.162 rejects '+mode,()=>{
    const manifest=fixture('0.162.0-alpha.2',true);
    if(mode==='mixed-release')manifest.companions[3].sourceRelease='0.160.0';
    if(mode==='different-directory')manifest.companions[3].path='D:/example/other/codex-windows-sandbox-service.exe';
    if(mode==='duplicate')manifest.companions[3].path=manifest.companions[0].path;
    if(mode==='extra')manifest.companions.push({...manifest.companions[3],path:'D:/example/candidate/unknown.exe'});
    assert.throws(()=>validateCompanionRelease(manifest),/release combination/);
  });
}
test('exact 0.163.0 requires all four same-source companions',()=>{
  validateCompanionRelease(fixture('0.163.0',true));
  assert.throws(()=>validateCompanionRelease(fixture('0.163.0')),/release combination/);
});
for(const mode of ['mixed-release','different-directory','duplicate','wrong-name','extra']) {
  test('0.163.0 rejects '+mode,()=>{
    const manifest=fixture('0.163.0',true);
    if(mode==='mixed-release')manifest.companions[3].sourceRelease='0.162.0';
    if(mode==='different-directory')manifest.companions[3].path='D:/example/other/codex-windows-sandbox-service.exe';
    if(mode==='duplicate')manifest.companions[3].path=manifest.companions[0].path;
    if(mode==='wrong-name')manifest.companions[3].path='D:/example/candidate/unknown.exe';
    if(mode==='extra')manifest.companions.push({...manifest.companions[3],path:'D:/example/candidate/unknown.exe'});
    assert.throws(()=>validateCompanionRelease(manifest),/release combination/);
  });
}
test('four-companion allowance does not extend beyond exact 0.163.0',()=>{
  for(const release of ['0.163.0-alpha.1','0.163.1','0.164.0']) {
    assert.throws(()=>validateCompanionRelease(fixture(release,true)),/release combination/);
  }
});

test('exact0.164.0-alpha.11.1 requires four same-source companions',()=>{
  validateCompanionRelease(fixture('0.164.0-alpha.11.1',true));
  assert.throws(()=>validateCompanionRelease(fixture('0.164.0-alpha.11.1')),/release combination/);
  for(const release of ['0.164.0-alpha.11.2','0.164.0','0.164.1'])assert.throws(()=>validateCompanionRelease(fixture(release,true)),/release combination/);
  const mixed=fixture('0.164.0-alpha.11.1',true);mixed.companions[3].sourceRelease='0.163.0';
  assert.throws(()=>validateCompanionRelease(mixed),/release combination/);
});


test('exact 0.165.0 requires four matching companions and keeps adjacent versions guarded',()=>{
  validateCompanionRelease(fixture('0.165.0',true));
  assert.throws(()=>validateCompanionRelease(fixture('0.165.0')),/release combination/);
  for(const release of ['0.165.0-alpha.1','0.165.1','0.166.0'])
    assert.throws(()=>validateCompanionRelease(fixture(release,true)),/release combination/);
  for(const mode of ['mixed-release','different-directory','duplicate','wrong-name','extra']) {
    const manifest=fixture('0.165.0',true);
    if(mode==='mixed-release')manifest.companions[3].sourceRelease='0.164.0-alpha.11.1';
    if(mode==='different-directory')manifest.companions[3].path='D:/example/other/codex-windows-sandbox-service.exe';
    if(mode==='duplicate')manifest.companions[3].path=manifest.companions[0].path;
    if(mode==='wrong-name')manifest.companions[3].path='D:/example/candidate/unknown.exe';
    if(mode==='extra')manifest.companions.push({...manifest.companions[3],path:'D:/example/candidate/unknown.exe'});
    assert.throws(()=>validateCompanionRelease(manifest),/release combination/,mode);
  }
});

test('exact 0.166.0-alpha.5.1 requires four matching companions and keeps adjacent versions guarded',()=>{
  validateCompanionRelease(fixture('0.166.0-alpha.5.1',true));
  assert.throws(()=>validateCompanionRelease(fixture('0.166.0-alpha.5.1')),/release combination/);
  for(const release of ['0.166.0-alpha.5','0.166.0-alpha.5.2','0.166.0','0.166.1'])
    assert.throws(()=>validateCompanionRelease(fixture(release,true)),/release combination/);
  for(const mode of ['mixed-release','different-directory','duplicate','wrong-name','extra']) {
    const manifest=fixture('0.166.0-alpha.5.1',true);
    if(mode==='mixed-release')manifest.companions[3].sourceRelease='0.165.0';
    if(mode==='different-directory')manifest.companions[3].path='D:/example/other/codex-windows-sandbox-service.exe';
    if(mode==='duplicate')manifest.companions[3].path=manifest.companions[0].path;
    if(mode==='wrong-name')manifest.companions[3].path='D:/example/candidate/unknown.exe';
    if(mode==='extra')manifest.companions.push({...manifest.companions[3],path:'D:/example/candidate/unknown.exe'});
    assert.throws(()=>validateCompanionRelease(manifest),/release combination/,mode);
  }
});

// Exact current native release; adjacent builds remain unreviewed.
test('exact 0.167.0-alpha.3.2 requires four matching companions',()=>{
  validateCompanionRelease(fixture('0.167.0-alpha.3.2',true));
  assert.throws(()=>validateCompanionRelease(fixture('0.167.0-alpha.3.2')),/release combination/);
  for(const release of ['0.167.0-alpha.3.1','0.167.0-alpha.3.3','0.167.0'])assert.throws(()=>validateCompanionRelease(fixture(release,true)),/release combination/);
  for(const mode of ['mixed-release','different-directory','duplicate','wrong-name','extra']){
    const manifest=fixture('0.167.0-alpha.3.2',true);
    if(mode==='mixed-release')manifest.companions[3].sourceRelease='0.166.0-alpha.5.1';
    if(mode==='different-directory')manifest.companions[3].path='D:/example/other/codex-windows-sandbox-service.exe';
    if(mode==='duplicate')manifest.companions[3].path=manifest.companions[0].path;
    if(mode==='wrong-name')manifest.companions[3].path='D:/example/candidate/unknown.exe';
    if(mode==='extra')manifest.companions.push({...manifest.companions[3],path:'D:/example/candidate/extra.exe'});
    assert.throws(()=>validateCompanionRelease(manifest),/release combination/,mode);
  }
});

// Exact current release; adjacent unknown releases remain outside the service allowance.
test('preliminary 0.171.0-alpha.13.2 admits only four same-release companions',()=>{
  const release='0.171.0-alpha.13.2';
  validateCompanionRelease(fixture(release,true));
  assert.throws(()=>validateCompanionRelease(fixture(release)),/release combination/);
  for(const adjacent of ['0.171.0-alpha.13.1','0.171.0-alpha.13.3','0.171.0'])
    assert.throws(()=>validateCompanionRelease(fixture(adjacent,true)),/release combination/);
  const mixed=fixture(release,true);mixed.companions[3].sourceRelease='0.167.0-alpha.4.1';
  assert.throws(()=>validateCompanionRelease(mixed),/release combination/);
});
test('exact 0.167.0-alpha.4.1 requires all four same-source companions',()=>{
  validateCompanionRelease(fixture('0.167.0-alpha.4.1',true));
  assert.throws(()=>validateCompanionRelease(fixture('0.167.0-alpha.4.1')),/release combination/);
  for(const release of ['0.167.0-alpha.4.2','0.167.0-alpha.5','0.167.0','0.168.0'])
    assert.throws(()=>validateCompanionRelease(fixture(release,true)),/release combination/);
});
for(const mode of ['mixed-release','different-directory','duplicate','wrong-name','extra']) {
 test('0.167.0-alpha.4.1 rejects '+mode,()=>{
  const manifest=fixture('0.167.0-alpha.4.1',true);
  if(mode==='mixed-release')manifest.companions[3].sourceRelease='0.167.0-alpha.3.2';
  if(mode==='different-directory')manifest.companions[3].path='D:/example/other/codex-windows-sandbox-service.exe';
  if(mode==='duplicate')manifest.companions[3].path=manifest.companions[0].path;
  if(mode==='wrong-name')manifest.companions[3].path='D:/example/candidate/unknown.exe';
  if(mode==='extra')manifest.companions.push({...manifest.companions[3],path:'D:/example/candidate/extra.exe'});
  assert.throws(()=>validateCompanionRelease(manifest),/release combination/);
 });
}
