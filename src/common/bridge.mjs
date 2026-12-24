import { createServer } from 'node:net';
import { chmodSync } from 'node:fs';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { validUuid } from '../selection/capability.mjs';
const LIMIT=2_000_000;
function handshakeProof(token, role, transcript) {
  return createHmac('sha256',token).update('ares-auth-v2:'+role+'\n'+transcript).digest();
}
export function frame(value) {
  const body=Buffer.from(JSON.stringify(value));
  if (!body.length || body.length>LIMIT) throw new Error('Frame size rejected');
  const header=Buffer.alloc(4); header.writeUInt32BE(body.length);
  return Buffer.concat([header,body]);
}
export class PilotBridge {
  constructor({socketPath,tcp,record=()=>{},controllerForCheckpoint,capability,retainCapability}) {
    if(typeof controllerForCheckpoint!=='function')throw new Error('Generation controller required');
    if(tcp) {
      if(socketPath || tcp.host!=='127.0.0.1' || !Number.isInteger(tcp.port)
        || tcp.port<0 || tcp.port>65535 || typeof tcp.token!=='string'
        || !/^[A-Za-z0-9_-]{32,256}$/.test(tcp.token))
        throw new Error('Explicit loopback endpoint and strong transport token required');
    } else if(typeof socketPath!=='string' || !socketPath || process.platform==='win32') {
      throw new Error('Windows requires the explicit authenticated loopback transport');
    }
    Object.assign(this,{socketPath,tcp,record,controllerForCheckpoint,capability,retainCapability});
    this.sockets=new Set();this.owners=new Set();
  }
  async start() {
    this.server=createServer(socket=>{
      this.sockets.add(socket);
      const abort=new AbortController();
      let buffer=Buffer.alloc(0),processing=false,owner=null,controller=null,failed=false;
      let authenticated=!this.tcp;
      let advertised=null,releaseCapability=null;
      let challenge=null;
      const fail=(error)=>{
        if(failed)return;
        failed=true;clearTimeout(authTimer);
        // A closed native socket already cancelled its pending evaluation.
        // Do not send another failure frame to that socket or count it as a protocol error.
        if(abort.signal.aborted&&error===abort.signal.reason){
          this.record({type:'controller_cancelled',owner,reason:'native_connection_closed'});
          return;
        }
        abort.abort();
        const category=error?.details?.category??error?.category;
        const status=error?.details?.status;
        this.record({type:'controller_error',owner,
          category:typeof category==='string'&&/^[a-z][a-z0-9_]{0,63}$/.test(category)
            ?category:'protocol_or_evaluator_failure',
          status:Number.isInteger(status)&&status>=100&&status<=599?status:null});
        if(!socket.destroyed){
          socket.end(frame({type:'error',message:'Pilot controller failed; inspect sanitized events. No effort applied.'}));
          socket.destroySoon();
        }
      };
      const authTimer=this.tcp?setTimeout(()=>fail(),5000):null;
      const processMessage=async p=>{
        if(!authenticated) {
          if(this.capability){
            const launchId=this.capability.launchId;
            if(p?.protocol!==2 || p.launchId!==launchId || !validUuid(p.clientNonce))
              throw new Error('Invalid launch authentication');
            if(!challenge){
              if(p.type!=='authenticate-v2' || Object.keys(p).length!==4)
                throw new Error('Launch authentication required');
              const serverNonce=randomUUID(),clientNonce=p.clientNonce;
              challenge={clientNonce,serverNonce,transcript:[launchId,clientNonce,serverNonce].join('\n')};
              return {type:'challenge-v2',protocol:2,launchId,clientNonce,serverNonce,
                proof:handshakeProof(this.tcp.token,'server',challenge.transcript).toString('hex')};
            }
            if(p.type!=='authenticate-v2-proof' || Object.keys(p).length!==6
              || p.clientNonce!==challenge.clientNonce || p.serverNonce!==challenge.serverNonce
              || typeof p.proof!=='string' || !/^[0-9a-f]{64}$/.test(p.proof)
              || !timingSafeEqual(Buffer.from(p.proof,'hex'),handshakeProof(this.tcp.token,'client',challenge.transcript)))
              throw new Error('Launch authentication rejected');
            authenticated=true;clearTimeout(authTimer);
            const {clientNonce,serverNonce,transcript}=challenge;challenge=null;
            return {type:'authenticated-v2',protocol:2,launchId,clientNonce,serverNonce,
              proof:handshakeProof(this.tcp.token,'accepted',transcript).toString('hex')};
          }
          if(!p || p.type!=='authenticate' || Object.keys(p).length!==2 || typeof p.token!=='string')
            throw new Error('Transport authentication required');
          const actual=Buffer.from(p.token),expected=Buffer.from(this.tcp.token);
          if(actual.length!==expected.length || !timingSafeEqual(actual,expected))
            throw new Error('Transport authentication rejected');
          authenticated=true;clearTimeout(authTimer);
          return {type:'authenticated'};
        }
        if(this.capability && p?.type==='capability-query-v2'){
          if(!this.tcp || !validUuid(p.challenge) || Object.keys(p).length!==3
            || p.launchId!==this.capability.launchId)throw new Error('Invalid capability query');
          if (!owner && !releaseCapability) {
            try { advertised=await this.capability.refresh(); } catch { advertised=null; }
          }
          const ready=!!advertised?.bases.length && this.capability.current()===advertised;
          // A native fallback may use this authenticated connection without a checkpoint.
          // A discovery-only socket releases its hold as soon as the query client closes.
          if (ready && !releaseCapability && this.retainCapability) {
            if (failed || abort.signal.aborted || socket.destroyed) throw new Error('Connection closed during discovery');
            releaseCapability=this.retainCapability();
          }
          return {type:'capability',protocol:2,challenge:p.challenge,ready,launchId:p.launchId,
            provider:ready?advertised.provider:null,serviceEpoch:ready?advertised.serviceEpoch:null,
            controllerEpoch:ready?advertised.controllerEpoch:null,bases:ready?advertised.bases:[]};
        }
        if(this.capability && (!advertised || this.capability.current()!==advertised
          || p?.launchId!==advertised.launchId || p.serviceEpoch!==advertised.serviceEpoch
          || p.controllerEpoch!==advertised.controllerEpoch
          || (p.type==='checkpoint' && !advertised.bases.includes(p.model)))) {
          throw new Error('Capability missing or changed');
        }
        if(!controller){
          if(p?.type!=='checkpoint')throw new Error('Expected first checkpoint');
          const candidateOwner=JSON.stringify([p.threadId,p.turnId]);
          if(this.owners.has(candidateOwner))throw new Error('Duplicate owner');
          owner=candidateOwner;this.owners.add(owner);
          controller=await this.controllerForCheckpoint(p);
          if(abort.signal.aborted || socket.destroyed) {
            await controller.close?.();
            throw abort.signal.reason ?? new Error('Connection closed during binding');
          }
        }
        const response=await controller.handle(p,abort.signal);
        if(!this.capability)return response;
        if(this.capability.current()!==advertised)throw new Error('Stale controller response');
        return {...response,launchId:advertised.launchId,serviceEpoch:advertised.serviceEpoch,
          controllerEpoch:advertised.controllerEpoch};
      };
      socket.on('data',chunk=>{
        if(failed)return;
        const limit=authenticated?LIMIT:4096;
        if(processing || buffer.length+chunk.length>limit+4){fail();return;}
        buffer=Buffer.concat([buffer,chunk]);if(buffer.length<4)return;
        const n=buffer.readUInt32BE(0);
        if(!n||n>limit||buffer.length>n+4){fail();return;}if(buffer.length<n+4)return;
        let p;try{p=JSON.parse(buffer.subarray(4));}catch{fail();return;}
        buffer=Buffer.alloc(0);processing=true;
        processMessage(p).then(reply=>{
          if(failed||abort.signal.aborted)return;
          processing=false;socket.write(frame(reply));
        }).catch(fail);
      });
      socket.on('error',()=>{});
      socket.on('close',()=>{
        clearTimeout(authTimer);abort.abort(Object.assign(new Error('Native connection closed'),{category:'native_connection_closed'}));this.sockets.delete(socket);
        if(owner)this.owners.delete(owner);
        releaseCapability?.();
        if(controller?.close)void Promise.resolve(controller.close()).catch(()=>this.record({type:"controller_close_failed",owner}));
      });
    });
    await new Promise((resolve,reject)=>{
      const onError=error=>reject(error);
      this.server.once('error',onError);
      this.server.listen(this.tcp?{host:this.tcp.host,port:this.tcp.port}:this.socketPath,()=>{
        this.server.removeListener('error',onError);resolve();
      });
    });
    if(this.tcp)this.address=this.server.address();
    else chmodSync(this.socketPath,0o600);
  }
  async stop(){for(const s of this.sockets)s.destroy();if(this.server?.listening)await new Promise(r=>this.server.close(r));}
}
