import { type Atlas, title } from './atlas.ts';
import { type Study, fitsLibrary } from './learning.ts';
import { type Walk, resolveWalk, walkKind } from './saved-walk.ts';
import { savedScene } from './stories.ts';
import { reading } from './reference.ts';

const types={
  component:'Components',relationship:'Connections','learning-step':'Lessons',
  workflow:'Articles','trace-event':'Trace steps','glossary-term':'Terms',
};
export type Collection = 'saved'|'bookmarks'|'notes';
const normalize=(s:string)=>s.normalize('NFKC').trim().toLowerCase();

export type SavedScope={ title:string; ids:string[] };

// A shared component can occur in several topics. The library has one
// personal record per anchor. Restrict destinations as well as the list.
export function scopedTopics(atlas:Atlas,id:string,scope?:SavedScope,walk?:Walk){
  const scene=savedScene(atlas.directory,id);
  const all=walk?resolveWalk(atlas.directory,walk)?.topics??[]:scene?[scene.topic]:atlas.directory.members.get(id)??[];
  return scope?scope.ids.filter(t=>all.includes(t)):all;
}
export function savedCounts(atlas:Atlas,items:Study['artifacts'],scope:SavedScope){
  let notes=0,bookmarks=0,total=0;
  for(const [id,item] of Object.entries(items)){
    if(!scopedTopics(atlas,id,scope,item.walk).length)continue;
    if(item.note)notes++;
    if(item.bookmark)bookmarks++;
    total++;
  }
  return {notes,bookmarks,total};
}

export function library(atlas:Atlas,items:Study['artifacts'],scope?:SavedScope){
  const topics=new Set<string>();
  const kinds=new Set<string>();
  const entries=Object.entries(items).flatMap(([id,item])=>{
    const target=savedScene(atlas.directory,id);
    const entity=target?.event??atlas.directory.index.get(id);
    const route=item.walk?resolveWalk(atlas.directory,item.walk):undefined;
    const type=route?walkKind:target?'Story steps':entity&&entity.kind in types?types[entity.kind as keyof typeof types]:'Former items';
    const members=route?(scope?scope.ids.filter(t=>route.topics.includes(t)):route.topics):scopedTopics(atlas,id,scope);
    if(scope&&!members.length)return [];
    for(const member of members)topics.add(member);
    kinds.add(type);
    const name=entity?title(entity):id;
    const caption=route?.caption??target?.caption??(entity?.kind==='workflow'?reading(atlas,id)?.question??name:name);
    const topicNames=members.map(member=>atlas.directory.slices.get(member)?.label??member);
    return [{id,item,entity,target,route,caption,members,type,topicNames,
      search:normalize([name,id,item.note,caption,type,target?.branch,route?.search,target?.story.question,...topicNames].join('\n'))}];
  }).reverse();
  return {entries,kinds:[...kinds].sort(),
    topics:[...topics].map(id=>({id,label:atlas.directory.slices.get(id)?.label??id})).sort((a,b)=>a.label.localeCompare(b.label,'en'))};
}

export function findSaved(index:ReturnType<typeof library>,collection:Collection,
  query:string,type:string,topic:string,byName:boolean){
  const terms=normalize(query).split(/\s+/).filter(Boolean);
  const matches=index.entries.filter(entry=>
    (collection!=='notes'||entry.item.note)&&(collection!=='bookmarks'||entry.item.bookmark)
    &&(!type||entry.type===type)&&(!topic||entry.members.includes(topic))
    &&terms.every(term=>entry.search.includes(term)));
  return byName?matches.sort((a,b)=>a.caption.localeCompare(b.caption,'en')):matches;
}

export function canRelink(atlas:Atlas,items:Study['artifacts'],from:string,to:string) {
  const existing=items[from];
  const destination=atlas.directory.index.get(to);
  if(!existing||savedScene(atlas.directory,from)||!destination||items[to])return false;
  if(existing.walk&&resolveWalk(atlas.directory,existing.walk))return false;
  const moved={...items};
  delete moved[from];
  moved[to]={bookmark:existing.bookmark,note:existing.note,fallback:atlas.componentOf(destination)??null};
  return fitsLibrary(atlas,moved);
}
