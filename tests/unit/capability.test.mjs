import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
import net from 'node:net';
import {once} from 'node:events';
import {ServiceCapability} from '../../src/selection/capability.mjs';
import {PilotBridge,frame} from '../../src/common/bridge.mjs';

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

test('missing judge effort, cyclic pagination and missing provider cannot advertise readiness',async()=>{
  for(const pages of [
    [{data:[sol,{...luna,supportedReasoningEfforts:[]}],nextCursor:null}],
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
