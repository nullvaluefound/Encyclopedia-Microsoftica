import type {Drawing} from './illustration.ts';

export const fileLabels=['Notes.txt','Plan.png','Draft.docx'] as const;
export const indexOrder=[1,0,2] as const;
export const mockItems=[
  {name:'Projects',kind:'Collection',folder:true,file:false,path:''},
  {name:'Atlas',kind:'Directory',folder:true,file:true,path:'C:\\Atlas'},
  {name:fileLabels[0],kind:'File',folder:false,file:true,path:'C:\\Atlas\\Notes.txt'},
] as const;
export const flagSets=[
  {folder:true,file:true,label:'Both'},
  {folder:true,file:false,label:'Folder only'},
  {folder:false,file:true,label:'File system only'},
] as const;
export const requests=[
  {item:mockItems[2],path:true},{item:mockItems[2],path:false},{item:mockItems[0],path:true},
] as const;
export const propertyNames=['System.FileName','System.Size','System.Title'] as const;

export function flags(item:typeof mockItems[number],mask:typeof flagSets[number]){
  const folder=mask.folder&&item.folder;
  const file=mask.file&&item.file;
  const exact=mask.folder===folder&&mask.file===file;
  const set=folder&&file?'Both':folder?'Folder':file?'File system':'';
  return {exact,summary:set?set+(exact?' · exact':' · partial'):'No match'};
}
export function readName(item:typeof mockItems[number],path:boolean){
  return path?(item.path||'No file system path'):item.name;
}
export function propertyValue(chosen:0|1|2,empty=false){
  if(chosen===0)return {key:'System.Size',type:'UInt64',text:empty?'0 bytes':'1,536 bytes'};
  if(chosen===1)return {key:'System.Title',type:'String',text:'Field notes'};
  return {key:'System.Kind',type:'VT_EMPTY',text:'absent'};
}
export function shellinfoResult({scene,chosen}:Drawing<'shellinfo'>){
  switch(scene){
    case 'array':{
      const index=indexOrder[chosen];
      return (index+1)+' of '+fileLabels.length+' · '+fileLabels[index];
    }
    case 'attributes':return flags(mockItems[0],flagSets[chosen]).summary;
    case 'forms':{
      const query=requests[chosen];
      return readName(query.item,query.path);
    }
    case 'keys':return propertyNames[indexOrder[chosen]];
    case 'values':{
      const result=propertyValue(chosen);
      return result.type+' · '+result.text;
    }
  }
}
