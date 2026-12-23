import type { Atlas, Component, Edge, Source } from './atlas.ts';
import { connectionNote, type Directory } from './content/catalog.ts';

// Keep the entry pinned while the inspector visits a claim, a source or
// a trace event. A second use can come from outside the active map.
export function validEntry(atlas:Atlas,id?:string,comparison?:string){
  if(!id||!atlas.directory.catalog||atlas.indexed.get(id)?.kind!=='component')return false;
  return comparison===undefined||comparison!==atlas.workflow.id&&!!atlas.directory.members.get(id)?.includes(comparison);
}

export function firstUse(directory:Directory,id:string){
  const members=directory.members.get(id)??[];
  return members.includes('workflow.windows')?'workflow.windows':members[0];
}

function useInTopic(directory:Directory,id:string,topic:string){
  const slice=directory.slices.get(topic);
  const node=slice?.records.components.find(item=>item.id===id);
  const workflow=slice?.records.workflows.find(item=>item.id===topic);
  if(!slice||!node||!workflow)throw new Error('Missing component in this topic');
  const {records,chapter}=slice;
  const events=workflow.eventIds.map(key=>records.traceEvents.find(event=>event.id===key));
  const moments=events.flatMap((event,i)=>event?.componentId===id?[{
    event,step:i+1,previous:events[i-1]?.componentId,next:events[i+1]?.componentId,
  }]:[]);
  const edges=records.relationships.filter(edge=>edge.fromId===id||edge.toId===id);
  const claims=records.claims.filter(claim=>claim.subjectId===id);
  const terms=records.glossaryTerms.filter(term=>claims.some(claim=>claim.id===term.claimId));
  const refs=(keys:string[])=>[...new Set(keys)].flatMap(key=>{
    const source=directory.index.get(key);
    return source?.kind==='source'?[source]:[];
  });
  function describe(edge:Edge){
    const incoming=edge.toId===id;
    const key=incoming?edge.fromId:edge.toId;
    const other=records.components.find(item=>item.id===key);
    if(!other)throw new Error('Missing related component');
    return {incoming,other,edge,note:connectionNote(chapter,edge)||edge.condition,sources:refs(edge.sourceIds)};
  }
  const links=edges.map(describe);
  const question=directory.catalog?.articles[topic.slice(9)]?.question??workflow.title;
  const alias=topic+' '+slice.label+' '+slice.group+' '+workflow.title+' '+slice.call+' '+question;
  const words=[alias,...links.map(link=>link.other.title+' '+link.edge.label),...moments.map(item=>item.event.title)].join(' ').toLowerCase();
  return {topic,node,claims,terms,question,words,links,moments,workflow,group:slice.group,label:slice.label,
    call:slice.call,helper:!!chapter?.lab.helper,anchor:slice.anchor,
    sources:refs([...node.sourceIds,...claims.flatMap(c=>c.sourceIds)]),
    eventSources:(keys:string[])=>refs(keys),
  };
}
export type Appearance=ReturnType<typeof useInTopic>;
export function componentEntry(atlas:Atlas,id:string){
  if(!validEntry(atlas,id))throw new Error('Component outside this topic');
  const directory=atlas.directory;
  const general=directory.index.get(id) as Component;
  const all=directory.members.get(id)??[];
  const uses=[atlas.workflow.id,...all.filter(topic=>topic!==atlas.workflow.id)].map(topic=>useInTopic(directory,id,topic));
  const current=uses[0];
  if(!current)throw new Error('No such component');
  const aliases=new Map<string,string>();
  for(const item of [general,...uses.map(u=>u.node)])for(const name of [item.title,...item.aliases]){
    if(name.toLowerCase()!==general.title.toLowerCase())aliases.set(name.toLowerCase(),name);
  }
  const neighbors=new Set(uses.flatMap(u=>u.links.map(l=>l.other.id))).size;
  const traced=uses.filter(use=>use.moments.length).length;
  const terms=[...new Map(uses.flatMap(use=>use.terms.map(term=>[term.id,{topic:use.topic,term}] as const))).values()];
  const definitions=new Map<string,{topic:string;copy:string;sources:Source[]}>();
  for(const use of uses){
    const copy=[use.node.responsibility,...use.claims.map(c=>c.statement)].join(' ');
    if(!definitions.has(copy))definitions.set(copy,{topic:use.topic,copy,sources:use.sources});
  }
  return {general,uses,current,aliases:[...aliases.values()],neighbors,traced,terms,definitions:[...definitions.values()]};
}
export function matchUses(uses:Appearance[],query:string,scope:'all'|'trace'|'map'){
  const words=query.toLowerCase().trim().split(/\s+/);
  return uses.filter(use=>(scope==='all'||(scope==='trace')===(use.moments.length>0))&&words.every(word=>use.words.includes(word)));
}
