import type {Drawing} from './illustration.ts';

type WindowName='Frame'|'Find'|'Panel'|'Term'|'Go'|'Help';
type Picture=Drawing<'wintree'>;

export const controls=[{parent:'Panel',name:'Term',id:101},{parent:'Panel',name:'Go',id:102},
  {parent:'Frame',name:'Help',id:101}] as const;
const places:Record<WindowName,{parent?:WindowName;owner?:WindowName;details:string}>={
  Frame:{details:'An unowned main frame with the overlapped style. It owns Find and contains the Help button.'},
  Find:{owner:'Frame',details:'A top-level popup. Frame owns it and Find is the parent of Panel.'},
  Panel:{parent:'Find',details:'A child of Find, with two direct children of its own.'},
  Term:{parent:'Panel',details:'The text field is a child of Panel. Its identifier under Panel is 101.'},
  Go:{parent:'Panel',details:'The search button is a child of Panel. Its identifier under Panel is 102.'},
  Help:{parent:'Frame',details:'A child of Frame. Its number 101 also appears under a different parent.'},
} as const;

export function describe(name:WindowName){return places[name].details;}

function chain(child:WindowName,includeOwner:boolean){
  const names:WindowName[]=[child];
  let at:WindowName=child;
  while(true){
    const entry=places[at];
    const next:WindowName|undefined=entry.parent??(includeOwner?entry.owner:undefined);
    if(!next)return names;
    names.push(next);
    at=next;
  }
}

export function lookup({scene,chosen}:Picture,other=false):{path:WindowName[];result:string;note:string}{
  const start=scene==='parent'?(['Term','Find','Frame'] as const)[chosen]:(['Find','Panel','Frame'] as const)[chosen];
  switch(scene){
    case 'parent':
    case 'owner':{
      const place=places[start];
      const parent=scene==='parent'?place.parent:null;
      const next=parent??place.owner;
      return next?{path:[start,next], result:next+' · '+(parent?'parent':'owner'),note:start+' → '+next+' by '+(parent?'containment.':'ownership.')}:
        {path:[start],result:'NULL · '+(start==='Panel'?'child panel':'unowned frame'),
          note:start==='Panel'?'Panel has a parent but no owner.':'Frame owns the popup. It has no owner of its own.'};
    }
    case 'ancestor':{
      const path=chain('Term',chosen===2).slice(0,chosen===0?2:undefined);
      return {path,result:path.at(-1)+' · '+['parent','root','root owner'][chosen],
        note:path.join(' → ')+(chosen===2?'. The last link is ownership.':'. Only parent links are used.')};
    }
    case 'child':{
      const target=(['Panel','Find','Frame'] as const)[chosen];
      const path=chain('Term',false);
      const distance=path.indexOf(target);
      return distance===-1?{path,result:'FALSE · owner link',note:'The parent chain ends at Find. Frame is outside it.'}:
        {path:path.slice(0,distance+1),result:distance===1?'TRUE · direct':'TRUE · indirect',
          note:target+' is '+(distance===1?'one parent link':'two parent links')+' above Term.'};
    }
    case 'item':{
      const parent=other?'Frame':'Panel';
      const id=[101,102,999][chosen];
      const item=controls.find(c=>c.parent===parent&&c.id===id);
      const path:WindowName[]=[parent];
      if(item)path.push(item.name);
      return {path,result:(item?.name??'NULL')+' · ID '+id,note:(other?'Comparison only. ':'')+
        (item?parent+' → '+item.name+'. The ID belongs to this child under '+parent+'.':'No child of '+parent+' has this number.')};
    }
  }
}

export function wintreeResult(picture:Picture){return lookup(picture).result;}
