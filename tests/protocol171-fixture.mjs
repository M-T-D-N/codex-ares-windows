// Synthetic .171 candidate, inferred from the reviewed Rust notification fields.
// The new binary has not been exported. Ordinary documents are deliberately
// synthetic; measured Desktop inventories are checked separately at runtime.
const event={properties:{evaluatorMs:{format:'uint64',minimum:0,type:'integer'},
 fromEffort:{type:['string','null']},leaseSteps:{format:'uint32',minimum:0,type:'integer'},
 step:{format:'uint64',minimum:0,type:'integer'},threadId:{type:'string'},
 toEffort:{type:'string'},turnId:{type:'string'}},
 required:['evaluatorMs','leaseSteps','step','threadId','toEffort','turnId'],type:'object'};
const document={$schema:'http://json-schema.org/draft-07/schema#',...event,title:'ReasoningEffortUpdatedNotification'};
const branch=ref=>({properties:{method:{enum:['turn/reasoningEffort/updated'],title:'Turn/reasoningEffort/updatedNotificationMethod',type:'string'},params:{$ref:ref}},
 required:['method','params'],title:'Turn/reasoningEffort/updatedNotification',type:'object'});
export function protocol171Schemas(profile){
 const notifications=Array.from({length:87},(_,i)=>({properties:{method:{enum:['synthetic/'+i]}}}));
 notifications[59]={properties:{method:{enum:['item/reasoning/textDelta']}}};
 notifications[60]={description:'Deprecated: Use `ContextCompaction` item type instead.',properties:{method:{enum:['thread/compacted']}}};
 const response={properties:{model:{type:'string'}},required:['model']};
 const desktop={
  'ServerNotification.json':{definitions:{},oneOf:structuredClone(notifications)},
  'codex_app_server_protocol.schemas.json':{definitions:{v2:{ThreadStartResponse:structuredClone(response)},ServerNotification:{oneOf:structuredClone(notifications)}}},
  'codex_app_server_protocol.v2.schemas.json':{definitions:{ThreadStartResponse:structuredClone(response),ServerNotification:{oneOf:structuredClone(notifications)}}},
  'v2/ThreadStartResponse.json':structuredClone(response),
 };
 const count={stable:331,experimental:483}[profile];
 if(profile!==undefined&&!count)throw Error('Unknown fixture profile');
 if(count)for(let i=Object.keys(desktop).length;i<count;i++)desktop['v2/Synthetic'+i+'.json']={type:'object',properties:{id:{type:'string'}}};
 const candidate=structuredClone(desktop);
 candidate['v2/ReasoningEffortUpdatedNotification.json']=structuredClone(document);
 candidate['ServerNotification.json'].definitions.ReasoningEffortUpdatedNotification=structuredClone(event);
 candidate['ServerNotification.json'].oneOf.splice(60,0,branch('#/definitions/ReasoningEffortUpdatedNotification'));
 candidate['codex_app_server_protocol.schemas.json'].definitions.v2.ReasoningEffortUpdatedNotification=structuredClone(document);
 candidate['codex_app_server_protocol.schemas.json'].definitions.ServerNotification.oneOf.splice(60,0,branch('#/definitions/v2/ReasoningEffortUpdatedNotification'));
 candidate['codex_app_server_protocol.v2.schemas.json'].definitions.ReasoningEffortUpdatedNotification=structuredClone(document);
 candidate['codex_app_server_protocol.v2.schemas.json'].definitions.ServerNotification.oneOf.splice(60,0,branch('#/definitions/ReasoningEffortUpdatedNotification'));
 return {desktop,candidate};
}
