import {ContinuousService} from '../luna/continuous.mjs';
import {LunaAppServer} from '../luna/app-server.mjs';
import {PilotBridge} from '../common/bridge.mjs';
import {resolveSelection, assertSameSelection} from './selection.mjs';
import {ServiceCapability} from './capability.mjs';

export async function startServices({binary,evaluatorCwd,token,launchId,record,configRevision,env=process.env}) {
  const lunaEvaluator=new LunaAppServer({binary,cwd:evaluatorCwd,record,env});
  const luna=new ContinuousService({evaluator:lunaEvaluator,record,configRevision});
  const capability=new ServiceCapability(lunaEvaluator,launchId);
  async function controllerForCheckpoint(p) {
    const selected = resolveSelection(p);
    const controller = luna.controller(p, selected);
    let release;
    const close = () => {
      try { controller.close(); } finally { release?.(); }
    };
    try {
      release = lunaEvaluator.retainTurn();
      record({type:'route_bound',route:selected.route,selectionAlias:selected.alias,model:selected.model,
        threadId:p.threadId,turnId:p.turnId,ownerId:p.adviceBasis.ownerId,connectionEpoch:p.connectionEpoch});
    } catch (error) {
      // The bridge cannot close a controller it hasn't received yet.
      close();
      throw error;
    }
    return {
      close,
      async handle(frame, signal) {
        if (frame.type === 'checkpoint') {
          assertSameSelection(frame, selected);
          const supportedEfforts = capability.supportedEfforts(selected.model, frame.supportedEfforts);
          frame = {...frame, supportedEfforts};
        }
        return controller.handle(frame, signal);
      },
    };
  }
  const bridge = new PilotBridge({
    tcp: {host:'127.0.0.1', port:0, token}, record, capability, controllerForCheckpoint,
  });
  try {
    await bridge.start();
    await capability.refresh();
  } catch (error) {
    try { await bridge.stop(); } finally { await luna.close(); }
    throw error;
  }
  const status = () => ({selectionRequired: true, defaultRoute: null, luna: luna.status()});
  return {bridge,luna,status,close:async()=>{
    const errors=[];
    try{await bridge.stop();}catch(error){errors.push(error);record({type:'service_close_failed',
      service:'bridge',category:error.category??error.code??'UNKNOWN'});}
    try{await luna.close();}catch(error){errors.push(error);record({type:'service_close_failed',
      service:'luna',category:error.category??error.code??'UNKNOWN'});}
    if(errors.length)throw Object.assign(new AggregateError(errors,'Ares service cleanup unconfirmed'),
      {category:'evaluator_cleanup'});
  }};
}
