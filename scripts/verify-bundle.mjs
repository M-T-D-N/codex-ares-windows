import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFile,lstat,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {verifyCandidateArtifacts,validateCompanionRelease} from '../src/launch.mjs';

const sha=data=>createHash('sha256').update(data).digest('hex');
export async function verifyBundle(owner, locked, required, run = execFileSync) {
  const dir = join(owner, 'bundle');
  let info;
  try {
    info = await lstat(dir);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    if (required) throw new Error('Required bundle is missing');
    return {bundle: 'not_built', version: null};
  }
  assert(info.isDirectory() && !info.isSymbolicLink(), 'Invalid bundle directory');
  const file = join(dir, 'candidate.json');
  assert((await lstat(file)).isFile(), 'Invalid bundle manifest');
  const manifest = JSON.parse(await readFile(file, 'utf8'));
  const names = ['codex.exe', ...locked.companions.map(item => item.name)];
  assert(names.length === 5 && new Set(names).size === 5 &&
    names.every(name => /^[a-z0-9-]+\.exe$/.test(name)), 'Invalid native inventory');
  const binaries = [manifest.native, ...manifest.companions];
  assert.deepEqual(binaries.map(item => item.path), names.map(name => 'bundle/' + name), 'Unexpected bundle paths');
  assert.deepEqual((await readdir(dir, {recursive:true})).filter(name => /\.exe$/i.test(name)).sort(),
    [...names].sort(), 'Unexpected executable inventory');
  assert.deepEqual(manifest.nativeBuild.binaries, binaries.map(({sha256}, i) => ({name:names[i], sha256})),
    'Build fingerprints differ');
  assert.equal(manifest.native.sourceRelease, locked.nativeVersion.replace(/^codex-cli /, ''), 'Native release differs');
  assert.equal(manifest.native.version, locked.nativeVersion, 'Manifest version differs');
  assert.equal(manifest.nativeBuild.lockSha256, sha(await readFile(join(owner,'patches/codex/upstream.lock.json'))), 'Build lock differs');
  assert(Array.isArray(manifest.runtimeDependencies) && manifest.runtimeDependencies.length, 'Missing runtime dependencies');
  validateCompanionRelease(manifest);
  await verifyCandidateArtifacts(owner, manifest, locked.runtimeSourceFiles);
  const version = run(join(dir, 'codex.exe'), ['--version'], {
    encoding:'utf8', windowsHide:true, timeout:15000
  }).trim();
  assert.equal(version, locked.nativeVersion, 'Native version differs');
  return {bundle:'verified', version};
}
