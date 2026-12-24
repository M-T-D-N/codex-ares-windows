import assert from 'node:assert/strict';
import {LunaAppServer} from '../src/luna/app-server.mjs';

// Explicit synthetic catalog boundary for service composition tests. No process
// or turn is launched; adapter transport and capability readiness have separate tests.
export function syntheticCatalog(t, {realIdleTimer=false}={}){
 t.mock.method(LunaAppServer.prototype,'start',async function(){this.child??={initialized:true,exited:false,transport:'open'};});
 t.mock.method(LunaAppServer.prototype,'rpc',async function(method){
  if(method==='modelProvider/list')return {defaultProviderId:'openai',data:[{id:'openai'}]};
  assert.equal(method,'model/list');return {data:[
   {model:'gpt-6-luna',supportedReasoningEfforts:[{reasoningEffort:'high'}]},
   {model:'gpt-6.2-sol',hidden:false,supportedReasoningEfforts:[{reasoningEffort:'medium'}]},
  ],nextCursor:null};
 });
 if(!realIdleTimer)t.mock.method(LunaAppServer.prototype,'idleRetire',()=>{});
 t.mock.method(LunaAppServer.prototype,'close',async function(){this.closed=true;});
}
