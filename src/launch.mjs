// Explicit candidate launch; only this process tree receives the native override.
import assert from 'node:assert/strict';
import {readFile, writeFile, mkdir, appendFile, realpath, lstat} from 'node:fs/promises';
import {createReadStream, openSync, closeSync} from 'node:fs';
import {createHash, randomBytes, randomUUID} from 'node:crypto';
import {spawn, execFile} from 'node:child_process';
import {promisify, parseArgs} from 'node:util';
import {resolve, join, dirname, basename, relative, isAbsolute, sep} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const execute = promisify(execFile);
const taskRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
async function digest(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}
export async function configureRuntimeTemp(ownerRoot) {
  const {buildEnvironment} = await import('./common/environment.mjs');
  const owner = resolve(ownerRoot);
  if ((await realpath(owner)).toLowerCase() !== owner.toLowerCase())
    throw new Error('Ares temporary files require an existing owner directory.');
  const tempDir = join(owner, 'temp');
  try {await mkdir(tempDir);}
  catch (error) {if (error.code !== 'EEXIST') throw error;}
  if (!(await lstat(tempDir)).isDirectory() ||
      (await realpath(tempDir)).toLowerCase() !== tempDir.toLowerCase())
    throw new Error('Ares temporary directory must not be redirected or a file.');
  process.env = buildEnvironment(process.env, {TEMP: tempDir, TMP: tempDir, TMPDIR: tempDir});
  return tempDir;
}
export function spawnDesktop(binary, args, env) {
  // Windows libuv must not place the user's Desktop in the supervisor's
  // kill-on-parent-exit job. Keep the child handle to observe normal app exit.
  return spawn(binary, args, {env, detached: process.platform === 'win32',
    windowsHide: false, stdio: 'ignore'});
}
export function spawnSupervisor(binary, args, env, stdoutPath, stderrPath) {
  const stdout = openSync(stdoutPath, 'wx');
  let stderr;
  try {
    stderr = openSync(stderrPath, 'wx');
    // The bridge must outlive the temporary PowerShell/package launch host.
    // A separate Windows process group also isolates its console control events.
    return spawn(binary, args, {env, detached: process.platform === 'win32',
      windowsHide: true, stdio: ['ignore', stdout, stderr]});
  } finally {
    closeSync(stdout);
    if (stderr !== undefined) closeSync(stderr);
  }
}
export async function finishSupervisor({services, app, reason, code, record,
  statusWrite, flushEvents, receipt, receiptPath, failures = [], writeReceipt = writeFile}) {
  const stoppingAt = new Date().toISOString();
  const failed = (phase, error) => {
    if (failures.length < 16) failures.push({time: new Date().toISOString(), phase,
      category: error?.category ?? error?.code ?? 'UNKNOWN'});
  };
  const save = async value => {
    try {await writeReceipt(receiptPath, JSON.stringify(value, null, 2) + '\n');}
    catch (error) {failed('receipt_write', error);}
  };
  record({type: 'supervisor_stopping', reason, code: code ?? null, stoppingAt});
  await save({...receipt, status: 'stopping', reason, code: code ?? null, stoppingAt});
  let cleanupConfirmed = true;
  try {await services.close();}
  catch (error) {cleanupConfirmed = false; failed('services_close', error);
    record({type: 'supervisor_cleanup_failed', category: error.category ?? error.code ?? 'UNKNOWN'});}
  try {await statusWrite;} catch (error) {failed('status_write', error);}
  if (!['desktop_exit', 'desktop_start_error'].includes(reason)) app?.unref();
  record({type: 'supervisor_stopped', reason,
    code: code || (cleanupConfirmed && failures.length === 0 ? 0 : 1), cleanupConfirmed});
  try {await flushEvents();} catch (error) {failed('event_flush', error);}
  // Flushing may append failures even when the queued writes catch their own errors.
  const exitCode = code || (cleanupConfirmed && failures.length === 0 ? 0 : 1);
  const result = {...receipt, status: cleanupConfirmed ? 'stopped' : 'cleanup_unconfirmed',
    reason, code: exitCode, stoppingAt, stoppedAt: new Date().toISOString(), cleanupConfirmed,
    failures: [...failures]};
  await save(result);
  if (failures.length) process.stderr.write('Ares shutdown failures: ' +
    JSON.stringify(failures) + '\n');
  return {...result, code: result.code || (failures.length ? 1 : 0)};
}
export function validateCompanionRelease(manifest) {
  const required = ['codex-code-mode-host.exe', 'codex-command-runner.exe', 'codex-windows-sandbox-setup.exe'];
  if (/^0\.162\./.test(manifest.native?.sourceRelease ?? '') || ['0.163.0','0.164.0-alpha.11.1','0.165.0','0.166.0-alpha.5.1','0.167.0-alpha.3.2','0.167.0-alpha.4.1','0.171.0-alpha.13.2','0.177.3','0.180.0'].includes(manifest.native?.sourceRelease))
    required.push('codex-windows-sandbox-service.exe');
  if (!Array.isArray(manifest.companions) || manifest.companions.length !== required.length ||
      required.some(name => manifest.companions.filter(a => basename(a.path).toLowerCase() === name).length !== 1) ||
      manifest.companions.some(a => a.sourceRelease !== manifest.native.sourceRelease || dirname(a.path) !== dirname(manifest.native.path)))
    throw new Error('Candidate companion release combination is invalid.');
}
export function validateSidecarInventory(manifest,expected){
  assert(Array.isArray(expected)&&expected.length>0,'Locked sidecar inventory is required');
  assert(expected.every(path=>typeof path==='string'&&/^src\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.mjs$/.test(path)),'Invalid locked sidecar path');
  assert.equal(new Set(expected).size,expected.length,'Duplicate locked sidecar path');
  assert(Array.isArray(manifest.sidecar),'Sidecar inventory is required');
  assert.deepEqual(manifest.sidecar.map(row=>row.path).sort(),[...expected].sort(),'Sidecar set differs from locked runtime sources');
}
export async function verifyCandidateArtifacts(root,manifest,expectedSidecar){
  validateSidecarInventory(manifest,expectedSidecar);
  const primary=[manifest.native,...manifest.companions,...manifest.sidecar,...(manifest.evaluatorSources??[])];
  const all=[...primary,...(manifest.runtimeDependencies??[])];
  const paths=all.map(row=>{
    assert(row&&typeof row.path==='string'&&!isAbsolute(row.path)&&!row.path.includes('\\')&&!row.path.split('/').some(part=>part==='..'||part==='.'||part===''||/[<>:"|?*\x00-\x1f]/.test(part)||/[. ]$/.test(part)),'Invalid artifact path');
    const path=resolve(root,row.path);
    assert(path.toLowerCase().startsWith((resolve(root)+'\\').toLowerCase())||path.startsWith(resolve(root)+'/'),'Artifact escapes candidate root');
    return path;
  });
  assert.equal(new Set(paths.map(path=>path.toLowerCase())).size,paths.length,'Duplicate candidate artifact');
  const owner=resolve(root);
  assert.equal((await realpath(owner)).toLowerCase(),owner.toLowerCase(),'Candidate root must not be redirected');
  async function verifyOne(i){
    let current=owner;
    for(const component of relative(owner,paths[i]).split(sep)){
      current=join(current,component);
      const info=await lstat(current);
      assert(!info.isSymbolicLink(),'Candidate artifact must not be redirected');
    }
    assert.equal((await realpath(paths[i])).toLowerCase(),paths[i].toLowerCase(),'Candidate artifact must not be redirected');
    assert((await lstat(paths[i])).isFile(),'Candidate artifact must be a regular file');
    assert(/^[a-f0-9]{64}$/.test(all[i].sha256),'Invalid artifact fingerprint');
    assert.equal(await digest(paths[i]),all[i].sha256,'Candidate artifact hash mismatch');
  }
  // Keep executable reads serial. Drain each dependency batch, including on
  // failure, then surface the first failure in manifest order before proceeding.
  for(let i=0;i<primary.length;i++)await verifyOne(i);
  const batchSize=4;
  for(let i=primary.length;i<all.length;i+=batchSize){
    const batch=paths.slice(i,i+batchSize).map((_,offset)=>verifyOne(i+offset));
    const failure=(await Promise.allSettled(batch)).find(result=>result.status==='rejected');
    if(failure)throw failure.reason;
  }
  return all.length;
}
// Desktop reads organization policy before starting its normal app-server.
// A valid version/hash alone does not establish support for this CLI contract.
export function validateStartupConfigSupport(help) {
  const options = new Set(String(help).match(/--[a-z][a-z-]*/g) ?? []);
  const required = ['--print-startup-config', '--startup-client-info', '--startup-sign-out'];
  if (required.some(option => !options.has(option)))
    throw new Error('Candidate lacks the Desktop startup policy query contract. No Desktop was started.');
}
// Capability check under the exact Ares child environment, before Desktop exists.
export function validateAresFeatureSupport(output) {
  const lines = String(output).split(/\r?\n/).map(line => line.trim().split(/\s+/));
  for (const name of ['step_model_switching', 'reasoning_effort_override']) {
    const rows = lines.filter(fields => fields[0] === name);
    if (rows.length !== 1 || rows[0].length < 3 || rows[0].at(-1) !== 'true')
      throw new Error('Ares requires enabled native generation features. No Desktop was started.');
  }
}
export async function spawnAresDesktop({binary, desktopPath, env, services, record,
  flushEvents, checkStock, executeNative = execute, spawnChild = spawnDesktop}) {
  let featuresReady = false;
  try {
    const result = await executeNative(binary, ['features', 'list'], {env, windowsHide: true, timeout: 15000});
    validateAresFeatureSupport(result.stdout);
    featuresReady = true;
    const stock = await checkStock();
    assert(stock.path && env.CODEX_TPP_LOCAL_EXECUTOR_CLI_PATH === stock.path && env.CODEX_CLI_PATH === binary);
  } catch {
    let cleanupConfirmed = true;
    try { await services.close(); } catch { cleanupConfirmed = false; }
    record(featuresReady
      ? {type: 'startup_executor_rejected', category: 'local_work_binding', cleanupConfirmed}
      : {type: 'startup_features_rejected', category: 'ares_feature_prerequisite', cleanupConfirmed});
    try { await flushEvents(); } catch { /* Preserve failure; no Desktop can start. */ }
    if (featuresReady) throw new Error('Local Work executable binding changed. No Desktop was started.');
    throw new Error('Ares native generation features are unavailable or disabled. No Desktop was started.');
  }
  return spawnChild(desktopPath, [], env);
}
export async function verifyLocalExecutor(binding, baseline, hashFile = digest) {
  const stock = binding.localExecutor;
  const expected = join(dirname(binding.desktop.path), 'resources', 'codex.exe');
  assert(isAbsolute(expected) && stock?.path === expected && binding.packageVersion === baseline.packageVersion,
    'Local Work executable path or package changed');
  assert(/^[a-f0-9]{64}$/.test(stock.sha256) && stock.sha256 === baseline.desktopNativeSha256,
    'Local Work executable differs from locked Desktop');
  assert((await lstat(expected)).isFile() && (await realpath(expected)).toLowerCase() === expected.toLowerCase()
    && await hashFile(expected) === stock.sha256, 'Local Work executable changed');
  return stock;
}
export async function launch({trialStatus = null, executeNative = execute, hashStock = digest} = {}) {
  const {values} = parseArgs({options: {
    manifest: {type: 'string'}, 'desktop-binding': {type: 'string'},
    'run-dir': {type: 'string'}, activate: {type: 'boolean', default: false},
    'detach-supervisor': {type: 'boolean', default: false}, 'invocation-id': {type: 'string'}
  }});
  if (process.platform !== 'win32' || !values.manifest || !values['desktop-binding'] || !values['run-dir'])
    throw new Error('Use scripts/start.ps1 on Windows.');
  if(values.activate&&!/^[a-f0-9]{32}$/.test(values['invocation-id']??''))
    throw new Error('Activation requires the exact packaged launch invocation.');
  const manifestPath = resolve(values.manifest), bindingPath = resolve(values['desktop-binding']);
  const manifestBytes=await readFile(manifestPath);
  const manifest = JSON.parse(manifestBytes.toString('utf8'));
  const lockPath=join(taskRoot,'patches/codex/upstream.lock.json'),lockBytes=await readFile(lockPath);
  const lock=JSON.parse(lockBytes.toString('utf8'));
  const pinnedArtifacts=structuredClone(manifest);
  const recheckRuntime=async()=>{
    assert.deepEqual(await readFile(manifestPath),manifestBytes,'Manifest changed while starting');
    assert.deepEqual(await readFile(lockPath),lockBytes,'Source lock changed while starting');
    await verifyCandidateArtifacts(taskRoot,pinnedArtifacts,lock.runtimeSourceFiles);
  };
  const artifactCount=await verifyCandidateArtifacts(taskRoot,manifest,lock.runtimeSourceFiles);
  for (const artifact of [manifest.native, ...manifest.companions, ...manifest.sidecar, ...(manifest.evaluatorSources ?? []), ...(manifest.runtimeDependencies ?? [])]) artifact.path = resolve(taskRoot, artifact.path);
  manifest.statusServicePath = resolve(taskRoot, manifest.statusServicePath);
  const binding = JSON.parse((await readFile(bindingPath, 'utf8')).replace(/^\uFEFF/, ''));
  const runDir = resolve(values['run-dir']);
  if (!runDir.toLowerCase().startsWith((taskRoot + '\\').toLowerCase()))
    throw new Error('Run directory must stay in the candidate owner folder.');
  validateCompanionRelease(manifest);
  if (!manifest.sidecar?.some(a => resolve(a.path) === fileURLToPath(import.meta.url)))
    throw new Error('Manifest does not identify this launcher.');
  // The service binding is part of the hash-checked runtime.
  if (!manifest.statusServicePath || !manifest.sidecar.some(a => resolve(a.path) === resolve(manifest.statusServicePath)))
    throw new Error('Status service binding is not in the verified manifest.');
  if (binding.packageName !== 'OpenAI.Codex' || !binding.registeredForCurrentUser ||
      await digest(binding.desktop.path) !== binding.desktop.sha256)
    throw new Error('Registered Desktop binding changed. Run scripts/start.ps1 again.');
  const checkStock = () => verifyLocalExecutor(binding, lock.desktop.sourceProtocolBaseline, hashStock);
  const localExecutor = await checkStock();
  // Local helpers execute only after the exact inventory, bytes and Desktop binding pass.
  await recheckRuntime();
  const [{storageEnvironment,validateStorageReadback},{logEvent},{desktopEnvironment,withoutCliOverrides}]=await Promise.all([
    import('./common/storage-roots.mjs'),import('./common/logging.mjs'),import('./common/environment.mjs')
  ]);
  await configureRuntimeTemp(taskRoot);
  const version = (await executeNative(manifest.native.path, ['--version'], {windowsHide: true, timeout: 10000})).stdout.trim();
  if (version !== manifest.native.version) throw new Error('Candidate native version mismatch.');
  const startupHelp = await executeNative(manifest.native.path, ['app-server', '--help'], {windowsHide: true, timeout: 10000});
  validateStartupConfigSupport(startupHelp.stdout);
  const storageEnv=withoutCliOverrides(storageEnvironment(manifest,process.env));
  if(manifest.runtimeStorageRoots!==undefined){
    const roots=await executeNative(manifest.native.path,['app-server','--print-startup-config','--include-storage-roots'],
      {env:storageEnv,windowsHide:true,timeout:30000});
    validateStorageReadback(manifest,roots.stdout);
  }
  if (!values.activate) {
    console.log(JSON.stringify({status: 'preflight_only', version, artifactsChecked: artifactCount,
      desktopVersion: binding.packageVersion, localExecutor, registeredCoreSuppressedByCliOverride: true, startupConfigSupported: true, desktopStarted: false}));
    return;
  }
  const ps = (await execute('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    `Get-CimInstance Win32_Process -Filter "Name = 'ChatGPT.exe'" | Select-Object ProcessId,ExecutablePath,CommandLine | ConvertTo-Json -Compress`],
    {windowsHide: true, timeout: 10000})).stdout.trim();
  if ((ps ? [JSON.parse(ps)].flat() : []).some(p => !p.CommandLine?.includes(' --type=')))
    throw new Error('Close the existing Codex normally before candidate activation. No process was stopped.');
  if (values['detach-supervisor']) {
    const stdout = join(taskRoot, basename(runDir) + '.supervisor.stdout.log');
    const stderr = join(taskRoot, basename(runDir) + '.supervisor.stderr.log');
    const child = spawnSupervisor(process.execPath, [fileURLToPath(import.meta.url),
      '--manifest', manifestPath, '--desktop-binding', bindingPath,
      '--run-dir', runDir, '--activate', '--invocation-id',values['invocation-id']], process.env, stdout, stderr);
    await new Promise((resolve, reject) => {child.once('spawn', resolve); child.once('error', reject);});
    child.unref();
    console.log(JSON.stringify({status: 'supervisor_started', pid: child.pid,
      stdout, stderr, runDir, persistentUntilDesktopExit: true}));
    return;
  }
  await mkdir(runDir, {recursive: false});
  const marker = '[ARES-PILOT:' + randomUUID() + ']', token = randomBytes(32).toString('base64url');
  const eventPath = join(runDir, 'sidecar-events.jsonl'), nativeTracePath = join(runDir, 'native-events.jsonl');
  const receiptPath = join(runDir, 'run.json'), statusPath = join(runDir, 'status.json');
  let eventWrites = Promise.resolve();
  const failures = [];
  const record = e => { eventWrites = eventWrites.then(() => appendFile(eventPath, JSON.stringify(logEvent(e)) + '\n'))
    .catch(error => {if (failures.length < 16) failures.push({time: new Date().toISOString(),
      phase: 'event_write', category: error.code ?? 'io'});}); };
  const evaluatorCwd = join(taskRoot, 'evaluator-cwd');
  await mkdir(evaluatorCwd, {recursive: true});
  // Detect an overlapping update before service activation. This is not an
  // atomic filesystem snapshot or a protection against a hostile writer.
  await recheckRuntime();
  const {startServices} = await import(pathToFileURL(resolve(manifest.statusServicePath)).href);
  await recheckRuntime();
  const launchId = randomUUID();
  const services = await startServices({binary: manifest.native.path, evaluatorCwd, token, launchId, record,env:storageEnv,
    configRevision: manifest.sourceIdentitySha256});
  const env = desktopEnvironment(storageEnv, manifest.native.path, localExecutor.path, {
    CODEX_STEP_CONTROLLER_LAUNCH_ID: launchId,
    CODEX_STEP_CONTROLLER_TCP: '127.0.0.1:' + services.bridge.address.port,
    CODEX_STEP_CONTROLLER_TOKEN: token, CODEX_STEP_CONTROLLER_PILOT_MARKER: marker,
    CODEX_STEP_CONTROLLER_TRACE_PATH: nativeTracePath, CODEX_STEP_CONTROLLER_ADVICE_MODE: 'luna-continuous-1'
  }, {remove: ['CODEX_STEP_CONTROLLER_ADVICE_MODE', 'CODEX_STEP_CONTROLLER_PILOT_MARKER', 'CODEX_LUNA_EVALUATOR', 'CODEX_JEV_MAIN_ROUTES']});
  const app = await spawnAresDesktop({binary: manifest.native.path, desktopPath: binding.desktop.path,
    env, services, record, flushEvents: () => eventWrites, executeNative, checkStock});
  const appEnded = new Promise(resolve => {
    app.once('error', () => resolve({reason: 'desktop_start_error', code: 1}));
    app.once('exit', code => resolve({reason: 'desktop_exit', code}));
  });
  let identities = '';
  try {identities = (await execute('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    `Get-CimInstance Win32_Process -Filter "ProcessId = ${process.pid} OR ProcessId = ${app.pid ?? 0}" | Select-Object ProcessId,ParentProcessId,CreationDate,CommandLine,ExecutablePath | ConvertTo-Json -Compress`],
    {windowsHide: true, timeout: 10000})).stdout.trim();}
  catch (error) {failures.push({time: new Date().toISOString(), phase: 'identity_query', category: error.code ?? 'UNKNOWN'});}
  const receipt = {schema: 1, mode: 'explicit-model-route', status: 'starting', marker, version,
    launchId,invocationId:values['invocation-id'],
    localExecutor, registeredCoreSuppressedByCliOverride: true,
    manifestPath, bindingPath, eventPath, nativeTracePath, statusPath,
    supervisor: {pid: process.pid, parentPid: process.ppid, argv: process.argv},
    desktop: {pid: app.pid, path: binding.desktop.path}, processIdentities: identities ? JSON.parse(identities) : [],
    startedAt: new Date().toISOString(), persistentUntilDesktopExit: true, trial: trialStatus !== null,
    desktopLifetime: process.platform === 'win32' ? 'detached_from_supervisor_job' : 'inherited'};
  try {
    await writeFile(receiptPath, JSON.stringify(receipt, null, 2) + '\n', {flag: 'wx'});
    await writeFile(join(taskRoot, 'current-run.json'), JSON.stringify({runDir, receiptPath, statusPath,
      launchId,invocationId:values['invocation-id']}, null, 2) + '\n');
  } catch (error) {
    failures.push({time: new Date().toISOString(), phase: 'activation_receipt', category: error.code ?? 'UNKNOWN'});
    const result = await finishSupervisor({services, app, reason: 'activation_receipt_failed', code: 1,
      record, statusWrite: Promise.resolve(), flushEvents: () => eventWrites, receipt, receiptPath, failures});
    process.exitCode = result.code; return;
  }
  let stopping = false, statusWrite = Promise.resolve();
  const writeStatus = () => { statusWrite = statusWrite.then(() => writeFile(statusPath,
    JSON.stringify({...services.status(), time: new Date().toISOString(), launchId,
      invocationId:values['invocation-id'], trial: trialStatus?.() ?? null}, null, 2) + '\n'))
    .catch(error => record({type: 'status_write_failed', category: error.code ?? 'io'})); };
  writeStatus();
  const timer = setInterval(writeStatus, 2000);
  async function stop(reason, code) {
    if (stopping) return;
    stopping = true; clearInterval(timer);
    const result = await finishSupervisor({services, app, reason, code, record,
      statusWrite, flushEvents: () => eventWrites, receipt, receiptPath, failures});
    process.exitCode = result.code;
  }
  appEnded.then(({reason, code}) => stop(reason, code));
  process.once('SIGINT', () => void stop('supervisor_interrupt', 0));
  process.once('SIGTERM', () => void stop('supervisor_terminate', 0));
  console.log(JSON.stringify({receiptPath, statusPath, version, desktopVersion: binding.packageVersion}));
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await launch();
