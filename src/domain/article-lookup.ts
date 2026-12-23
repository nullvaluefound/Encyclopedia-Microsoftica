import type { Atlas, Evidence } from './atlas.ts';
import { articleContext, callGuide, componentTopics, reading } from './reference.ts';
import { fileGuide } from './content/file-open.ts';

export type LookupKind='Term'|'Component'|'Call'|'Parameter'|'Passage';

type Passage={label:string;section:string;text:string;folded:string;evidence:Evidence;step?:number};
export type LookupItem={
  kind:LookupKind;
  key:string;
  title:string;
  detail:string;
  hint:string;
  topics:string[];
  component:string;
  evidence:Evidence;
  helper?:boolean;
  part?:number;
  excerpts?:Passage[];
};
type Indexed=LookupItem & {name:string;aliases:string[];text:string};
export type LookupHit={item:LookupItem;topic:string;local:boolean;excerpt?:Passage};
type Directory=Atlas['directory'];
const dictionaries=new WeakMap<Directory,Indexed[]>();

// Folding keeps accents and technical names, including .NET, C++, C# and I/O.
// Treat prose punctuation, hyphens and repeated spaces as word boundaries.
const fold=(text:string)=>text.normalize('NFKC').toLowerCase()
  .replace(/[\s,;:!?'"“”‘’()[\]{}<>«»=—–‐‑-]+/gu,' ').trim().replace(/\.$/,'');
export const lookupLimit=96;

// Phrases used by the introductory article for the related ReadFile fields.
const readTerms=new Map([
  ['hFile',['handle','file handle','file cursor','current file position','file position']],
  ['lpBuffer',['buffer','destination buffer']],
  ['nNumberOfBytesToRead',['requested count','requested size']],
  ['lpNumberOfBytesRead',['byte count','returned count','transfer count']],
]);

function dictionary(atlas:Atlas){
  const directory=atlas.directory;
  const prior=dictionaries.get(directory);
  if(prior)return prior;
  const rows:Indexed[]=[];
  function add(item:LookupItem,aliases:string[]=[],related:string[]=[]){
    const name=fold(item.title);
    const alternatives=aliases.map(fold).filter(Boolean);
    const text=[name,...alternatives,fold(item.detail),fold(item.hint),...related.map(fold)].join(' ');
    rows.push({...item,name,aliases:alternatives,text});
  }
  for(const slice of directory.slices.values()){
    const {id,anchor,call,records,chapter}=slice;
    const topics=[id];
    for(const term of records.glossaryTerms){
      const component=atlas.componentOf(term)??anchor;
      const node=atlas.node(component);
      add({kind:'Term',key:term.id,title:term.term,detail:term.definition,hint:slice.label,
        topics,component,evidence:term},term.aliases,[node.title,node.shortTitle,...node.aliases]);
    }
    const guide=callGuide(atlas,id);
    const example=records.languageExamples[0];
    const lab=chapter?.lab;
    if(guide&&example){
      const shared={topics,component:anchor,evidence:example,helper:!!lab?.helper};
      add({...shared,kind:'Call',key:'call.'+id,title:call,part:0,
        detail:guide.result,hint:'Returns '+guide.type},[lab?.title??'',guide.type]);
      guide.args.forEach((arg,index)=>{
        add({...shared,kind:'Parameter',key:'arg.'+index+'.'+id,title:arg.name,part:index+1,
          detail:arg.note,hint:call+' · '+arg.flow},[call+' '+arg.name,...(id==='workflow.windows'?readTerms.get(arg.name)??[]:[])]);
      });
    }
    const article=reading(atlas,id);
    const workflow=records.workflows[0];
    if(article&&workflow){
      const notes=lab?.guide??fileGuide;
      const excerpts:Passage[]=[];
      const {scope,limit}=articleContext(workflow,chapter);
      const excerpt=(label:string,section:string,text:string,evidence:Evidence,step?:number)=>{
        if(text)excerpts.push({label,section,text,folded:fold(text),evidence,...(step===undefined?{}:{step})});
      };
      excerpt('Short answer','title',article.answer,workflow);
      excerpt('Introduction','title',article.context,workflow);
      excerpt('Scope','steps',scope,workflow);
      workflow.eventIds.forEach((eventId,i)=>{
        const event=directory.index.get(eventId);
        if(event?.kind==='trace-event')excerpt('Step '+(i+1),'step-'+i,event.summary,event,i);
      });
      excerpt('Limits','limit',limit,workflow);
      excerpt('Experiment','experiment',article.experiment,example??workflow);
      excerpt('Input','experiment',notes.input,example??workflow);
      excerpt('Result','experiment',notes.result,example??workflow);
      add({kind:'Passage',key:'passage.'+id,title:article.question,detail:article.answer,hint:slice.label,
        component:anchor,topics,evidence:workflow,excerpts},[slice.label]);
    }
  }
  for(const node of directory.index.values()){
    if(node.kind!=='component')continue;
    const topics=componentTopics(atlas,node,null);
    add({kind:'Component',key:node.id,title:node.title,detail:node.responsibility,hint:node.componentType.replaceAll('-',' '),
      topics,component:node.id,evidence:node},[node.shortTitle,...node.aliases]);
  }
  dictionaries.set(directory,rows);
  return rows;
}

type Ranked=LookupHit&{rank:number};
const priority:Record<LookupKind,number>={Term:0,Call:1,Component:2,Parameter:3,Passage:4};

// Empty search is a pocket index for the open article. When searching the
// whole book, resolve shared components in the current topic whenever possible.
export function articleLookup(atlas:Atlas,query:string,kind:LookupKind|'All'='All',onlyHere=false):LookupHit[]{
  const subject=atlas.workflow.id;
  const phrase=fold(query.slice(0,lookupLimit));
  const words=phrase.split(' ');
  const hits:Ranked[]=[];
  for(const item of dictionary(atlas)){
    if(kind!=='All'&&kind!==item.kind)continue;
    const local=item.topics.includes(subject);
    if(!local&&(onlyHere||!phrase))continue;
    const topic=local?subject:item.topics[0];
    if(!topic)continue;
    let rank=0;
    const excerpt=phrase?item.excerpts?.find(row=>row.folded.includes(phrase)):undefined;
    if(phrase){
      if(item.name===phrase)rank=0;
      else if(item.aliases.includes(phrase))rank=1;
      else if(item.name.startsWith(phrase))rank=2;
      else if(item.name.includes(phrase))rank=3;
      else if(item.aliases.some(other=>other.includes(phrase)))rank=4;
      else if(item.text.includes(phrase))rank=5;
      else if(excerpt)rank=6;
      else if(words.length>1&&words.every(word=>item.text.includes(word)))rank=7;
      else continue;
    }
    // A definition or an exact name always outranks a paragraph containing it.
    // A matching local explanation comes before a distant incidental mention.
    const score=rank<=1?rank+(local?0:2):rank+2+(local?0:3);
    hits.push({item,local,topic,rank:score,...(excerpt?{excerpt}:{})});
  }
  hits.sort((a,b)=>a.rank-b.rank||priority[a.item.kind]-priority[b.item.kind]||
    a.item.title.localeCompare(b.item.title,'en')||a.item.key.localeCompare(b.item.key,'en'));
  return hits;
}
