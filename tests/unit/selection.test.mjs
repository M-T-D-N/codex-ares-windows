import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveSelection, assertSameSelection} from '../../src/selection/selection.mjs';
import {startServices} from '../../src/selection/services.mjs';
import {syntheticCatalog} from '../synthetic-catalog.mjs';
import {randomUUID} from 'node:crypto';
const checkpoint=(alias,model,route='luna-continuous-1')=>({selectionAlias:alias,model,route,project:{rootUser:true}});
const supported = [
  ['Astra 6.2-Ares', 'gpt-6.2-astra'],
  ['Sol 6.2-Ares', 'gpt-6.2-sol'],
  ['Terra 6.1-Ares', 'gpt-6.1-terra'],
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
import {createHash} from 'node:crypto';
import {effortQuestion} from '../../src/luna/question.mjs';
test('Luna effort question preserves the frozen four-effort contract',()=>{
  const q=effortQuestion({supportedEfforts:['medium','high','xhigh','max']});
  assert.equal(createHash('sha256').update(JSON.stringify(q)).digest('hex'),'1fd3fa7c33cf534fc3976f474025c0d8ac656821b57139b153244400b1355105');
  assert.throws(()=>effortQuestion({supportedEfforts:[]}));
  assert.throws(()=>effortQuestion({supportedEfforts:['unknown']}));
});
