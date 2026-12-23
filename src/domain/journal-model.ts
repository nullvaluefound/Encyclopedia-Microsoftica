import type { Drawing } from './illustration.ts';

export const channelValues=[
  {field:'Enabled',type:'Boolean',value:'true'},
  {field:'Type',type:'UInt32',value:'Operational'},
  {field:'Owner',type:'String',value:'Atlas.Paint'},
] as const;
export const publisherValues=[
  {field:'Resources',type:'String',value:'PaintData.dll'},
  {field:'Messages',type:'String',value:'PaintText.dll'},
  {field:'Display ID',type:'UInt32',value:'900'},
] as const;
export const eventData={
  EventID:{path:'Event/System/EventID',value:'42'},
  Provider:{path:'Event/System/Provider/@Name',value:'Atlas.Paint'},
  Channel:{path:'Event/System/Channel',value:'Atlas.Paint/Operational'},
} as const;
export const eventFields=[['EventID'],['Provider','EventID'],['Channel','Provider']] as const;
export const messages=['Page 7 was saved.','Information','Atlas Paint'] as const;
export const batchSizes=[1,2,4] as const;
export const events=['A','B','C'] as const;
export function batchState(limit:1|2|4,step:number){
  const start=step*limit;
  const handles=events.slice(start,start+limit);
  return {handles,closed:events.slice(0,start),pending:events.slice(start+limit),done:handles.length===0};
}
export function journalResult({scene,chosen}:Drawing<'journal'>){
  switch(scene){
    case 'publisher':
    case 'channel':{
      const row=(scene==='publisher'?publisherValues:channelValues)[chosen];
      return row.type+' · '+row.value;
    }
    case 'batch':{
      const {handles,pending}=batchState(batchSizes[chosen],0);
      return handles.length+' returned · '+pending.length+' left';
    }
    case 'fields':{
      const fields=eventFields[chosen];
      return fields.length+(fields.length===1?' property':' properties')+' · '+fields.map(field=>eventData[field].value).join(' then ');
    }
    case 'message':return messages[chosen];
  }
}
