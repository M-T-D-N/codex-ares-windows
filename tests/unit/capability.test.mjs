import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
import net from 'node:net';
import {once} from 'node:events';
import {ServiceCapability} from '../../src/selection/capability.mjs';
import {PilotBridge,frame} from '../../src/common/bridge.mjs';
import {startServices} from '../../src/selection/services.mjs';
import {syntheticCatalog} from '../synthetic-catalog.mjs';

const luna={model:'gpt-6-luna',supportedReasoningEfforts:[{reasoningEffort:'high'}]};
const sol={model:'gpt-6.2-sol',hidden:false,supportedReasoningEfforts:[{reasoningEffort:'medium'}]};
function fixture(pages=[{data:[luna,sol],nextCursor:null}]) {
  let lists=0;
  const evaluator={
    child:{initialized:true,exited:false,transport:'open'},
    async start(){},idleRetire(){},
    async rpc(method,params) {
      if(method==='modelProvider/list')return {defaultProviderId:'openai',data:[{id:'openai'}]};
      assert.equal(method,'model/list');assert.equal(params.modelProvider,'openai');
      lists++;
      return pages[params.cursor?1:0];
    }
  };
  return {evaluator,capability:new ServiceCapability(evaluator,randomUUID()),lists:()=>lists};
}

test('actual provider rows determine available Ares bases across pages',async()=>{
  const f=fixture([{data:[luna],nextCursor:'next'},{data:[sol,{...sol,model:'gpt-6.2-astra',hidden:true}],nextCursor:null}]);
  const [a,b]=await Promise.all([f.capability.refresh(),f.capability.refresh()]);
  assert.deepEqual(a.bases,['gpt-6.2-sol']);assert.equal(a.provider,'openai');assert.equal(a,b);
  assert.equal(f.lists(),2);
  f.evaluator.child={initialized:true,exited:false,transport:'open'};
  assert.equal(f.capability.current(),null);
  assert.notEqual((await f.capability.refresh()).controllerEpoch,a.controllerEpoch);
});

test('catalog offers both 6.2 bases and Terra while filtering retired bases', async () => {
  const offered = ['gpt-6-astra', 'gpt-6-sol', 'gpt-6.1-sol', 'gpt-6.2-sol', 'gpt-6.1-terra', 'gpt-6.2-astra'];
  const rows = offered.map(model => ({...sol, model}));
  const provider = fixture([{data: [luna, ...rows], nextCursor: null}]);
  const result = await provider.capability.refresh();
  assert.deepEqual(result.bases, ['gpt-6.2-astra', 'gpt-6.2-sol', 'gpt-6.1-terra']);
});

test('invalid catalog, cyclic pagination and missing provider still fail discovery',async()=>{
  for(const pages of [
    [{data:null,nextCursor:null}],
    [{data:[sol],nextCursor:'same'},{data:[luna],nextCursor:'same'}]
  ]) {
    const f=fixture(pages);
    await assert.rejects(f.capability.refresh());assert.equal(f.capability.current(),null);
  }
  const f=fixture();f.evaluator.rpc=async()=>({defaultProviderId:'openai',data:[]});
  await assert.rejects(f.capability.refresh());assert.equal(f.capability.current(),null);
});

async function openSocket(bridge,t) {
  const socket=net.connect(bridge.address.port,'127.0.0.1');
  t.after(()=>socket.destroy());
  await once(socket,'connect');
  const reader=socket[Symbol.asyncIterator]();
  let buffered=Buffer.alloc(0);
  return async message=>{
    socket.write(frame(message));
    while(buffered.length<4 || buffered.length<4+buffered.readUInt32BE(0)){
      const {value,done}=await reader.next();if(done)throw new Error('End of stream');
      buffered=Buffer.concat([buffered,value]);
    }
    const end=4+buffered.readUInt32BE(0);
    const reply=JSON.parse(buffered.subarray(4,end));buffered=buffered.subarray(end);
    return reply;
  };
}

async function authenticate(send,launchId,token) {
  const clientNonce=randomUUID();
  const challenge=await send({type:'authenticate-v2',protocol:2,launchId,clientNonce});
  const {serverNonce}=challenge;
  const proof=side=>createHmac('sha256',token)
    .update([`ares-auth-v2:${side}`,launchId,clientNonce,serverNonce].join('\n')).digest('hex');
  assert.deepEqual(challenge,{type:'challenge-v2',protocol:2,launchId,clientNonce,serverNonce,proof:proof('server')});
  assert.deepEqual(await send({type:'authenticate-v2-proof',protocol:2,launchId,clientNonce,serverNonce,
    proof:proof('client')}),{type:'authenticated-v2',protocol:2,launchId,clientNonce,serverNonce,proof:proof('accepted')});
}

test('authenticated checkpoints keep the bound selection and reject a non-string alias before evaluation', async t => {
  syntheticCatalog(t);
  const launchId = randomUUID(), token = 'q'.repeat(48), events = [];
  const service = await startServices({
    binary: 'not-started.exe', evaluatorCwd: process.cwd(), token, launchId, record: e => events.push(e),
  });
  t.after(() => service.close());
  async function connect() {
    const send = await openSocket(service.bridge, t);
    await authenticate(send, launchId, token);
    const catalog = await send({type: 'capability-query-v2', launchId, challenge: randomUUID()});
    assert.equal(catalog.ready, true);
    return frame => send({...frame, launchId, serviceEpoch: catalog.serviceEpoch, controllerEpoch: catalog.controllerEpoch});
  }
  const p = {
    protocol: 4, type: 'checkpoint', threadId: 'main', turnId: 'turn', connectionEpoch: 'epoch', step: 1,
    model: sol.model, selectionAlias: 'Sol 6.2-Ares', route: 'luna-continuous-1', supportedEfforts: ['high'],
    project: {rootUser: true, cwd: process.cwd(), workspaceRoots: []},
    adviceBasis: {ownerId: 'owner', acceptedInputRevision: 1, settingsRevision: 0},
    context: {schema: 'CODEX_STEP_CONTROLLER_CONTEXT_V3', publicNotes: [], recentToolCalls: []},
  };
  const rejected = await connect();
  assert.equal((await rejected({...p, turnId: 'invalid', selectionAlias: [p.selectionAlias]})).type, 'error');
  assert.deepEqual(service.status().luna.targets, []);
  const send = await connect();
  // The synthetic provider offers only medium. No external evaluator is required.
  assert.equal((await send(p)).reason, 'unsupported_catalog');
  const [bound] = service.status().luna.targets;
  assert.equal(bound.selectionAlias, p.selectionAlias);
  assert.equal(bound.lastGeneration, 1);
  assert.equal((await send({...p, step: 2, selectionAlias: [p.selectionAlias]})).type, 'error');
  assert.equal(service.status().luna.targets[0].lastGeneration, 1);
  assert.equal(events.filter(e => e.type === 'route_bound').length, 1);
  assert.equal(events.some(e => e.type === 'evaluation_requested'), false);
});

test('valid catalogs without eligible Ares models keep discovery available and deny checkpoints', async t => {
  for (const rows of [[luna, {...sol, model:'gpt-6.1-sol'}], [sol, {...luna, supportedReasoningEfforts:[]}], []]) {
    const {capability, lists} = fixture([{data:rows, nextCursor:null}]);
    const snapshot = await capability.refresh();
    assert.deepEqual(snapshot.bases, []);
    assert.equal(capability.current(), snapshot);
    const token = 'd'.repeat(40);
    let allocations = 0;
    const bridge = new PilotBridge({tcp:{host:'127.0.0.1', port:0, token}, capability,
      controllerForCheckpoint:() => { allocations++; }});
    await bridge.start();
    t.after(() => bridge.stop());
    const send = await openSocket(bridge, t);
    const {launchId, serviceEpoch, controllerEpoch} = snapshot;
    await authenticate(send, launchId, token);
    const challenge = randomUUID();
    assert.deepEqual(await send({type:'capability-query-v2', launchId, challenge}), {
      type:'capability', protocol:2, challenge, ready:false, launchId,
      provider:null, serviceEpoch:null, controllerEpoch:null, bases:[]
    });
    assert.equal((await send({type:'checkpoint', threadId:'test-thread', turnId:'test-turn',
      launchId, serviceEpoch, controllerEpoch, model:sol.model})).type, 'error');
    assert.equal(allocations, 0);
    assert.equal(lists(), 1);
  }
});

test('authenticated socket binds the checkpoint and acknowledgements to the advertised evaluator',async t=>{
  const {capability,evaluator}=fixture();
  const token='a'.repeat(42);let allocations=0;
  const bridge=new PilotBridge({tcp:{host:'127.0.0.1',port:0,token},capability,
    controllerForCheckpoint:async()=>{allocations++;return {handle:async()=>({type:'decision'})};}});
  await bridge.start();t.after(()=>bridge.stop());
  const send=await openSocket(bridge,t);
  await authenticate(send,capability.launchId,token);
  const challenge=randomUUID(),launchId=capability.launchId;
  const result=await send({type:'capability-query-v2',challenge,launchId});
  assert.equal(result.ready,true);assert.equal(result.challenge,challenge);assert.equal(allocations,0);
  const {serviceEpoch,controllerEpoch}=result;
  const checkpoint={type:'checkpoint',threadId:'test-thread',turnId:'test-turn',
    model:sol.model,launchId,serviceEpoch,controllerEpoch};
  assert.deepEqual(await send(checkpoint),{type:'decision',launchId,serviceEpoch,controllerEpoch});
  assert.equal(allocations,1);
  const next=await send({type:'capability-query-v2',challenge:randomUUID(),launchId});
  assert.equal(next.ready,true);assert.equal(next.controllerEpoch,controllerEpoch);assert.equal(allocations,1);
  evaluator.child.exited=true;
  const stale=await send({type:'capability-query-v2',challenge:randomUUID(),launchId});
  assert.equal(stale.ready,false);assert.equal(stale.controllerEpoch,null);
  assert.equal((await send(checkpoint)).type,'error');
});

test('unauthenticated, wrong launch and unbound checkpoint requests allocate no controller',async t=>{
  const {capability}=fixture();let allocations=0;
  const token='b'.repeat(40);
  const bridge=new PilotBridge({tcp:{host:'127.0.0.1',port:0,token},capability,
    controllerForCheckpoint:async()=>{allocations++;}});
  await bridge.start();t.after(()=>bridge.stop());
  for(const [auth,request] of [
    [false,{type:'capability-query-v2',challenge:randomUUID(),launchId:capability.launchId}],
    [false,{type:'authenticate',token}],
    [true,{type:'capability-query-v2',challenge:randomUUID(),launchId:randomUUID()}],
    [true,{type:'checkpoint',threadId:'x',turnId:'y'}]
  ]){
    const send=await openSocket(bridge,t);if(auth)await authenticate(send,capability.launchId,token);
    assert.equal((await send(request)).type,'error');
  }
  assert.equal(allocations,0);
});

test('server proof cannot be replayed as client proof',async t=>{
  const {capability}=fixture(),token='c'.repeat(40),launchId=capability.launchId;
  const bridge=new PilotBridge({tcp:{host:'127.0.0.1',port:0,token},capability,
    controllerForCheckpoint:()=>assert.fail('Unverified controller')});
  await bridge.start();t.after(()=>bridge.stop());
  const send=await openSocket(bridge,t),clientNonce=randomUUID();
  const response=await send({type:'authenticate-v2',protocol:2,launchId,clientNonce});
  const bad=await send({...response,type:'authenticate-v2-proof'});
  assert.equal(bad.type,'error');
});

test('Astra 6.3 requires a visible, unambiguous provider row and an adaptive effort', async () => {
  const astra = {...sol, model: 'gpt-6.3-astra'};
  const levels = (...values) => values.map(reasoningEffort => ({reasoningEffort}));
  for (const [rows, expected] of [
    [[{...astra, supportedReasoningEfforts: levels('persistent', 'high')}], ['gpt-6.3-astra']],
    [[{...astra, supportedReasoningEfforts: levels('persistent')}], []],
    [[{...astra, hidden: true}], []],
    [[{...astra, supportedReasoningEfforts: [null]}], []],
    [[astra, {...astra, hidden: true}], []],
    [[astra, {...luna, supportedReasoningEfforts: []}], []],
  ]) {
    const f = fixture([{data: [luna], nextCursor: 'next'}, {data: rows, nextCursor: null}]);
    assert.deepEqual((await f.capability.refresh()).bases, expected);
  }
});

test('only the provider/native/policy intersection survives in the live capability epoch', async () => {
  const model = 'gpt-6.3-astra';
  const providerRow = {...sol, model, supportedReasoningEfforts:
    ['persistent', 'medium', 'high'].map(reasoningEffort => ({reasoningEffort}))};
  const f = fixture([{data: [luna, providerRow], nextCursor: null}]);
  await f.capability.refresh();
  assert.deepEqual(f.capability.supportedEfforts(model, ['persistent', 'high', 'max']), ['high']);
  assert.deepEqual(f.capability.supportedEfforts(model, ['max']), []);
  f.evaluator.child.exited = true;
  assert.deepEqual(f.capability.supportedEfforts(model, ['high']), []);
});

for (const [reason, efforts] of [
  ['unsupported_catalog', ['high']],
  ['required_evidence_missing', ['medium']],
]) {
  test('bound ' + reason + ' turn survives idle and releases after disconnect', async t => {
    t.mock.timers.enable({apis: ['setTimeout']});
    syntheticCatalog(t, {realIdleTimer:true});
    const launchId = randomUUID(), token = randomUUID();
    const service = await startServices({
      binary:'not-started.exe', evaluatorCwd:process.cwd(), token, launchId, record:()=>{},
    });
    t.after(() => service.close());
    const evaluator = service.luna.evaluator;
    const retire = t.mock.method(evaluator, 'retire', async state => { state.exited = true; });
    let disconnect;
    const send = await openSocket(service.bridge, {after: fn => {disconnect=fn;}});
    await authenticate(send, launchId, token);
    const query = () => send({type:'capability-query-v2', launchId, challenge:randomUUID()});
    const {serviceEpoch, controllerEpoch} = await query();
    const step = number => send({
      protocol:4, type:'checkpoint', threadId:'main', turnId:'bound', step:number,
      launchId, serviceEpoch, controllerEpoch, connectionEpoch:'epoch',
      model:sol.model, selectionAlias:'Sol 6.2-Ares', route:'luna-continuous-1',
      supportedEfforts:efforts, project:{rootUser:true,cwd:process.cwd(),workspaceRoots:[]},
      adviceBasis:{ownerId:'owner',acceptedInputRevision:1,settingsRevision:0},
      context:{schema:'CODEX_STEP_CONTROLLER_CONTEXT_V3',originalTurnPrompt:'',latestUserPrompt:'',
        publicNotes:[],recentToolCalls:[]},
    });
    assert.equal((await step(1)).reason, reason);
    t.mock.timers.tick(evaluator.idleMs + 1);
    assert.equal(retire.mock.callCount(), 0);
    const later = await query();
    assert.equal(later.ready, true);
    assert.equal(later.controllerEpoch, controllerEpoch);
    assert.equal((await step(2)).reason, reason);
    const closed = once([...service.bridge.sockets][0], 'close');
    disconnect();
    await closed;
    assert.equal(service.bridge.owners.size, 0);
    t.mock.timers.tick(evaluator.idleMs + 1);
    assert.equal(retire.mock.callCount(), 1);
    assert.equal(retire.mock.calls[0].arguments[1], 'idle');
  });
}

test('native fallback before any checkpoint retains one epoch until the socket closes', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  syntheticCatalog(t,{realIdleTimer:true});
  const launchId=randomUUID(), token=randomUUID();
  const service=await startServices({binary:'not-started.exe',evaluatorCwd:process.cwd(),
    token,launchId,record:()=>{}});
  t.after(()=>service.close());
  const evaluator=service.luna.evaluator;
  const retire=t.mock.method(evaluator,'retire',async state=>{state.exited=true;});
  let disconnect;
  const send=await openSocket(service.bridge,{after:fn=>{disconnect=fn;}});
  await authenticate(send,launchId,token);
  assert.equal(evaluator.child.turnOwners??0,0);
  const query=()=>send({type:'capability-query-v2',launchId,challenge:randomUUID()});
  const first=await query();
  assert.equal(first.ready,true);
  for(let i=0;i<2;i++){
    t.mock.timers.tick(evaluator.idleMs+1);
    assert.equal(retire.mock.callCount(),0);
    const next=await query();
    assert.equal(next.ready,true);
    assert.equal(next.controllerEpoch,first.controllerEpoch);
    assert.equal(evaluator.child.turnOwners,1);
    assert.equal(service.bridge.owners.size,0);
  }
  const closed=once([...service.bridge.sockets][0],'close');
  disconnect();
  await closed;
  assert.equal(evaluator.child.turnOwners,0);
  t.mock.timers.tick(evaluator.idleMs+1);
  assert.equal(retire.mock.callCount(),1);
});

test('disconnect while discovering cannot strand a hold on the child', async t => {
  syntheticCatalog(t);
  const launchId=randomUUID(), token=randomUUID();
  const service=await startServices({binary:'not-started.exe',evaluatorCwd:process.cwd(),
    token,launchId,record:()=>{}});
  t.after(()=>service.close());
  let disconnect,resolveRefresh,markStarted;
  const started=new Promise(resolve=>{markStarted=resolve;});
  const pending=new Promise(resolve=>{resolveRefresh=resolve;});
  const cap=service.bridge.capability;
  t.mock.method(cap,'refresh',()=>{markStarted();return pending;});
  const send=await openSocket(service.bridge,{after:fn=>{disconnect=fn;}});
  await authenticate(send,launchId,token);
  const closed=once([...service.bridge.sockets][0],'close');
  const reply=send({type:'capability-query-v2',launchId,challenge:randomUUID()}).catch(()=>null);
  await started;
  disconnect();
  await closed;
  resolveRefresh(cap.current());
  await reply;
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(service.luna.evaluator.child.turnOwners??0,0);
});
