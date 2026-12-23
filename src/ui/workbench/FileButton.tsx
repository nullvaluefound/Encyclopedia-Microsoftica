import { createContext, useContext } from 'react';
import { fileKinds, fileLinks, type FileFocus } from '../../domain/system-files.ts';
import type { Operation, SystemFile } from '../../domain/content/catalog-schema.ts';
import { dialogOpener } from './focus';
import { Icon } from './Icon';
import { useBench } from './session';

type FileOpener=(name:string,focus?:FileFocus)=>void;
export const FileBrowser=createContext<FileOpener|undefined>(undefined);

function stage(file:SystemFile){
  switch(file.kind){
    case 'header':return ['Declaration','Find the call or interface here.'];
    case 'include':return ['Include','Bring declarations into a source file.'];
    case 'link':return ['Link','Supply this library to the linker.'];
    case 'contract':return ['API set','Windows resolves the host at run time.'];
    case 'library':return ['Library','Runtime DLL in the reference.'];
    case 'driver':return ['Driver','Implements driver services.'];
    case 'assembly':return ['Assembly','The managed API is packaged here.'];
    default:return [fileKinds[file.kind],'Listed by the call’s reference.'];
  }
}

export function RequirementPath({files,focus,open,current,label}:{
  files:SystemFile[];focus:FileFocus;open:FileOpener;current?:string;label:string;
}){
  if(!files.length)return null;
  return <details className="requirement-path">
    <summary>{label} · {files.length}</summary>
    <ol aria-label={'File roles for '+focus.call}>
      {files.map(file=>{
        const [role,tip]=stage(file);
        const content=<><small>{role}</small><b>{file.name}</b><span className="file-tip">{tip}</span></>;
        return <li key={file.name} data-kind={file.kind}>
          {current===file.name?<div aria-current="true">{content}</div>:
            <button type="button" title={file.summary} onClick={dialogOpener(()=>open(file.name,focus))}>{content}</button>}
        </li>;
      })}
    </ol>
    <small>Selected requirements for {focus.call}. Check the call’s reference for platform, version and framework differences.</small>
  </details>;
}

export function FileLinks({component,api,topic,op,excludeDirect=false}:{
  component?:string;api?:boolean;topic?:string;op?:Operation;excludeDirect?:boolean;
}){
  const open=useContext(FileBrowser);
  const {atlas}=useBench();
  if(!open||!atlas.directory.catalog||(!component&&!api&&!op))return null;
  const id=topic??atlas.workflow.id;
  const slice=atlas.directory.slices.get(id);
  if(!slice)return null;
  const call=op?atlas.directory.catalog.programs.find(p=>'workflow.'+p.id===id)?.calls.find(row=>row.op===op)?.name:slice.call;
  if(!call)return null;
  const focus={topic:id,call,...(op?{op}:{})};
  const {direct,cited,build,relatedBuild}=fileLinks(atlas.directory,id,component,op);
  if(op)return <RequirementPath key={op} files={[...build,...cited]} focus={focus} open={open} label="Call files"/>;
  function group(title:string,files:SystemFile[]){
    if(!files.length)return null;
    return <div className="module-links">
      <small>{title}</small>
      {files.map(file=><button key={file.name} className="text-link" type="button" aria-haspopup="dialog"
        title={file.kind==='contract'?'API set · Windows resolves the host module':file.summary}
        onClick={dialogOpener(()=>open?.(file.name,file.uses.some(u=>!u.op&&'workflow.'+u.topic===id)?focus:undefined))}>
        <Icon name={file.kind==='contract'?'graph':'folder'} size={15}/>{file.name}
      </button>)}
    </div>;
  }
  const listed=[...direct.filter(file=>file.uses.some(u=>!u.op&&'workflow.'+u.topic===id)),...cited];
  return <>
    {!excludeDirect&&group('Related Windows files',direct.filter(f=>f.kind!=='contract'))}
    {!excludeDirect&&group('Related API sets',direct.filter(f=>f.kind==='contract'))}
    {!excludeDirect&&group('Related build files',relatedBuild)}
    {group('Listed for '+slice.call,cited.filter(f=>f.kind!=='contract'))}
    {group('API set for '+slice.call,cited.filter(f=>f.kind==='contract'))}
    {!!build.length&&<RequirementPath key={id} files={[...build,...listed]} focus={focus} open={open} label="C/C++ build and runtime"/>}
  </>;
}
