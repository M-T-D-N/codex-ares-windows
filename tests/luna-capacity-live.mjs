// Opt-in native RPC regression. Use dedicated, initialized app-servers only.
// This probe starts ephemeral threads but never sends a model turn.
import assert from 'node:assert/strict';
import {INSTRUCTIONS,evaluatorInputBudget} from '../src/luna/policy.mjs';

export async function verifyEvaluatorCapacity({evaluator,ordinary,cwd,isolation,provider}){
  const rows=[];
  async function checkThread(client,model,expectCapacity){
    const started=await client.rpc('thread/start',{
      model,modelProvider:provider,cwd,ephemeral:true,sandbox:'read-only',approvalPolicy:'never',
      baseInstructions:INSTRUCTIONS,developerInstructions:INSTRUCTIONS,config:isolation
    });
    const threadId=started.thread?.id;
    assert.ok(threadId);
    const row={threadId,role:client===evaluator?'evaluator':'ordinary',model:started.model,
      provider:started.modelProvider,present:Object.hasOwn(started,'modelContextWindow'),
      capacity:started.modelContextWindow??null,turnSent:false};
    rows.push(row);
    try{
      assert.equal(started.model,model);
      assert.equal(started.modelProvider,provider);
      assert.equal(Object.hasOwn(started.thread,'modelContextWindow'),false);
      assert.equal(row.present,expectCapacity,'Wrong capacity visibility for '+row.role+' / '+model);
      if(expectCapacity){
        const budget=evaluatorInputBudget(started);
        assert.ok(Number.isSafeInteger(row.capacity)&&row.capacity>0);
        assert.equal(budget.usableContextTokens,row.capacity);
        assert.ok(budget.maxTokens>0&&budget.maxTokens<row.capacity);
        row.maxTokens=budget.maxTokens;
        for(const value of [undefined,null,0,-1,0.5,'1234',Number.MAX_SAFE_INTEGER+1,1]){
          assert.throws(()=>evaluatorInputBudget({...started,modelContextWindow:value}),
            {category:'capacity_unavailable'});
        }
      }
    } finally {
      row.unsubscribe=(await client.rpc('thread/unsubscribe',{threadId})).status;
      assert.equal(row.unsubscribe,'unsubscribed');
    }
  }
  await checkThread(ordinary,'gpt-6-luna',false);
  await checkThread(evaluator,'gpt-6.3-astra',false);
  await checkThread(evaluator,'gpt-6-luna',true);
  return rows;
}
