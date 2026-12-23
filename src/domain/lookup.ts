import {firstStop,locate,type OfficePosition} from './office.ts';
import type {OfficeScenario} from './content/catalog-schema.ts';
import {experiments,experimentNames,type Experiment} from './experiments.ts';
import { questionPlan, taskFor, operationFor, topicFor, exampleFor, fileRequest, nearSpelling, type QueryPlan } from './question.ts';
import type { Atlas } from './atlas.ts';
import type { ContentManifest } from './content/schemas.ts';
import { scenePlace, scenes, storyEventId, type Position } from './stories.ts';
import type { Language } from './simulation/recognizer.ts';
import type { Program, Story } from './content/catalog-schema.ts';
import { callGuide } from './reference.ts';
import { outcomes, outputSymbols } from './results.ts';
import { fileKinds, fileName, type FileFocus } from './system-files.ts';

type Row=ContentManifest['searchIndex'][number];
const normalized=(value:string)=>value.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
const tokenize=(value:string)=>value.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const kinds:Record<string,string>={
  file:'Files',result:'Results',listing:'Complete examples',office:'Infrastructure',experiment:'Experiments',
  article:'Articles',api:'API reference',workflow:'Maps',component:'Components','language-example':'Code','learning-step':'Lessons',
  'trace-event':'Trace steps',relationship:'Connections','glossary-term':'Terms',claim:'Claims',source:'Sources',program:'Multi-call labs',story:'Stories',
};

function* prepare(atlas:Atlas,index:Row[]){
  const catalog=atlas.directory.catalog;
  const programs=new Map(catalog?.programs.map(p=>['workflow.'+p.id,p]));
  const examples=new Map(catalog?.listings.map(p=>['workflow.'+p.topic,p]));
  const rows:Prepared[]=[];
  for(const [i,row] of index.entries()){
    if(i%128===0)yield;
    const entity=atlas.get(row.id);
    const slice=atlas.directory.slices.get(row.id);
    const detail=entity?.kind==='learning-step'?entity.check.prompt:entity?.kind==='trace-event'?entity.summary:
      entity?.kind==='glossary-term'?entity.definition:entity?.kind==='component'?entity.responsibility:
      entity?.kind==='relationship'?entity.condition:entity?.kind==='source'?entity.locator:'';
    const lane=entity?.kind==='workflow'?slice?.call.toLowerCase():'';
    rows.push(record(row,detail,lane));
    if(slice&&catalog){
      for(const key of experimentNames){
        const spec=experiments[key];
        if(row.id!=='workflow.'+spec.anchor)continue;
        const aliases=['Interactive experiments','Experiments',spec.question,...spec.aliases];
        const entry={...row,kind:'experiment',title:spec.title,aliases};
        rows.push({...record({...entry,tokens:tokenize([entry.title,...aliases].join(' '))},spec.summary),experiment:key});
      }
      const listing=examples.get(row.id);
      if(listing){
        const aliases=[slice.call,'Complete examples','Complete '+slice.call+' example',slice.call+' complete example',
          'Complete example of '+slice.call,'Full '+slice.call+' example',slice.label];
        const entry={...row,kind:'listing',title:listing.title,aliases};
        rows.push(record({...entry,tokens:tokenize([entry.title,...aliases].join(' '))},listing.summary));
      }
      const program=programs.get(row.id);
      if(program){
        const aliases=[...new Set([...program.calls.map(call=>call.name),'Multi-call labs',slice.label])];
        const entry={...row,kind:'program',title:program.title,aliases};
        const body=[program.description,program.goal,...program.calls.map(call=>call.label)].join(' ');
        rows.push({...record({...entry,tokens:tokenize([entry.title,...aliases].join(' '))},body),program});
      }
      const guide=callGuide(atlas,slice.id);
      if(guide){
        const aliases=[slice.label,...guide.args.map(arg=>arg.name),guide.type];
        const api={...row,kind:'api',title:slice.call,aliases};
        rows.push(record({...api,tokens:tokenize([slice.call,...aliases].join(' '))},guide.result));
      }
      const article=catalog.articles[slice.id.slice(9)];
      if(!article)continue;
      const body=article.context+' '+article.answer+' '+article.experiment+' '+article.bridge;
      const named={...row,kind:'article',title:article.question,aliases:[slice.label,slice.call]};
      rows.push(record({...named,tokens:tokenize([named.title,...named.aliases].join(' '))},body));
    }
  }
  for(const [order,story] of (catalog?.stories??[]).entries()){
    const steps=scenes(story);
    const first=steps[0];
    if(!first)continue;
    const aliases=['Windows stories','Story',story.question,...story.paths.map(p=>p.name),...steps.map(frame=>frame.label)];
    const body=[story.premise,story.decision,...steps.map(s=>s.body)].join(' ');
    const row={order,id:storyEventId(first),kind:'story',title:story.title,aliases,
      tokens:tokenize([story.title,...aliases].join(' '))};
    rows.push(record(row,body,'',story));
  }
  for(const [order,office] of (catalog?.infrastructure??[]).entries()){
    const steps=office.variants.flatMap(v=>v.steps);
    const first=steps[0];
    if(!first)continue;
    const aliases=['Office network','Infrastructure','Windows infrastructure','Office map',office.question,...office.keywords,
      ...office.variants.flatMap(v=>v.keywords)];
    const body=[office.premise,office.contrast,...office.variants.map(v=>v.label),...steps.map(frame=>frame.heading)].join(' ');
    const row={id:'workflow.'+first.topic,order,kind:'office',title:office.title,aliases,
      tokens:tokenize([office.title,...aliases].join(' '))};
    rows.push({...record(row,body),office});
  }
  for(const [order,file] of (catalog?.files??[]).entries()){
    if(order%64===0)yield;
    const id='component.'+file.component;
    const aliases=[file.name.replace(/\.[^.]+$/,''),fileKinds[file.kind]];
    const row={id,order,kind:'file',title:file.name,aliases,tokens:tokenize([file.name,...aliases].join(' '))};
    const fileCalls=new Map<string,FileFocus[]>();
    for(const {topic:part,op} of file.uses){
      const topic='workflow.'+part;
      const call=op?programs.get(topic)?.calls.find(entry=>entry.op===op)?.name:atlas.directory.slices.get(topic)?.call;
      if(!call)continue;
      const key=normalized(call);
      const uses=fileCalls.get(key)??[];
      uses.push({topic,call,...(op?{op}:{})});
      fileCalls.set(key,uses);
    }
    rows.push({...record(row,file.summary),fileCalls});
  }
  // Group the same displayed value across topics. An exact code can lead
  // straight to its examples without crowding out article and API hits.
  if(catalog){
    const symbols=new Map<string,Set<string>>();
    let count=0;
    for(const slice of atlas.directory.slices.values()){
      if(++count%48===0)yield;
      for(const row of outcomes(slice)){
        for(const code of outputSymbols(row.status,row.output)){
          if(!symbols.has(code))symbols.set(code,new Set());
          symbols.get(code)?.add(slice.id);
        }
      }
    }
    for(const [title,topics] of symbols){
      const [id]=topics;
      if(id)rows.push({...record({id,order:rows.length,kind:'result',title,aliases:[],tokens:tokenize(title)},''),topics});
    }
  }
  return yield* bitmap(rows);
}

function record(row:Row,body:string,call='',story?:Story){
  const name=normalized(row.title);
  return {row,story,name,body,detail:normalized(body),call,aliases:row.aliases.map(normalized),
    tokens:body?[...new Set([...row.tokens,...tokenize(body)])]:row.tokens};
}
type Prepared=ReturnType<typeof record>&{office?:OfficeScenario;experiment?:Experiment;topics?:Set<string>;program?:Program;fileCalls?:Map<string,FileFocus[]>};
type SearchTable={rows:Prepared[];bits:Uint32Array;stride:number};
// A match for a multi-letter token must contain each of its consecutive
// character pairs. Keep a compact bitmap per pair to skip unrelated records.
// Always rank the survivors normally, including exact aliases and punctuation.
const alphabet='abcdefghijklmnopqrstuvwxyz0123456789';
const symbols=new Int8Array(128).fill(-1);
for(const [i,c] of [...alphabet].entries())symbols[c.charCodeAt(0)]=i;
function* bitmap(rows:Prepared[]){
  const stride=Math.ceil(rows.length/32);
  const bits=new Uint32Array(stride*alphabet.length**2);
  for(const [i,{row,name,detail,aliases,tokens,call,fileCalls}] of rows.entries()){
    if(i%128===0)yield;
    const block=i>>>5,mask=1<<(i%32);
    const haystack=[row.id,name,detail,call,...aliases,...tokens,...(fileCalls?.keys()??[])].join(' ');
    let left=-1;
    for(let k=0;k<haystack.length;k++){
      const right=symbols[haystack.charCodeAt(k)]??-1;
      if(left>=0&&right>=0){
        const offset=(left*alphabet.length+right)*stride+block;
        bits[offset]=(bits[offset]??0)|mask;
      }
      left=right;
    }
  }
  return {rows,bits,stride};
}
function* compatible({rows,bits,stride}:SearchTable,parts:string[]){
  const offsets:number[]=[];
  for(const part of parts){
    for(let i=1;i<part.length;i++){
      offsets.push((alphabet.indexOf(part.charAt(i-1))*alphabet.length+alphabet.indexOf(part.charAt(i)))*stride);
    }
  }
  if(!offsets.length){yield* rows;return;}
  for(let i=0;i<stride;i++){
    let mask=-1;
    for(const offset of offsets){
      mask&=bits[offset+i]??0;
      if(!mask)break;
    }
    while(mask){
      const next=rows[i*32+31-Math.clz32(mask&-mask)];
      if(next)yield next;
      mask&=mask-1;
    }
  }
}
const table=new WeakMap<Row[],SearchTable>();

const building=new WeakMap<Row[],ReturnType<typeof prepare>>();
const indexFor=(atlas:Atlas)=>atlas.directory.catalog?atlas.directory.searchIndex:atlas.manifest.searchIndex;

// Warm the lookup after the workbench opens. A query arriving mid-build can
// finish the same iterator synchronously without a second copy of the index.
function nextBatch(atlas:Atlas,index:Row[]){
  let worker=building.get(index);
  if(!worker){
    worker=prepare(atlas,index);
    building.set(index,worker);
  }
  const step=worker.next();
  if(step.done){
    table.set(index,step.value);
    building.delete(index);
    return step.value;
  }
}
export async function prepareSearch(atlas:Atlas,pause:()=>Promise<void>|undefined){
  const index=indexFor(atlas);
  while(!table.has(index)&&!nextBatch(atlas,index)){
    const pending=pause();
    if(pending)await pending;
  }
}

// A token index alone cannot distinguish C#, C and C++. Treat a language
// name at the edge of a query as a hint about code examples. Preserve the
// original query for all other entries, including names such as C++/WinRT.
const namesByLanguage:Record<string,string>={
  'c':'c/c++','c++':'c/c++','cpp':'c/c++','c/c++':'c/c++',
  'c#':'c#','c sharp':'c#',csharp:'c#',python:'python',rust:'rust',powershell:'powershell',
};
function exampleQuery(query:string){
  const prefix=/^(c\/c\+\+|c\+\+|cpp|c#|c sharp|csharp|c|rust|python|powershell)(?: |$)/.exec(query);
  const suffix=/ (c\/c\+\+|c\+\+|cpp|c#|c sharp|csharp|c|rust|python|powershell)$/.exec(query);
  // An explicit suffix wins over a language in the name of a topic.
  const leading=prefix&&!(suffix&&query.slice(0,suffix.index).endsWith(' in'))?prefix:null;
  const key=leading?.[1]??suffix?.[1];
  if(!key)return;
  const name=namesByLanguage[key];
  if(!name)return;
  let subject=leading?query.slice(leading[0].length):query.slice(0,suffix?.index).replace(/ in$/,'');
  subject=subject.replace(/^(?:example of|examples?|code for|code)(?: |$)/,'');
  // Keep the final word in phrases like "read a thread exit code".
  if(!operationFor(subject)&&!taskFor(subject))subject=subject.replace(/ (?:examples?|code)$/,'');
  // Do not treat the C in C# or C++ as a keyword prefix for every
  // record mentioning a component, call, class or command.
  const strict=name==='c/c++'||name==='c#';
  const language:Language=name==='c/c++'?'c':name==='c#'?'csharp':name==='python'?'python':name==='rust'?'rust':'powershell';
  return {name,language,strict,subject,alias:name+' '+subject};
}

function rank(item:Prepared,query:string,parts:string[],example:ReturnType<typeof exampleQuery>){
  const {row,name,detail,aliases,call,tokens}=item;
  const lab=call===query;
  if(row.kind==='result'){
    if(name===query)return {score:-1,field:'Result'};
    if(query.length>=3&&name.includes(query))return {score:name.startsWith(query)?2:3,field:'Result'};
    return;
  }
  if(lab)return {score:-1,lab,field:'API'};
  if(item.office){
    if(name===query||aliases.slice(0,5).includes(query))return {score:0,field:'Office'};
    if(aliases.includes(query))return {score:1,field:'Office'};
    if(parts.length>1&&item.office.variants.some(v=>normalized(v.label)===query))return {score:2,field:'Office'};
    if(parts.length>=2&&parts.every(word=>tokens.some(token=>token.startsWith(word))))return {score:5,field:'Office'};
    return;
  }
  if(item.experiment){
    if(aliases.includes(query))return {score:0,field:'Experiment'};
    if(query===name)return {score:1,field:'Experiment'};
    if(parts.length>0&&parts.every(word=>tokens.some(token=>token.startsWith(word)))&&
      (parts.length>=2||query.length>=4))return {score:4,field:'Experiment'};
    return;
  }
  if(row.kind==='listing'){
    // A plain API name should continue to open its editable example first.
    const subject=example?.subject??query;
    const call=aliases[0];
    if(subject===call)return {score:2,field:'Example'};
    if(subject===name||aliases.slice(1).includes(subject)||['full','complete','complete example','full example',
      'full '+call,'complete '+call,call+' complete'].includes(subject))return {score:0,field:'Example'};
  }
  if(example?.subject&&item.program){
    const operation=item.program.calls.find(c=>normalized(c.name)===example.subject);
    if(operation)return {score:1,field:'Example',palette:{language:example.language,operation}};
  }
  if(row.kind==='language-example'&&example){
    if(name!==example.name)return;
    if(!example.subject)return {score:0,field:'Language'};
    const complete=aliases.indexOf(example.alias);
    if(complete!==-1)return {score:1,alias:row.aliases[complete],field:'Example'};
    const prefix=aliases.findIndex(text=>text.startsWith(example.alias));
    if(prefix!==-1)return {score:2,alias:row.aliases[prefix],field:'Example'};
  }
  if(name===query)return {score:0,field:'Title'};
  if(row.id===query)return ['story','article','api','program','file','listing'].includes(row.kind)?undefined:{score:0,field:'ID'};
  const exact=aliases.indexOf(query);
  // A category like Driver is less specific than an exact component alias.
  if(exact!==-1)return {score:row.kind==='file'&&exact===1?2:1,alias:row.aliases[exact],field:row.kind==='api'?'Signature':'Alias'};
  if(example?.strict&&!example.subject&&query==='c')return;
  // Generic names like Read also occur in many APIs. Add only exact
  // call hits to Files so that text prefixes still find names first.
  if(item.fileCalls?.has(query))return {score:2,field:'Call'};
  if(name.startsWith(query))return {score:2,field:'Title'};
  if(name.includes(query))return {score:3,field:'Title'};
  const alias=aliases.findIndex(a=>a.includes(query));
  if(alias>=0)return {score:3,alias:row.aliases[alias],field:row.kind==='api'?'Signature':'Alias'};
  const phrase=detail.includes(query);
  if(!phrase&&(example?.strict||!parts.length||!parts.every(part=>tokens.some(token=>token.startsWith(part)))))return;
  const field=phrase?({listing:'Program summary',api:'Return value',file:'File description',article:'Reading',story:'Story',program:'Exercise','learning-step':'Question','glossary-term':'Definition',component:'Role',
    relationship:'Condition',source:'Reference','trace-event':'Explanation'} as Record<string,string>)[row.kind]:undefined;
  return {score:phrase&&parts.length>1?4:5,field:field??'Keyword'};
}

function matchStory(story:Story,query:string){
  const steps=scenes(story);
  const path=story.paths.find(p=>normalized(p.name)===query);
  const scene=steps.find(s=>normalized(s.label)===query)??path?.steps[0]??
    (normalized(story.title).includes(query)||normalized(story.question).includes(query)?undefined:
      steps.find(s=>normalized(s.label).includes(query))??story.paths.find(p=>normalized(p.name).includes(query))?.steps[0]??
      steps.find(s=>normalized(s.body).includes(query)))??steps[0];
  if(!scene)return;
  return {id:story.id,place:scenePlace(story,scene),label:scene.label,event:storyEventId(scene)};
}
export type Match=Row & {
  office?:{target:OfficePosition;question:string;branch?:string;local:boolean};
  experiment?:Experiment;
  relatedExperiment?:boolean;
  topicCount?:number;
  term?:string;
  explanation?:string;
  requested?:Language;
  fileFocus?:FileFocus;
  fileHere?:boolean;
  palette?:{language?:Language;operation:Program['calls'][number]};
  story?:{id:string;place:Position;label:string;event:string};
  score:number;field:string;lab:boolean;alias:string|undefined;group:string;category:string;detail:string;
};
function ranked(atlas:Atlas,query:string,listing:SearchTable,specific=false){
  const parts=tokenize(query);
  const example=exampleQuery(query);
  // The subject is a subset of the original query. Extra candidates still
  // go through ordinary ranking, so no unrelated keywords are introduced.
  const required=example?tokenize(example.subject):parts;
  const results:Match[]=[];
  for(const item of compatible(listing,required)){
    const hit=rank(item,query,parts,example);
    if(!hit||(specific&&hit.score>1))continue;
    const {row,body}=item;
    const uses=item.fileCalls?.get(query);
    const fileFocus=uses?.find(use=>use.topic===atlas.workflow.id&&!use.op)??uses?.find(use=>use.topic===atlas.workflow.id)??uses?.[0];
    const fileHere=item.fileCalls&& (fileFocus?fileFocus.topic===atlas.workflow.id:
      atlas.indexed.has(row.id)||Array.from(item.fileCalls.values()).some(group=>group.some(use=>use.topic===atlas.workflow.id)));
    const story=item.story?matchStory(item.story,query):undefined;
    const origin=item.topics?.has(atlas.workflow.id)?atlas.workflow.id:row.id;
    const office=item.office;
    const here=office&&locate(office,step=>step.topic===atlas.workflow.id.slice(9));
    const branch=office?.variants.findIndex(v=>normalized(v.label)===query||v.keywords.some(k=>normalized(k)===query));
    const selected=branch===0||branch===1?branch:undefined;
    const matched=office&&locate(office,s=>normalized(s.heading).includes(query));
    const position:OfficePosition|undefined=office&&(selected!==undefined?{id:office.id,variant:selected,index:0}:matched??firstStop(office.id));
    const officeHit=office&&position?{office:{target:position,question:office.question,local:!!here,
      ...(selected!==undefined||matched?{branch:office.variants[position.variant].label}:{})}}:{};
    const exercise=item.experiment;
    const attached=exercise?{experiment:exercise,relatedExperiment:experiments[exercise].topics.includes(atlas.workflow.id.slice(9))}:{};
    results.push({...row,...officeHit,...attached,...(row.kind==='listing'&&example?{requested:example.language}:{}),...(fileFocus?{fileFocus}:{}),...(fileHere===undefined?{}:{fileHere}),...(hit.palette?{palette:hit.palette}:{}),...(item.topics?{topicCount:item.topics.size,id:origin}:{}),...(story?{story,id:story.event}:{}),score:hit.score,lab:!!hit.lab,alias:hit.alias,group:hit.alias?'alias':row.kind,
      category:hit.lab?'Code':kinds[row.kind]??'Other',field:hit.field,
      detail:hit.score>=4?body:''});
  }
  results.sort((a,b)=>a.score-b.score
    ||Number(!!a.palette)-Number(!!b.palette)
    ||Number(b.fileHere??atlas.indexed.has(b.id))-Number(a.fileHere??atlas.indexed.has(a.id))
    ||(a.score===1?Number(a.field==='Signature')-Number(b.field==='Signature'):0)
    ||Number(a.kind==='file')-Number(b.kind==='file')
    ||(a.score===0?Number(a.kind==='language-example')-Number(b.kind==='language-example'):0)
    ||Number(a.kind==='article')-Number(b.kind==='article')||a.order-b.order||(a.id<b.id?-1:a.id>b.id?1:0));
  return results;
}

type SearchHint={label:string;terms:string[]};
type Response={status:'empty'|'limit'|'unavailable'}|
  {status:'ready';results:Match[];hint?:SearchHint;suggestions?:string[]};
const primary=(hit:Match)=>hit.kind==='glossary-term'||hit.kind==='component'||hit.kind==='api'||hit.kind==='file'||hit.kind==='result';
const textOf=(atlas:Atlas,hit:Match)=>{
  if(hit.kind==='result')return;
  if(hit.kind==='file')return atlas.directory.catalog?.files.find(f=>f.name===hit.title)?.summary;
  const entry=atlas.get(hit.id);
  if(entry.kind==='glossary-term')return entry.definition;
  if(entry.kind==='component')return entry.responsibility;
  if(entry.kind==='workflow'){
    const slice=atlas.directory.slices.get(hit.id);
    if(hit.kind==='api')return slice?.chapter?.lab.guide.result;
    if(hit.lab)return slice?.chapter?.lab.task;
    return slice?.chapter?.description;
  }
};
const summary=(atlas:Atlas,hit:Match,term:string)=>{
  const explanation=textOf(atlas,hit);
  return {...hit,term,...(explanation?{explanation}:{})};
};

function definitions(atlas:Atlas,listing:SearchTable,term:string){
  const candidates=ranked(atlas,term,listing,true).filter(hit=>primary(hit)&&hit.score<=1&&
    (normalized(hit.title)===term||hit.kind!=='file'&&hit.alias&&normalized(hit.alias)===term));
  const preference=(hit:Match)=>{
    if(hit.kind==='result')return 0;
    if(hit.kind==='file')return 2;
    if(hit.kind==='glossary-term'&&normalized(hit.title)===term)return 0;
    if(hit.kind==='api'&&normalized(hit.title)===term)return 2;
    if(hit.kind==='component')return normalized(hit.title)===term?1:3;
    if(hit.kind==='glossary-term')return 4;
    return 5;
  };
  return candidates.sort((a,b)=>preference(a)-preference(b)).map(hit=>summary(atlas,hit,term));
}

function suggested(atlas:Atlas,listing:SearchTable,query:string,plan:QueryPlan){
  const [term,other]=plan.terms;
  if(!term)return;
  if(other){
    const left=definitions(atlas,listing,term)[0];
    const right=definitions(atlas,listing,other)[0];
    if(!left||!right||left.id===right.id||!left.explanation||!right.explanation)return;
    return {hint:{label:'Compare',terms:[left.title,right.title]},hits:[left,right]};
  }
  const language=plan.map||plan.task||namesFor(atlas,listing).maps.has(phraseKey(term))?undefined:exampleQuery(term);
  const subject=language?.subject.replace(/^(?:the|a|an) /,'')??term;
  const match=/(?: in )?(?:c(?:\/c)?\+\+|c#|c sharp|cpp|csharp|c|python|rust|powershell)$/.exec(term);
  const task=plan.task??(match&&match.index>0?taskFor(term.slice(0,match.index).trim()):undefined)??taskFor(subject);
  const slice=task?atlas.directory.slices.get('workflow.'+task):undefined;
  const withLanguage=!!language&&!!language.subject;
  const operationId=!slice&&plan.intent!=='definition'?operationFor(subject):undefined;
  if(operationId){
    // Labels such as "release a semaphore" and "close a search" name a
    // specific lab step. One function name can cover several palette items.
    for(const program of atlas.directory.catalog?.programs??[]){
      const operation=program.calls.find(c=>c.op===operationId);
      if(!operation)continue;
      const row=ranked(atlas,normalized(operation.name),listing,true)
        .find(hit=>hit.kind==='program'&&hit.id==='workflow.'+program.id);
      if(!row)break;
      const palette={operation,...(language?{language:language.language}:{})};
      const hit={...row,palette,term:operation.name};
      const languageTitle=language&&atlas.directory.slices.get(row.id)?.records.languageExamples
        .find(l=>l.language===language.language)?.title;
      const terms=languageTitle?[operation.name,languageTitle]:[operation.name];
      const mapId=plan.map??topicFor(subject);
      const map=mapId&&!language?ranked(atlas,'workflow.'+mapId,listing,true).find(r=>r.kind==='workflow'&&r.id==='workflow.'+mapId):undefined;
      return {hint:{label:language?'Code':'Lab',terms},hits:map?[hit,summary(atlas,map,map.title)]:[hit]};
    }
  }
  if(withLanguage){
    const call=slice?.call??subject;
    const phrase=normalized(language.name+' '+call);
    const examples=ranked(atlas,phrase,listing,true).filter(hit=>hit.score<=1&&(
      hit.kind==='language-example'||hit.kind==='listing'||hit.palette));
    if(slice){
      const target=slice.records.languageExamples.find(row=>row.language===language.language);
      const first=examples.findIndex(hit=>hit.id===target?.id);
      if(first!==-1)examples.unshift(...examples.splice(first,1));
    }
    if(!slice&&normalized(call)==='createfilew'){
      const original=atlas.directory.slices.get(atlas.manifest.pack.entryWorkflowId);
      const first=examples.findIndex(hit=>original?.records.languageExamples.some(row=>row.id===hit.id));
      if(first!==-1)examples.unshift(...examples.splice(first,1));
    }
    if(!examples.length){
      // An area may explain a task without supplying a call to perform it.
      const topic=topicFor(subject);
      const path=topic?atlas.directory.slices.get('workflow.'+topic):undefined;
      if(!path)return;
      const map=ranked(atlas,path.id,listing,true).find(hit=>hit.kind==='workflow'&&hit.id===path.id);
      if(!map)return;
      return {hint:{label:'Related map',terms:[path.label]},hits:[{...summary(atlas,map,path.label),field:'Topic',alias:path.label}]};
    }
    if(!slice&&query===term)return;
    const name=examples[0]?.title;
    const display=examples[0]?.palette?.operation.name??(name&&examples[0]?.kind==='language-example'?
      atlas.directory.slices.get(atlas.directory.members.get(examples[0].id)?.[0]??'')?.call:undefined);
    return {hint:{label:'Code',terms:[display??call,language.name==='c/c++'?'C/C++':language.name==='c#'?'C#':language.name==='powershell'?'PowerShell':language.name==='rust'?'Rust':'Python']},
      hits:examples.map(hit=>({...hit,term:call}))};
  }
  const hits:Match[]=[];
  const add=(hit:Match|undefined)=>{if(hit)hits.push(hit);};
  const defs=definitions(atlas,listing,term);
  if(plan.intent==='definition'&&(!plan.map||defs[0]?.kind!=='file'))add(defs[0]);
  if(slice){
    const lab=ranked(atlas,normalized(slice.call),listing,true).find(r=>r.lab&&r.id===slice.id);
    if(lab)add(summary(atlas,lab,slice.call));
  }
  const mapped=plan.map?'workflow.'+plan.map:namesFor(atlas,listing).maps.get(phraseKey(term));
  const map=mapped?atlas.directory.slices.get(mapped):undefined;
  if(map){
    const route=ranked(atlas,map.id,listing,true).find(r=>r.id===map.id&&r.kind==='workflow');
    if(route)add({...summary(atlas,route,map.label),field:'Topic',alias:map.label});
  }
  if(plan.intent!=='definition'&&!slice){
    const lab=ranked(atlas,term,listing,true).find(r=>r.lab);
    if(lab)add(summary(atlas,lab,term));
  }
  hits.push(...defs);
  const first=hits[0];
  if(!first)return;
  const label=first.kind==='file'?'File':first.lab?'Lab':first.kind==='workflow'?'Map':first.kind==='result'?'Result':'Look up';
  return {hint:{label,terms:[first.lab?atlas.directory.slices.get(first.id)?.call??first.title:
    first.kind==='workflow'?map?.label??term:first.alias??first.title]},hits};
}

function spellings(listing:SearchTable,term:string){
  if(term.length<5||term.length>48||!/^([a-z][a-z0-9_-]*)(?:\.[a-z0-9]+)?$/.test(term))return [];
  const names=new Map<string,string>();
  for(const {row,name,aliases} of listing.rows){
    if(row.kind!=='api'&&row.kind!=='component'&&row.kind!=='glossary-term'&&row.kind!=='file'&&row.kind!=='result')continue;
    const add=(text:string,original:string)=>{
      if(!names.has(text)&&nearSpelling(term,text))names.set(text,original);
    };
    add(name,row.title);
    if(row.kind==='component')for(const [i,alias] of aliases.entries())add(alias,row.aliases[i]??alias);
  }
  return [...names.values()].slice(0,3);
}

// A request for an investigation searches its questions, topics and calls.
// It must not displace an exact API result for someone looking for code.
function questionMatches(atlas:Atlas,query:string):Match[]|undefined{
  const data=atlas.directory.catalog;
  if(!data||!/^(?:investigate|investigations?)(?: |$)/.test(query))return;
  const text=query.includes(' ')?query.slice(query.indexOf(' ')+1):'';
  const words=text.split(' ');
  const calls=new Map(data.programs.map(p=>[p.id,p.calls.map(c=>c.name)]));
  const results:Match[]=[];
  for(const path of atlas.directory.slices.values()){
    const key=path.id.slice(9);
    const entry=data.articles[key];
    if(!entry)continue;
    const aliases=[key,path.label,path.call,...(calls.get(key)??[])];
    const title=entry.question;
    const exact=aliases.map(normalized);
    const pool=normalized(title+' '+aliases.join(' '));
    if(!words.every(term=>pool.includes(term)))continue;
    const score=!text?0:exact.slice(0,3).includes(text)?-2:exact.includes(text)||normalized(title)===text?-1:0;
    results.push({id:path.id,order:results.length,kind:'investigation',category:'Investigations',
      title,aliases,tokens:tokenize(pool),score,lab:false,alias:undefined,group:'investigation',
      term:text,field:'Question',detail:path.call+' · '+path.label});
  }
  return results.sort((a,b)=>a.score-b.score||Number(b.id===atlas.workflow.id)-Number(a.id===atlas.workflow.id)||a.order-b.order);
}

type TopicGroup={title:string;kind:'Subject'|'Section';topics:string[]};
type Names={maps:Map<string,string>;groups:Map<string,TopicGroup>;byId:Map<string,Row>};
const catalogNames=new WeakMap<SearchTable,Names>();
const phraseKey=(value:string)=>normalized(value).replace(/\s*&\s*/g,' and ').replace(/\s*\/\s*/g,'/');

// The directory also supplies search vocabulary. Do not write answers or
// duplicate the syllabus in the parser. Preserve the order of each section.
function namesFor(atlas:Atlas,listing:SearchTable){
  const previous=catalogNames.get(listing);
  if(previous)return previous;
  const maps=new Map<string,string>(),groups=new Map<string,TopicGroup>();
  const byId=new Map<string,Row>();
  for(const {row} of listing.rows){
    if(row.kind==='workflow'||row.kind==='language-example')byId.set(row.id,row);
  }
  for(const path of atlas.directory.slices.values()){
    maps.set(phraseKey(path.label),path.id);
    const row=byId.get(path.id);
    if(row)maps.set(phraseKey(row.title),path.id);
  }
  for(const area of atlas.directory.catalog?.contents??[]){
    groups.set(phraseKey(area.title),{title:area.title,kind:'Subject',topics:area.sections.flatMap(section=>section.topics)});
    for(const section of area.sections){
      groups.set(phraseKey(section.title),{title:section.title,kind:'Section',topics:section.topics});
    }
  }
  const result={maps,groups,byId};
  catalogNames.set(listing,result);
  return result;
}

function directoryHits(atlas:Atlas,listing:SearchTable,query:string,direct:Match[]){
  const data=namesFor(atlas,listing);
  const getMap=(text:string)=>{
    const alias=topicFor(text);
    const id=data.maps.get(phraseKey(text))??(alias?'workflow.'+alias:undefined);
    return id?atlas.directory.slices.get(id):undefined;
  };
  const text=query.replace(/[?!.]+$/,'').trim();
  const forGroup=/^(?:topics (?:in|on|for)|list topics in|browse topics in|subject|section) (.+)$/.exec(text);
  const requested=/^(?:open|go to|find|explore|show me|explain|browse|read about|learn about|tell me about|i want to (?:explore|learn about|understand)|how (?:do|can) i interact with) (.+)$/.exec(text);
  const focus=(forGroup?.[1]??requested?.[1]??text).replace(/^the /,'');
  const label=focus.replace(/^(?:the )?(?:map of|map for|topic) /,'');
  const exact=data.maps.get(phraseKey(label));
  const group=data.groups.get(phraseKey(label));
  const explicit=!!(requested||forGroup)||label!==focus;
  if(direct[0]&&(direct[0].lab||['article','file','experiment','story','office','result'].includes(direct[0].kind))&&direct[0].score<=0)return;
  const hit=(row:Row,field:string,alias:string):Match=>({...row,field,alias,lab:false,
    score:0,detail:'',group:row.kind,category:kinds[row.kind]??'Maps',term:alias});
  const mapResult=(id:string)=>{
    const row=data.byId.get(id),path=atlas.directory.slices.get(id);
    return row&&path?summary(atlas,hit(row,'Topic',path.label),path.label):undefined;
  };
  if(group&&(forGroup||!exact&&(!direct[0]||direct[0].score>1||explicit))){
    const hits=group.topics.flatMap(key=>{
      const row=mapResult('workflow.'+key);
      return row?[row]:[];
    });
    // An everyday phrase such as "sockets" can also name a section.
    // Put the overview first unless the reader explicitly asked for its contents.
    const topic=!forGroup&&topicFor(label);
    const overview=topic&&mapResult('workflow.'+topic);
    if(overview)hits.unshift(overview);
    if(hits.length)return {hint:{label:group.kind,terms:[group.title]},hits:uniqueMatches(hits),keep:!explicit};
  }
  if(forGroup&&!exact&&!topicFor(label))return;
  if(exact||explicit){
    const path=getMap(label);
    const map=path&&mapResult(path.id);
    if(map&&path){
      const related=topicFor(label);
      const other=related&&'workflow.'+related!==path.id?mapResult('workflow.'+related):undefined;
      return {hint:{label:'Map',terms:[path.label]},hits:other?[map,other]:[map],keep:!explicit};
    }
  }
  // Match the exact label before parsing a language. For example,
  // "PowerShell objects in Python" is a request for Python.
  const coding=text.replace(/^(?:how (?:do|can|would|should) (?:i|we|you)|how to|show me how to|show me|can you show me|i want to) /,'')
    .replace(/^(?:use|interact with|work with|access|explore|learn about|see) (?:the |a |an )?/,'')
    .replace(/ (?:using|with) (c(?:\/c)?\+\+|c#|c sharp|cpp|csharp|c|python|rust|powershell)$/,' in $1');
  const lang=exampleQuery(coding);
  if(!lang?.subject)return;
  const subject=lang.subject.replace(/^the /,'');
  // A question about a specific lab step can also match a chapter title.
  if(operationFor(subject)&&/^(?:how |show me how |i want to )/.test(text))return;
  const alias=exampleFor(subject);
  const id=data.maps.get(phraseKey(subject))??(alias?'workflow.'+alias:undefined);
  const path=id?atlas.directory.slices.get(id):undefined;
  if(!path)return;
  const example=path.records.languageExamples.find(item=>item.language===lang.language);
  const row=example&&data.byId.get(example.id);
  if(!row)return;
  return {hint:{label:'Code',terms:[path.call,row.title]},hits:[hit(row,'Example',path.label)],keep:true};
}

function uniqueMatches(items:Match[]){
  const keys=new Set<string>();
  return items.filter(hit=>{
    const key=hit.kind+' '+(hit.kind==='result'||hit.kind==='file'?hit.title:hit.office?.target.id??hit.story?.id??hit.id);
    if(keys.has(key))return false;
    keys.add(key);
    return true;
  });
}

export function search(atlas:Atlas,input:string,exactWords=false):Response{
  const index=indexFor(atlas);
  if(!index.length)return {status:'unavailable'};
  if(input.length>100)return {status:'limit'};
  const query=normalized(fileName(input));
  if(!query)return {status:'empty'};
  let listing=table.get(index);
  while(!listing)listing=nextBatch(atlas,index);
  const direct=ranked(atlas,query,listing);
  const original={status:'ready',results:direct} as const;
  if(!atlas.directory.catalog||exactWords)return original;
  const catalog=directoryHits(atlas,listing,query,direct);
  if(catalog)return {status:'ready',hint:catalog.hint,results:catalog.keep?uniqueMatches([...catalog.hits,...direct]):catalog.hits};
  if(direct[0]&&direct[0].score<=0)return original;
  const plans=questionMatches(atlas,query);
  if(plans?.length)return {status:'ready',results:plans};
  const file=fileRequest(query);
  if(file?.type){
    const kind=file.type;
    const names=ranked(atlas,file.call,listing)
      .filter(hit=>hit.kind==='file'&&hit.fileFocus&&(hit.aliases[1]===fileKinds[kind==='file'?'library':kind]||
        (kind==='header'&&hit.aliases[1]===fileKinds.include)||kind==='file'));
    if(kind==='header')names.sort((a,b)=>Number(a.aliases[1]===fileKinds.include)-Number(b.aliases[1]===fileKinds.include));
    const call=names[0]?.fileFocus?.call;
    if(call){
      return {status:'ready',results:names.map(hit=>({...hit,term:call})),
        hint:{label:kind==='file'?'Files':kind==='header'?'Headers':fileKinds[kind],terms:[call]}};
    }
  }
  const plan=questionPlan(query);
  const top=plan&&suggested(atlas,listing,query,plan);
  if(top){
    const keep=plan?.intent==='lookup'||plan?.terms[0]===query&&direct[0]?.score===1;
    // A story choice can also be a natural question. Keep the exact
    // destination below its definition so a user can follow the branch.
    const extra=keep?direct:direct.filter(hit=>hit.story&&hit.score===1&&hit.alias&&normalized(hit.alias)===query);
    const results=uniqueMatches([...top.hits,...extra]);
    return {status:'ready',results,hint:top.hint};
  }
  if(!direct.length){
    const term=plan?.terms.length===1?plan.terms[0]??query:query;
    const suggestions=spellings(listing,term);
    if(suggestions.length)return {status:'ready',results:direct,suggestions};
  }
  return original;
}

// Excerpts always retain the original code units. Only use a normalized
// match as a ranking cue when its offsets would differ from the display.
export function excerpt(source:string,input:string,limit=112) {
  const text=source.toLowerCase();
  const query=normalized(input);
  const words=[query,...tokenize(query).sort((a,b)=>b.length-a.length)];
  const word=words.find(q=>q&&text.includes(q));
  const position=word&&source.length===text.length?text.indexOf(word):-1;
  const start=Math.max(0,position-Math.floor((limit-(word?.length??0))/3));
  const end=Math.min(source.length,start+limit);
  const at=Math.max(0,position);
  const length=position>=0?word?.length??0:0;
  return {
    before:(start?'…':'')+source.slice(start,at),match:source.slice(at,at+length),
    after:source.slice(at+length,end)+(end<source.length?'…':''),
  };
}
