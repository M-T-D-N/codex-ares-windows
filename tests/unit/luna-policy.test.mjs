import test from 'node:test';
import assert from 'node:assert/strict';
import {countTokens} from 'gpt-tokenizer/encoding/o200k_base';
import {evaluationInput as prepareInput,evaluatorInputBudget,validateJudgment} from '../../src/luna/policy.mjs';
import {preview,projectEvidence} from '../../src/common/evidence.mjs';
import {ContinuousService} from '../../src/luna/continuous.mjs';
import {hash} from '../../src/common/hash.mjs';

const tokens=text=>countTokens(text,{disallowedSpecial:new Set()});
// Fixture contract, not a claim about the current account's remote catalog.
const capacity={model:'gpt-6-luna',modelProvider:'openai',modelContextWindow:258400};
const evaluationInput=(p,options={})=>prepareInput(p,{capacity,...options});
function checkpoint(context={}){
  return {protocol:4,type:'checkpoint',threadId:'task',turnId:'turn',step:1,connectionEpoch:'epoch',
    model:'gpt-6.2-sol',supportedEfforts:['medium','high','xhigh','max'],currentEffort:'xhigh',
    adviceBasis:{ownerId:'owner',acceptedInputRevision:0,settingsRevision:0},
    project:{rootUser:true,cwd:'D:/project',workspaceRoots:['D:/project']},
    context:{schema:'CODEX_STEP_CONTROLLER_CONTEXT_V3',scope:'native_retained_history',
      originalTurnPrompt:'Fix the local parser; preserve its output contract.',
      latestUserPrompt:'Fix the local parser; preserve its output contract.',
      priorUserPrompts:[],publicNotes:[],recentToolCalls:[],...context}};
}
const tool=(n,input,output)=>({historyIndex:n,callId:'call-'+n,name:'exec_command',namespace:null,
  input,outputs:[{historyIndex:n+1,text:output,success:false,nativeTokenLimit:2000}]});

test('current goals stay whole, exact duplicate uses a reference, source remains untouched',()=>{
  const p=checkpoint(),before=structuredClone(p),result=evaluationInput(p),state=JSON.parse(result.input).state;
  assert.equal(state.originalTask,p.context.originalTurnPrompt);
  assert.equal(state.latestUserPrompt.sameTextAs,'originalTask');
  assert.equal(state.coverage.currentUserRequestsComplete,true);
  assert.equal(result.stats.latestUserPromptSha256,hash(p.context.latestUserPrompt));
  assert.deepEqual(p,before);
});

test('every six-step sequence of three requests is recoverable without granting authority',()=>{
  const alphabet=['Check only','Pause','Revisit'];
  for(let bits=0;bits<729;bits++){
    const prior=Array.from({length:6},(_,i)=>alphabet[Math.floor(bits/3**i)%3]);
    const state=JSON.parse(evaluationInput(checkpoint({priorUserPrompts:prior})).input).state;
    const rows=state.priorUserPrompts,byId=new Map(rows.map(r=>[r.sourceIndex,r.text]));
    assert.equal(state.coverage.priorUserRequests.orderComplete,true);
    assert.equal(state.coverage.priorUserRequests.orderScope,'native_retained_history.priorUserPrompts');
    assert.deepEqual(state.priorUserPromptOrder.map(i=>byId.get(i)),prior);
    for(const r of rows){
      assert.equal(r.sourceIndex,prior.indexOf(r.text));
      assert.equal(r.lastSourceIndex??r.sourceIndex,prior.lastIndexOf(r.text));
      assert.equal(r.source,'native_retained_history.user_request');
    }
  }
});
test('a recently repeated request survives trimming alongside the first retained request',()=>{
  const prior=Array.from({length:224},(_,i)=>'Q'+i+' avoid applying work to any shared instance without checking pending local interactions and the selected target user profile.');
  prior.push(prior[1]);
  const r=evaluationInput(checkpoint({priorUserPrompts:prior}));
  const state=JSON.parse(r.input).state,history=state.coverage.priorUserRequests;
  assert.equal(state.priorUserPrompts[0].text,prior[0]);
  assert.ok(state.priorUserPrompts.some(row=>row.sourceIndex===1 && row.lastSourceIndex===224));
  assert.ok(history.omittedCount>0 && !history.complete);
  assert.equal(history.orderComplete,false);
  assert.equal(state.priorUserPromptOrder,undefined);
  assert.ok(r.stats.localTokens<=r.stats.targetTokens);
});
test('oversized repetition metadata cannot displace unique text or claim complete ordering',()=>{
  const prior=Array.from({length:6000},(_,i)=>i%2?'X':'Y');
  const state=JSON.parse(evaluationInput(checkpoint({priorUserPrompts:prior})).input).state;
  assert.equal(state.priorUserPrompts.length,2);
  assert.equal(state.coverage.priorUserRequests.orderComplete,false);
  assert.equal(state.coverage.priorUserRequests.complete,false);
  assert.equal(state.priorUserPromptOrder,undefined);
});
test('filtered current text cannot be reclassified as a historical authorization',()=>{
  const p=checkpoint({originalTurnPrompt:'Original',latestUserPrompt:'Now',
     priorUserPrompts:['A','Original','A','Now'],taskSource:{originalTask:'native_user_input',latestUserPrompt:'native_task_delivery'}});
  const state=JSON.parse(evaluationInput(p).input).state;
  assert.equal(state.coverage.priorUserRequests.currentDuplicatesRemoved,2);
  assert.equal(state.coverage.priorUserRequests.orderComplete,false);
  assert.equal(state.priorUserPromptOrder,undefined);
  assert.equal(state.taskSource.latestUserPrompt,'native_task_delivery');
  assert.equal(state.latestUserPrompt,'Now');
});
test('when results are omitted, only observed output statuses are counted, never inferred from text',()=>{
  const calls=Array.from({length:6},(_,i)=>tool(i*2,'test','private log: failed\n'.repeat(80)));
  for(const [i,c] of calls.entries())c.outputs[0].success=[false,true,null,null,true,true][i];
  calls[2].outputs=[];
  const p=checkpoint({recentToolCalls:calls,omittedOlderToolCalls:12});
  const result=evaluationInput(p,{targetTokens:1350});
  const s=JSON.parse(result.input).state;
  assert.ok(s.recentToolCalls.length<6);
  const omitted=calls.slice(0,6-s.recentToolCalls.length);
  const flags=omitted.flatMap(c=>c.outputs.map(o=>o.success));
  assert.deepEqual(s.coverage.omittedToolResults,{
    observedSuccess:flags.filter(x=>x===true).length,observedFailure:flags.filter(x=>x===false).length,
    unknown:flags.filter(x=>x==null).length,withoutOutput:omitted.filter(c=>!c.outputs.length).length});
  assert.equal(s.coverage.olderToolCallsOmitted,12+omitted.length);
  assert.ok(result.stats.localTokens<=1350);
  assert.equal(JSON.stringify(s.coverage).includes('private log'),false);
});

test('distinct steering and small old constraints survive exact deduplication',()=>{
  const p=checkpoint({latestUserPrompt:'Only investigate; do not publish.',
    priorUserPrompts:['Never delete original data.','Never delete original data.'],
    publicNotes:[{historyIndex:9,kind:'assistant_message',text:'Still need the failing parser case.'}]});
  const state=JSON.parse(evaluationInput(p).input).state;
  assert.equal(state.latestUserPrompt,p.context.latestUserPrompt);
  assert.equal(state.priorUserPrompts.length,1);
  assert.equal(state.priorUserPrompts[0].text,'Never delete original data.');
  assert.equal(state.coverage.priorUserRequests.duplicateCount,1);
  assert.equal(state.coverage.priorUserRequests.complete,true);
});

test('large retained history fits while explicitly recording incomplete evidence',()=>{
  const p=checkpoint({priorUserPrompts:Array.from({length:90},(_,n)=>
    `Request ${n}. `+'old difficult constraint and data '.repeat(700)+` End ${n}.`),
    publicNotes:Array.from({length:20},(_,n)=>({historyIndex:n,kind:'assistant_message',
      text:`Phase ${n}: `+'verified work '.repeat(500)}))});
  const before=hash(p.context),result=evaluationInput(p),state=JSON.parse(result.input).state;
  assert.ok(result.stats.localTokens<=12000);
  assert.equal(state.coverage.priorUserRequests.sourceCount,90);
  assert.equal(state.coverage.priorUserRequests.complete,false);
  assert.ok(state.coverage.priorUserRequests.truncatedCount>0||state.coverage.priorUserRequests.omittedCount>0);
  assert.equal(hash(p.context),before);
  assert.equal(state.originalTask,p.context.originalTurnPrompt);
});

test('six huge tool inputs and results are bounded with paired success and source provenance',()=>{
  const p=checkpoint({recentToolCalls:Array.from({length:6},(_,n)=>tool(n,
    'BEGIN '+JSON.stringify({script:'large source fragment '.repeat(5000)})+' END',
    'FAIL: mismatch '+ 'large result '.repeat(5000)+' END'))});
  const result=evaluationInput(p),state=JSON.parse(result.input).state;
  assert.ok(result.stats.localTokens<=12000);
  assert.equal(state.recentToolCalls.length,6);
  for(let n=0;n<6;n++){
    const call=state.recentToolCalls[n];
    assert.equal(call.callId,'call-'+n);assert.equal(call.outputs[0].success,false);
    assert.ok(tokens(call.input)+tokens(call.outputs[0].text)<=1000);
    assert.equal(call.inputTruncation.sourceSha256,hash(p.context.recentToolCalls[n].input));
    assert.ok(call.input.includes('middle omitted'));
  }
  assert.equal(state.coverage.toolInputPreviewsTruncated,true);
});

test('Unicode previews respect both exact token and byte limits including omission marker',()=>{
  const text='START🙂 '+ '한국어 日本語 中文 🧑‍💻 '.repeat(2000)+' END🙂';
  for(const [bytes,budget] of [[256,64],[1024,180],[4000,1000]]){
    const view=preview(text,bytes,budget);
    assert.ok(Buffer.byteLength(view)<=bytes);assert.ok(tokens(view)<=budget);
    assert.ok(view.includes('middle omitted'));assert.ok(view.startsWith('START'));
    assert.ok(!/[\uD800-\uDBFF]$|^[\uDC00-\uDFFF]/u.test(view));
  }
});

test('large current goal is never silently reduced to fit the soft target',()=>{
  const goal='Irreducible current request: '+ 'constraint '.repeat(15000);
  const p=checkpoint({originalTurnPrompt:goal,latestUserPrompt:goal});
  const result=evaluationInput(p),state=JSON.parse(result.input).state;
  assert.equal(state.originalTask,goal);
  assert.ok(result.stats.localTokens>12000);assert.ok(result.stats.localTokens<=28000);
  assert.equal(state.coverage.currentUserRequestsComplete,true);
});

test('current request above the former 28k guard survives whole under resolved Luna capacity',()=>{
  const goal='constraint '.repeat(40000);
  const p=checkpoint({originalTurnPrompt:goal,latestUserPrompt:goal}),before=structuredClone(p);
  const result=evaluationInput(p);
  assert.ok(result.stats.localTokens>28000);
  assert.equal(JSON.parse(result.input).state.originalTask,goal);
  assert.deepEqual(p,before);
  assert.equal(result.stats.inputBudget.model,'gpt-6-luna');
  assert.equal(result.stats.inputBudget.modelProvider,'openai');
  assert.ok(result.stats.localTokens<result.stats.maxTokens);
});

test('actual smaller capacity rejects oversized current goals before a model call',()=>{
  const goal='constraint '.repeat(40000);
  assert.throws(()=>evaluationInput(checkpoint({originalTurnPrompt:goal,latestUserPrompt:goal}),
    {capacity:{...capacity,modelContextWindow:32000}}),
    e=>e.category==='input_oversize'&&e.localTokens>e.maxTokens);
  assert.throws(()=>evaluationInput(checkpoint({latestUserPrompt:''})),
    e=>e.category==='required_evidence_missing');
});

test('long note packing preserves the first and an uninterrupted newest suffix',()=>{
  for(const n of [63,64,65,160,768]){
    const notes=Array.from({length:n},(_,i)=>({
      historyIndex:998+i,kind:'assistant_message',phase:'commentary',
      text:'event '+i+' "sourceIndex":0, 12345 '+(i%2?'한국어 😀':'establish')
    }));
    const p=checkpoint({publicNotes:notes}),before=hash(p);
    const result=evaluationInput(p),state=JSON.parse(result.input).state;
    const kept=state.publicNotes,coverage=state.coverage.publicNotes;
    assert.ok(kept.length>1 && kept.length<n);
    assert.deepEqual(kept.map(e=>e.text),[notes[0],...notes.slice(1-kept.length)].map(e=>e.text));
    assert.equal(coverage.omittedCount,n-kept.length);
    assert.equal(coverage.complete,false);
    assert.equal(result.stats.localTokens,tokens(result.input));
    assert.ok(result.stats.localTokens<=result.stats.targetTokens);
    assert.equal(hash(p),before);
  }
});

test('large preview retains the exact Unicode windows and final token budget',()=>{
  const edges=['😃'.repeat(500),'e\u0301'.repeat(500),'establish'.repeat(100)];
  for(const edge of edges){
    const small=edge+'x'.repeat(4000)+edge;
    const large=edge+'x'.repeat(1048576)+edge;
    const view=preview(large,256,256);
    assert.equal(view,preview(small,256,256));
    assert.ok(view.includes('middle omitted'));
    assert.ok(Buffer.byteLength(view)<=256 && tokens(view)<=256);
    assert.equal(view.isWellFormed(),true);
  }
});

test('long prior requests preserve native source indices, including duplicate gaps',()=>{
  const prior=Array.from({length:120},(_,i)=>'Requirement '+i+' — check boundary');
  prior.splice(3,0,prior[2]);
  const state=JSON.parse(evaluationInput(checkpoint({priorUserPrompts:prior}),{targetTokens:3000}).input).state;
  assert.equal(state.priorUserPrompts[0].sourceIndex,0);
  assert.equal(state.priorUserPrompts.at(-1).sourceIndex,prior.length-1);
  for(const row of state.priorUserPrompts)assert.equal(row.text,prior[row.sourceIndex]);
  assert.equal(state.coverage.priorUserRequests.duplicateCount,1);
  assert.ok(state.coverage.priorUserRequests.omittedCount>0);
});

test('unverified, malformed and wrong-model capacity cannot enlarge admission',()=>{
  for(const value of [undefined,{...capacity,modelContextWindow:null},{...capacity,modelContextWindow:NaN},
    {...capacity,modelContextWindow:Infinity},{...capacity,modelContextWindow:1},
    {...capacity,modelContextWindow:32000.5},{...capacity,model:'gpt-6.2-astra'},
    {...capacity,modelProvider:''}])
    assert.throws(()=>prepareInput(checkpoint(),{capacity:value}),e=>e.category==='capacity_unavailable');
  const budget=evaluatorInputBudget(capacity);
  assert.equal(budget.usableContextTokens,258400);
  assert.ok(budget.framingReserveTokens>=4096);
  assert.equal(budget.maxTokens+budget.framingReserveTokens,258400);
});

test('legacy projector does not alter input unless the Luna-only option is supplied',()=>{
  const context=checkpoint({recentToolCalls:[tool(1,'original input '.repeat(2000),'short output')]}).context;
  assert.equal(projectEvidence(context).state.recentToolCalls[0].input,context.recentToolCalls[0].input);
  assert.ok(projectEvidence(context,{maxInputTokens:100}).state.recentToolCalls[0].input.length<
    context.recentToolCalls[0].input.length);
});

test('same turn continues fresh evaluation past the external trial budgets',async()=>{
  let calls=0;
  const service=new ContinuousService({evaluator:{async evaluate(request){
    const snapshot=request.prepare(capacity);
    calls++;assert.ok(snapshot.stats.localTokens<=12000);
    return {text:JSON.stringify({action:'recommend',effort:calls%2?'medium':'xhigh',reason:'Fixture only.'})};
  },async close(){}},record:()=>{}});
  for(let n=1;n<=43;n++){
    const p=checkpoint();p.step=n;p.connectionEpoch='epoch-'+n;
    p.context.publicNotes=[{historyIndex:n,kind:'assistant_message',text:'Fresh phase '+n}];
    const connection=service.controller(p),reply=await connection.handle(p);
    assert.equal(reply.type,'decision');assert.equal(reply.effort,n%2?'medium':'xhigh');
    connection.close();
  }
  assert.equal(calls,43);assert.equal(service.status().productionCallLimit,null);
  await service.close();
});

test('oversize fallback is context scoped and a corrected next generation evaluates',async()=>{
  let prepared=0,modelCalls=0;
  const service=new ContinuousService({evaluator:{async evaluate(request){
    prepared++;request.prepare({...capacity,modelContextWindow:prepared===1?32000:258400});modelCalls++;
    return {text:JSON.stringify({action:'recommend',effort:'medium',reason:'Fixture.'})};
  },async close(){}},record:()=>{}});
  const goal='constraint '.repeat(40000),p=checkpoint({originalTurnPrompt:goal,latestUserPrompt:goal});
  let connection=service.controller(p),reply=await connection.handle(p);connection.close();
  assert.equal(reply.type,'degraded');assert.equal(reply.reason,'input_oversize');
  assert.equal(modelCalls,0);
  const next=checkpoint({originalTurnPrompt:goal,latestUserPrompt:goal+'\nAlso verify the updated bound.'});
  next.step=2;next.connectionEpoch='next';
  connection=service.controller(next);reply=await connection.handle(next);connection.close();
  assert.equal(reply.type,'decision');assert.equal(reply.effort,'medium');
  assert.equal(prepared,2);assert.equal(modelCalls,1);
  await service.close();
});

test('missing capacity uses recovery cooldown rather than permanently disabling the turn',async()=>{
  let now=0,attempts=0;
  const service=new ContinuousService({clock:()=>now,waitMs:1000,evaluator:{async evaluate(request){
    attempts++;request.prepare(attempts===1?{...capacity,modelContextWindow:null}:capacity);
    return {text:JSON.stringify({action:'recommend',effort:'xhigh',reason:'Fixture.'})};
  },async close(){}},record:()=>{}});
  const p=checkpoint();let connection=service.controller(p);
  const failed=await connection.handle(p);connection.close();
  assert.equal(failed.reason,'capacity_unavailable');
  assert.equal(service.status().targets[0].suspendedReason,null);
  now=1001;p.step=2;p.connectionEpoch='retry';connection=service.controller(p);
  const recovered=await connection.handle(p);connection.close();
  assert.equal(recovered.type,'decision');assert.equal(recovered.effort,'xhigh');
  assert.equal(attempts,2);await service.close();
});

test('effort schema and unsupported effort rejection remain unchanged',()=>{
  assert.equal(validateJudgment({action:'recommend',effort:'xhigh',reason:'Enough.'},['high','xhigh']).effort,'xhigh');
  assert.throws(()=>validateJudgment({action:'recommend',effort:'max',reason:'Enough.'},['high']),
    e=>e.category==='invalid_judgment');
});

test('Terra checkpoint reaches Luna and capture using only the advertised policy intersection',async()=>{
  const p={...checkpoint(),model:'gpt-6.1-terra',supportedEfforts:['low','medium','high','xhigh','ultra']};
  const events=[];
  const service=new ContinuousService({record:e=>events.push(e),evaluator:{async evaluate({prepare}){
    const input=prepare(capacity);
    assert.deepEqual(input.supported,['medium','high','xhigh']);
    assert.equal(JSON.parse(input.input).state.model,'gpt-6.1-terra');
    return {text:JSON.stringify({action:'recommend',effort:'high',reason:'Synthetic Terra fixture.'})};
  },async close(){}}});
  const connection=service.controller(p);
  try{
    const reply=await connection.handle(p);
    assert.equal(reply.type,'decision');assert.equal(reply.effort,'high');
    const recorded=await connection.handle({...p,type:'applied',effort:'high',confirmation:'native_step_context_captured'});
    assert.equal(recorded.type,'recorded');
    assert.equal(events.filter(e=>e.type==='decision_captured'&&e.effort==='high').length,1);
    assert.throws(()=>validateJudgment({action:'recommend',effort:'max',reason:'Unsupported.'},['medium','high','xhigh']));
  }finally{connection.close();await service.close();}
});

test('Terra rejects unsupported recommendations without publishing a decision',async()=>{
  for(const effort of ['low','max','ultra']){
    const p={...checkpoint(),model:'gpt-6.1-terra',supportedEfforts:['low','high','ultra']};
    const events=[];
    const service=new ContinuousService({record:e=>events.push(e),evaluator:{async evaluate({prepare}){
      assert.deepEqual(prepare(capacity).supported,['high']);
      return {text:JSON.stringify({action:'recommend',effort,reason:'Synthetic invalid effort.'})};
    },async close(){}}});
    const connection=service.controller(p);
    try{
      const reply=await connection.handle(p);
      assert.equal(reply.type,'degraded');assert.equal(reply.reason,'invalid_judgment');
      assert.equal(events.some(e=>e.type==='decision_captured'),false);
    }finally{connection.close();await service.close();}
  }
});

test('continuous service preserves an independent rejection after parent abort',async()=>{
  const parent=new AbortController();
  const independent=Object.assign(new Error('private transport error'),{category:'evaluator_transport'});
  const cancellation=Object.assign(new Error('native connection closed'),{category:'native_connection_closed'});
  const service=new ContinuousService({evaluator:{async evaluate(){
    parent.abort(cancellation);
    throw independent;
  },async close(){}}});
  const p=checkpoint();
  try{
    await assert.rejects(service.controller(p).handle(p,parent.signal),error=>error===independent);
  }finally{await service.close();}
});
test('Astra 6.3 preserves the native checkpoint and offers Luna only common efforts', () => {
  const p = {...checkpoint(), model: 'gpt-6.3-astra', currentEffort: 'persistent',
    supportedEfforts: ['persistent', 'medium', 'high']};
  const saved = structuredClone(p);
  const {state} = JSON.parse(evaluationInput(p).input);
  assert.equal(state.previousEffort, 'persistent');
  assert.deepEqual(state.supportedEfforts, ['medium', 'high']);
  assert.deepEqual(p, saved);
  assert.throws(() => evaluationInput({...p, supportedEfforts: ['persistent']}), {category: 'unsupported_catalog'});
  assert.throws(() => validateJudgment({action: 'recommend', effort: 'persistent', reason: 'x'},
    state.supportedEfforts), {category: 'invalid_judgment'});
});
test('reconnected owner reprojects replaced history and respects subsequent manual settings',async()=>{
  const observed=[];
  const service=new ContinuousService({evaluator:{async evaluate({prepare}){
    observed.push(JSON.parse(prepare(capacity).input).state);
    return {text:JSON.stringify({action:'recommend',effort:'high',reason:'fixture'})};
  },async close(){}}});
  const first={...checkpoint({priorUserPrompts:['A','B','A','B']}),model:'gpt-6.3-astra'};
  const resumed=structuredClone(first);
  resumed.step=2;
  resumed.connectionEpoch='new-epoch';
  resumed.adviceBasis.windowId='new-window';
  resumed.adviceBasis.acceptedInputRevision++;
  resumed.context.priorUserPrompts=['A','B','B','A'];
  let connection=service.controller(first);
  try{
    assert.equal((await connection.handle(first)).type,'decision');
    connection.close();
    connection=service.controller(resumed);
    assert.equal((await connection.handle(resumed)).type,'decision');
    assert.deepEqual(observed.map(s=>s.priorUserPromptOrder),[[0,1,0,1],[0,1,1,0]]);
    assert.equal(observed[1].snapshotBasis.windowId,'new-window');
    await assert.rejects(connection.handle({...first,step:3}),/Stale/);
    const manual={...resumed,step:3,adviceBasis:{...resumed.adviceBasis,settingsRevision:1}};
    assert.equal((await connection.handle(manual)).reason,'manual_owner');
    assert.equal(observed.length,2);
  }finally{connection.close();await service.close();}
});
test('a late recommendation cannot pass after a cancelled preparation',async()=>{
  const events=[],cancel=new AbortController();
  const service=new ContinuousService({record:e=>events.push(e),evaluator:{async evaluate({prepare}){
    prepare(capacity);cancel.abort(new Error('cancelled during fixture'));
    return {text:JSON.stringify({action:'recommend',effort:'high',reason:'late'})};
  },async close(){}}});
  const p=checkpoint({priorUserPrompts:['A','B','A']});
  const connection=service.controller(p);
  try{
    await assert.rejects(connection.handle(p,cancel.signal),/cancelled during fixture/);
    assert.ok(events.some(e=>e.type==='evaluation_requested'));
    assert.ok(!events.some(e=>['evaluation_completed','decision_captured'].includes(e.type)));
  }finally{connection.close();await service.close();}
});
