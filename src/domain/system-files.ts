import type { Directory } from './content/catalog.ts';
import type { SystemFile, Operation } from './content/catalog-schema.ts';

export const fileKinds:Record<SystemFile['kind'],string>={
  startup:'Startup image',program:'Program',library:'Library',driver:'Driver',assembly:'.NET assembly',
  contract:'API set',console:'Management console',data:'System data',image:'Windows image',
  header:'Declaration header',include:'Include header',link:'Linker input',
};

export function isBuildFile(file:SystemFile){
  return file.kind==='header'||file.kind==='include'||file.kind==='link';
}

export type FileFocus={topic:string;call:string;op?:Operation};
export type FileTarget={name:string;focus?:FileFocus|undefined};

export type FileExample={
  topic:string; name:string; label:string; source:string; op?:Operation; purpose?:string;
};

export type FileEntry={
  file:SystemFile; title:string; label:string; examples:FileExample[];
};

const normalize=(s:string)=>s.normalize('NFKC').toLowerCase().trim();
const filePattern=/^(?:[a-z0-9_-]+\.)+(?:exe|dll|sys|efi|drv|msc|wim|h|lib)$/i;
// Accept a pasted path as a lookup convenience. Only the base name is compared.
export function fileName(input:string){
  const name=normalize(input).replace(/^["']|["']$/g,'');
  const base=name.split(/[\\/]/).at(-1)??'';
  return filePattern.test(base)?base:input;
}

export function fileEntries(directory:Directory){
  const programs=new Map(directory.catalog?.programs.map(program=>[program.id,program]));
  return (directory.catalog?.files??[]).map(file=>{
    const topic=directory.slices.get('workflow.'+file.topic);
    const component=topic?.records.components.find(c=>c.id==='component.'+file.component);
    const examples:FileExample[]=file.uses.flatMap(use=>{
      const slice=directory.slices.get('workflow.'+use.topic);
      const operation=use.op&&programs.get(use.topic)?.calls.find(call=>call.op===use.op);
      if(!slice||use.op&&!operation)return [];
      return [{topic:slice.id,label:slice.label,name:operation?operation.name:slice.call,source:use.source,
        ...(operation?{op:operation.op,purpose:operation.label}:{})}];
    }).sort((a,b)=>a.name.localeCompare(b.name,'en')||Number(!!a.op)-Number(!!b.op)||a.label.localeCompare(b.label,'en'));
    return {file,title:component?.title??'',label:topic?.label??'',examples};
  }).sort((a,b)=>a.file.name.localeCompare(b.file.name,'en'));
}

// An item can represent a map node, occur in an API's Requirements table,
// or do both. Do not assign the current example's files to every participant.
export function fileLinks(directory:Directory,topic:string,component?:string,op?:Operation){
  const slice=directory.slices.get(topic);
  const direct:SystemFile[]=[];
  const cited:SystemFile[]=[];
  const build:SystemFile[]=[];
  const relatedBuild:SystemFile[]=[];
  for(const file of directory.catalog?.files??[]){
    if(!op&&!isBuildFile(file)&&'component.'+file.component===component)direct.push(file);
    else if(slice&&(!component||component===slice.anchor)&&
      file.uses.some(use=>use.op===op&&'workflow.'+use.topic===topic)){
      (isBuildFile(file)?build:cited).push(file);
    }else if(!op&&isBuildFile(file)&&'component.'+file.component===component)relatedBuild.push(file);
  }
  const stages=['include','header','link'];
  build.sort((a,b)=>stages.indexOf(a.kind)-stages.indexOf(b.kind));
  return {direct,cited,build,relatedBuild};
}

export function fileNeighbors(directory:Directory,file:SystemFile){
  if(isBuildFile(file))return {same:[],linked:[]};
  const id='component.'+file.component;
  const names=new Map<string,SystemFile[]>();
  for(const row of directory.catalog?.files??[]){
    if(row.name===file.name||isBuildFile(row))continue;
    const key='component.'+row.component;
    const group=names.get(key)??[];
    group.push(row);
    names.set(key,group);
  }
  const same=names.get(id)??[];
  const seen=new Set<string>();
  const order=(topic:string)=>Number(topic!=='workflow.'+file.topic);
  const topics=[...(directory.members.get(id)??[])].sort((a,b)=>order(a)-order(b));
  const linked=topics.flatMap(topic=>{
    const slice=directory.slices.get(topic);
    if(!slice)return [];
    return slice.records.relationships.flatMap(edge=>{
      const key=edge.fromId===id?edge.toId:edge.toId===id?edge.fromId:undefined;
      const group=key&&names.get(key);
      if(!key||!group||seen.has(key))return [];
      const from=directory.index.get(edge.fromId),to=directory.index.get(edge.toId);
      if(from?.kind!=='component'||to?.kind!=='component')return [];
      seen.add(key);
      return [{topic,title:slice.label,edge,from,to,group}];
    });
  });
  return {same,linked};
}

function includes(body:string,parts:string[]){
  const value=normalize(body);
  return parts.every(part=>value.includes(part));
}
export function findFiles(entries:FileEntry[],query:string,kind:string){
  const term=normalize(fileName(query));
  const parts=term.split(/\s+/);
  return entries.flatMap(entry=>{
    const {file,title,label,examples}=entry;
    if(kind&&file.kind!==kind)return [];
    const name=normalize(file.name);
    const words=[name,title,label,fileKinds[file.kind],file.summary].join(' ');
    const score=!term?1:name===term?8:name.startsWith(term)?7:name.includes(term)?6:
      examples.some(row=>normalize(row.name)===term)?5:includes(title+' '+label,parts)?4:
      includes(words,parts)?3:examples.some(row=>includes(words+' '+row.name+' '+row.label,parts))?2:0;
    return score?[{entry,score}]:[];
  }).sort((a,b)=>b.score-a.score).map(row=>row.entry);
}

export function examplesFor(rows:FileExample[],query:string,kind:string){
  const parts=normalize(query).split(/\s+/);
  return rows.filter(row=>(!kind||(row.op?'program':'api')===kind)&&
    includes([row.name,row.label,row.purpose].join(' '),parts));
}
