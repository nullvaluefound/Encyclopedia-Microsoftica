import { title, type Evidence, type Source } from './atlas.ts';
import type { Directory, Slice } from './content/catalog.ts';
import type { FileFocus } from './system-files.ts';
import type { Operation } from './content/catalog-schema.ts';

export const roles:Record<Source['evidenceRole'],string>={
  'primary-contract':'API contract','architecture-path':'Architecture','driver-model':'Driver model',license:'License',
};

export const useNames:Record<Evidence['kind']|'operation'|'file'|'listing',string>={
  component:'Component',claim:'Claim',relationship:'Connection','trace-event':'Trace step',
  'glossary-term':'Definition','language-example':'Code example',workflow:'Map',
  'learning-step':'Knowledge check',operation:'Multi-call lab',file:'Windows file',listing:'Complete example',
};

export type SourceUse={
  id:string; kind:keyof typeof useNames; label:string; detail:string; op?:Operation; fileFocus?:FileFocus;
};
export type SourceTopic={
  id:string; label:string; group:string; call:string; uses:SourceUse[]; citations:Source[];
};
export type SourcePage={url:string; citations:Source[]; topics:SourceTopic[]};

function describe(item:Evidence,slice:Slice):SourceUse {
  const {kind,id}=item;
  const label=kind==='language-example'?slice.call+' · '+item.title:title(item);
  const node=(id:string)=>slice.records.components.find(n=>n.id===id)?.title??'';
  let detail='';
  switch(kind){
    case 'component': detail=item.responsibility;break;
    case 'relationship':detail=node(item.fromId)+' → '+node(item.toId);break;
    case 'trace-event':detail=item.summary;break;
    case 'glossary-term':detail=item.definition;break;
    case 'learning-step':detail=item.goal;break;
    case 'language-example':detail=item.subset;break;
    case 'workflow':detail=slice.chapter?.model??'';break;
  }
  return {id,kind,label,detail};
}

// A page may have several locators. Keep the exact citations and the topic
// memberships of shared components so each return trip opens the right map.
export function sourcePages(directory:Directory) {
  const index=new Map<string,SourcePage>();
  const urls=new Map<string,string>();
  for(const row of directory.index.values()){
    if(row.kind!=='source')continue;
    let page=index.get(row.url);
    if(!page){
      page={url:row.url,citations:[],topics:[]};
      index.set(row.url,page);
    }
    page.citations.push(row);
    urls.set(row.id,row.url);
  }
  // Keep the source of each call-to-file association in the topic that
  // uses it. The general file article can belong to another map entirely.
  const files=new Map<string,Map<string,Map<string,SourceUse>>>();
  function registerFile(topic:string,source:string,use:SourceUse){
    const url=urls.get('source.atlas.'+source);
    if(!url)return;
    const byUrl=files.get(topic)??new Map<string,Map<string,SourceUse>>();
    const rows=byUrl.get(url)??new Map<string,SourceUse>();
    const previous=rows.get(use.id);
    if(!previous?.fileFocus||previous.fileFocus.op&&!use.fileFocus?.op)rows.set(use.id,use);
    byUrl.set(url,rows);
    files.set(topic,byUrl);
  }
  const programs=new Map(directory.catalog?.programs.map(item=>[item.id,item]));
  for(const file of directory.catalog?.files??[]){
    const use:SourceUse={id:'file.'+file.name,kind:'file',label:file.name,detail:file.summary};
    for(const source of file.sources)registerFile('workflow.'+file.topic,source,use);
    for(const {topic,source,op} of file.uses){
      const id='workflow.'+topic;
      const call=op?programs.get(topic)?.calls.find(c=>c.op===op)?.name:directory.slices.get(id)?.call;
      if(call)registerFile(id,source,{...use,fileFocus:{topic:id,call,...(op?{op}:{})}});
    }
  }
  for(const slice of directory.slices.values()){
    const byPage=new Map<string,SourceTopic>();
    // Supplement an immutable topic with sources used by its standalone
    // example. A shared URL counts once even across different citation IDs.
    const listing=directory.catalog?.listings.find(row=>'workflow.'+row.topic===slice.id);
    const citations=new Set<Source>(slice.records.sources);
    for(const key of listing?.sources??[]){
      const ref=directory.index.get('source.atlas.'+key);
      if(ref?.kind==='source')citations.add(ref);
    }
    for(const source of citations){
      const page=index.get(source.url);
      if(!page)continue;
      let topic=byPage.get(source.url);
      if(!topic){
        topic={id:slice.id,label:slice.label,group:slice.group,call:slice.call,uses:[],citations:[]};
        page.topics.push(topic);
        byPage.set(page.url,topic);
      }
      topic.citations.push(source);
    }
    function add(use:SourceUse,ids:string[]){
      for(const url of new Set(ids.map(id=>urls.get(id)))){
        if(url)byPage.get(url)?.uses.push(use);
      }
    }
    for(const collection of Object.values(slice.records)){
      for(const item of collection)if(item.kind!=='source')add(describe(item,slice),item.sourceIds);
    }
    const program=directory.catalog?.programs.find(p=>p.id===slice.chapter?.id);
    for(const [url,uses] of files.get(slice.id)??[])byPage.get(url)?.uses.push(...uses.values());
    if(listing)add({
      id:'listing.'+listing.topic,kind:'listing',label:listing.title,detail:listing.summary,
    },listing.sources.map(key=>'source.atlas.'+key));
    for(const call of program?.calls??[]){
      add({id:call.op,op:call.op,kind:'operation',label:call.name+' · '+call.label,detail:call.guidance},
        call.sources.map(key=>'source.atlas.'+key));
    }
  }
  for(const page of index.values())page.topics.sort((a,b)=>a.label.localeCompare(b.label,'en'));
  return [...index.values()].sort((a,b)=>(a.citations[0]?.title??'').localeCompare(b.citations[0]?.title??'','en'));
}

const normalize=(s:string)=>s.normalize('NFKC').toLowerCase();
export type SourceFilters={query:string;role:string;scope:string;kind:string};
export function sourceRank({query,role,scope,kind}:SourceFilters){
  const phrase=normalize(query).trim().replace(/\s+/g,' ');
  const key=phrase.startsWith('https://')?phrase.replace(/[?#].*$/,'').replace(/\/$/,''):phrase;
  const terms=key.split(' ').filter(Boolean);
  return (topic:SourceTopic)=>{
    if(scope&&topic.id!==scope||kind&&!topic.uses.some(use=>use.kind===kind))return 0;
    let best=0;
    for(const ref of topic.citations){
      if(role && ref.evidenceRole!==role)continue;
      if(!key)return 1;
      const heading=normalize(ref.title);
      const cite=normalize([ref.url,ref.title,ref.locator,ref.publisher,ref.reviewedAt,ref.updatedAt,ref.id].join(' '));
      const fields=cite+' '+normalize([topic.label,topic.group,topic.call,...topic.uses.filter(use=>use.kind==='file'||use.kind==='listing').map(use=>use.label)].join(' '));
      if(heading===key||normalize(ref.url)===key)return 6;
      const rank=heading.startsWith(key)?5:heading.includes(key)?4:terms.every(term=>heading.includes(term))?3:
        terms.every(term=>cite.includes(term))?2:terms.every(term=>fields.includes(term))?1:0;
      best=Math.max(best,rank);
    }
    return best;
  };
}

export function findSources(pages:SourcePage[],filters:SourceFilters){
  const rank=sourceRank(filters);
  const hits=pages.map(page=>({page,score:Math.max(0,...page.topics.map(rank))})).filter(hit=>hit.score)
    .sort((a,b)=>b.score-a.score);
  return (filters.query.trim().toLowerCase().startsWith('https://')&&hits[0]?.score===6?
    hits.filter(hit=>hit.score===6):hits).map(hit=>hit.page);
}
