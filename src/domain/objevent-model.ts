import type {Drawing} from './illustration.ts';

export const creation=[
  {key:'Draft',found:'Unused',mode:'manual',state:'nonsignaled'},
  {key:'Ready',found:'Event',mode:'auto',state:'signaled'},
  {key:'Report',found:'Mutex',mode:null,state:null},
] as const;
export const directory=[
  {name:'Ready',allow:true},
  {name:'Archive',allow:false},
] as const;
export const attempts=['Ready','ready','Archive'] as const;
export const findEvent=(key:string)=>directory.find(item=>item.name===key);

export const ready={name:'Ready',on:true};
export const handles=[
  {key:'B',object:ready},
  {key:'C',object:{name:'Preview',on:true}},
  {key:'D',object:{name:'Export',on:false}},
] as const;
const load={name:'Load',on:false};
const preview={name:'Preview',on:true};
const output={name:'Export',on:true};
export const waitSets=[
  [load,preview,output],
  [output,load,preview],
  [load,{...preview,on:false},{...output,on:false}],
] as const;
export const firstReady=(rows:readonly {on:boolean}[])=>rows.findIndex(item=>item.on);

export const owners=[
  {open:['A','B'],extra:0},
  {open:['C'],extra:0},
  {open:['D'],extra:1},
] as const;
export function counts(row:typeof owners[number],after:boolean){
  const handles=row.open.length-Number(after);
  const refs=handles+row.extra;
  return {handles,refs,name:handles?'present':'gone',life:refs?'live':'freed'};
}

export function objeventResult({scene,chosen}:Drawing<'objevent'>):string{
  switch(scene){
    case 'create':{
      const item=creation[chosen];
      return item.mode===null?'NULL · ERROR_INVALID_HANDLE':(item.found==='Event'?'Existing':'New')+' · '+item.mode+' · '+item.state;
    }
    case 'open':{
      const item=findEvent(attempts[chosen]);
      return !item?'NULL · name absent':item.allow?'Handle · wait allowed':'NULL · wait right denied';
    }
    case 'identity':{
      const {object}=handles[chosen];
      return object===ready?'TRUE · both Ready':object.on?'FALSE · both signaled':'FALSE · different states';
    }
    case 'array':{
      const rows=waitSets[chosen],index=firstReady(rows);
      return index===-1?'WAIT_TIMEOUT · no index':'WAIT_OBJECT_0 + '+index+' · '+rows[index]?.name;
    }
    case 'close':{
      const {handles,name,life}=counts(owners[chosen],true);
      return (handles===1?'1 handle':'0 handles')+' · name '+name+' · '+life;
    }
  }
}
