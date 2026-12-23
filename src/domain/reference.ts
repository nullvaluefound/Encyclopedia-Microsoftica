import type { Atlas, Component } from './atlas.ts';

export type EntryKind = 'Articles'|'Components'|'APIs'|'Terms';
export interface IndexEntry {
  id:string;
  heading:string;
  detail:string;
  note:string;
  initial:string;
  group:string;
  aliases:string[];
  topics:string[];
  category?:Component['layer'];
  helper?:boolean;
  subject?:string;
}

export function reading(atlas:Atlas, topic=atlas.workflow.id) {
  return atlas.directory.catalog?.articles[topic.slice('workflow.'.length)];
}

export function articleContext(workflow:Atlas['workflow'],chapter:Atlas['chapter']){
  const scope=chapter?.model??'The local file exists. A synchronous request for read access succeeds. This example includes work by lower drivers.';
  const limit=chapter?.limit??workflow.exclusions.map(item=>item.label).join(' · ');
  return {scope,limit};
}

export function callGuide(atlas:Atlas,topic=atlas.workflow.id){
  return atlas.directory.catalog?.bindings[topic.slice('workflow.'.length)];
}

// Zero is the return value. The remaining positions follow the documented
// parameter order even if a projected language handles a parameter implicitly.
export function validPart(atlas:Atlas,part:number){
  const binding=callGuide(atlas);
  return !!binding && Number.isInteger(part) && part>=0 && part<=binding.args.length;
}

export function matchedPart(atlas:Atlas,topic:string,query:string){
  const binding=callGuide(atlas,topic);
  if(!binding)return 0;
  const text=' '+normalize(query).replace(/\s+/g,' ')+' ';
  return binding.args.findIndex(arg=>text.includes(' '+normalize(arg.name)+' '))+1;
}

const initialOf=(label:string)=>label.match(/[A-Za-z]/)?.[0]?.toUpperCase()??'#';
const normalize=(value:string)=>value.normalize('NFKC').toLowerCase().trim();

// Component identities are shared. Keep the reader in the current topic when
// possible, then prefer one where the item has a central role.
export function componentTopics(atlas:Atlas,node:Component,current:string|null=atlas.workflow.id) {
  const priority=(id:string)=>{
    const slice=atlas.directory.slices.get(id);
    if (id===current) return 0;
    if (slice?.chapter?.focus===node.id.slice('component.'.length)) return 1;
    if (slice?.anchor===node.id) return 2;
    if (slice?.records.traceEvents.some(step=>step.componentId===node.id)) return 3;
    return 4;
  };
  return [...(atlas.directory.members.get(node.id)??[])].sort((a,b)=>priority(a)-priority(b));
}

export function referenceEntries(atlas:Atlas,kind:EntryKind):IndexEntry[] {
  const rows:IndexEntry[]=[];
  if(kind==='Components'){
    for(const node of atlas.directory.index.values()){
      if(node.kind!=='component')continue;
      const topics=componentTopics(atlas,node);
      rows.push({
        id:node.id,heading:node.title,detail:node.responsibility,note:node.componentType.replaceAll('-',' '),
        initial:initialOf(node.title),category:node.layer,group:node.layer,
        aliases:[node.shortTitle,...node.aliases,...topics.map(id=>atlas.directory.slices.get(id)?.label??'')],
        topics,
      });
    }
  }else if(kind==='Terms'){
    for(const slice of atlas.directory.slices.values()){
      for(const term of slice.records.glossaryTerms){
        const subject=atlas.componentOf(term);
        const node=subject?atlas.directory.index.get(subject):undefined;
        if(node?.kind!=='component')throw new Error('Missing glossary anchor '+term.id);
        rows.push({
          id:term.id,heading:term.term,initial:initialOf(term.term),topics:[slice.id],
          group:slice.group,detail:term.definition,note:slice.label,subject:node.id,
          aliases:[...term.aliases,node.title,node.shortTitle,...node.aliases],
        });
      }
    }
  }else{
    for(const slice of atlas.directory.slices.values()){
      const article=reading(atlas,slice.id);
      const lab=slice.chapter?.lab;
      const title=slice.records.workflows[0]?.title??slice.label;
      const heading=kind==='Articles'?slice.label:slice.call;
      const aliases=[slice.label,slice.call,title,lab?.title??'',article?.question??''];
      if(kind==='APIs'){
        const anchor=slice.records.components.find(item=>item.id===slice.anchor);
        if(anchor)aliases.push(anchor.title,...anchor.aliases);
        const binding=callGuide(atlas,slice.id);
        if(binding)aliases.push(binding.type,...binding.args.map(item=>item.name));
      }
      rows.push({
        id:slice.id,heading,initial:initialOf(heading),topics:[slice.id],aliases,
        detail:kind==='Articles'?article?.question??title:lab?.title??title,
        note:kind==='Articles'?slice.call:slice.label,
        group:slice.group,helper:!!lab?.helper,
      });
    }
  }
  return rows.sort((a,b)=>a.heading.localeCompare(b.heading,'en',{sensitivity:'base'})||a.id.localeCompare(b.id,'en'));
}

export function findEntries(rows:IndexEntry[],query:string,group:string,initial:string) {
  const tokens=normalize(query).split(/\s+/).filter(Boolean);
  const eligible=rows.filter(row=>{
    if(group && group!==row.group)return false;
    if(!tokens.length)return true;
    const body=normalize([row.heading,row.note,row.detail,...row.aliases].join(' '));
    return tokens.every(word=>body.includes(word));
  });
  const initials=[...new Set(eligible.map(row=>row.initial))].sort();
  return {initials,matches:initial?eligible.filter(row=>row.initial===initial):eligible};
}
