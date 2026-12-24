import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveSelection, assertSameSelection} from '../../src/selection/selection.mjs';
import {startServices} from '../../src/selection/services.mjs';
import {syntheticCatalog} from '../synthetic-catalog.mjs';
import {createHash, randomUUID} from 'node:crypto';
import {effortQuestion} from '../../src/luna/question.mjs';
const checkpoint=(alias,model,route='luna-continuous-1')=>({selectionAlias:alias,model,route,project:{rootUser:true}});
const supported = [
  ['Astra 6.2-Ares', 'gpt-6.2-astra'],
  ['Sol 6.2-Ares', 'gpt-6.2-sol'],
  ['Terra 6.1-Ares', 'gpt-6.1-terra'],
  ['Astra 6.3-Ares', 'gpt-6.3-astra'],
];
test('only supported Ares selections enroll and retain the selected Main', () => {
  for (const [alias, model] of supported) {
    const p = checkpoint(alias, model);
    const selected = resolveSelection(p);
    assert.deepEqual(selected, {alias, model, route: 'luna-continuous-1'});
    assert.doesNotThrow(() => assertSameSelection(p, selected));
    assert.throws(() => resolveSelection({...p, route: 'jev-main-1'}));
    assert.throws(() => resolveSelection({...p, model: 'gpt-6-luna'}));
    assert.throws(() => resolveSelection({...p, project: {rootUser: false}}));
    assert.throws(() => resolveSelection(checkpoint(model, model)));
    for (const [otherAlias, otherModel] of supported.filter(([other]) => other !== alias)) {
      assert.throws(() => resolveSelection(checkpoint(alias, otherModel)));
      assert.throws(() => assertSameSelection(checkpoint(otherAlias, otherModel), selected));
    }
  }
});
test('only literal string aliases can select a route', () => {
  for (const [alias, model] of supported) {
    for (const invalid of [[alias], [[alias]], {alias}, null, false]) {
      assert.throws(() => resolveSelection(checkpoint(invalid, model)), /Unsupported or mismatched/);
    }
  }
});
test('retired aliases do not enroll with their former base or a new base', () => {
  for (const [alias, former] of [
    ['Astra-Jev', 'gpt-6-astra'], ['Sol-Jev', 'gpt-6-sol'],
    ['Sol 6.1-Ares', 'gpt-6.1-sol'], ['Sol61-Ares', 'gpt-6.1-sol'],
    ['Astra-Jev-Main', 'gpt-6-astra'], ['Sol-Jev-Main', 'gpt-6-sol'],
    ['Luna-Jev', 'gpt-6-luna'], ['constructor', 'gpt-6-luna'], ['__proto__', 'gpt-6-luna'],
  ]) {
    for (const model of [former, ...supported.map(([, base]) => base)]) {
      for (const route of ['jev-main-1', 'luna-continuous-1']) {
        assert.throws(() => resolveSelection(checkpoint(alias, model, route)));
      }
    }
  }
});
test('startup retains no Jev service or model turn after synthetic capability discovery',async t=>{
  syntheticCatalog(t);
  const events=[];
  const service=await startServices({binary:'not-started.exe',evaluatorCwd:process.cwd(),token:'test-token'.repeat(4),launchId:randomUUID(),record:e=>events.push(e),configRevision:'retirement-test'});
  try{
    const state=service.status();
    assert.equal(state.luna.decisionSource,'llm/luna');
    assert.equal(state.luna.productionCallLimit,null);
    assert.equal(Object.hasOwn(service,'jev'),false);
    assert.equal(Object.hasOwn(state,'jev'),false);
    assert.deepEqual(state.luna.targets,[]);
  } finally {await service.close();}
  assert.equal(events.some(e=>e.type==='evaluator_turn_start_sent'),false);
});
test('a failed route binding releases the owner and the next connection can reclaim it', async t => {
  syntheticCatalog(t);
  let refuse = true;
  const service = await startServices({
    binary: 'not-started.exe', evaluatorCwd: process.cwd(), token: 'test-token'.repeat(4),
    launchId: randomUUID(), configRevision: 'binding-test',
    record(event) {
      if (event.type === 'route_bound' && refuse) throw new Error('test binding failure');
    },
  });
  t.after(() => service.close());
  const p = {
    ...checkpoint('Sol 6.2-Ares', 'gpt-6.2-sol'), type: 'checkpoint', protocol: 4,
    threadId: 'thread', turnId: 'turn', step: 1, connectionEpoch: 'first',
    adviceBasis: {ownerId: 'owner', acceptedInputRevision: 1, settingsRevision: 1},
    project: {rootUser: true, cwd: process.cwd(), workspaceRoots: []},
    supportedEfforts: ['medium'], context: {
      schema: 'CODEX_STEP_CONTROLLER_CONTEXT_V3', publicNotes: [], recentToolCalls: [],
    },
  };
  const bind = frame => service.bridge.controllerForCheckpoint(frame);
  await assert.rejects(bind(p), /test binding failure/);
  assert.equal(service.status().luna.targets[0]?.connected ?? false, false);
  refuse = false;
  const resumed = {...p, connectionEpoch: 'second'};
  const controller = await bind(resumed);
  try {
    await assert.rejects(controller.handle({...resumed, selectionAlias: [p.selectionAlias]}), /Unsupported/);
    assert.equal((await controller.handle(resumed)).reason, 'manual_owner');
    const {targets} = service.status().luna;
    assert.equal(targets.length, 1);
    assert.equal(targets[0].connected, true);
    assert.equal(targets[0].mainModel, p.model);
    assert.equal(targets[0].selectionAlias, p.selectionAlias);
    assert.equal(targets[0].route, p.route);
  } finally { controller.close(); }
  assert.equal(service.status().luna.targets[0].connected, false);
});
test('Luna effort question preserves the frozen four-effort contract',()=>{
  const q=effortQuestion({supportedEfforts:['medium','high','xhigh','max']});
  assert.equal(createHash('sha256').update(JSON.stringify(q)).digest('hex'),'1fd3fa7c33cf534fc3976f474025c0d8ac656821b57139b153244400b1355105');
  assert.throws(()=>effortQuestion({supportedEfforts:[]}));
  assert.throws(()=>effortQuestion({supportedEfforts:['unknown']}));
});
