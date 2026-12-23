import { expect, it } from 'vitest';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { catalogIdentity, windowsCatalog } from '../../src/adapters/content/windows.ts';
import { createAtlas, search } from '../../src/domain/atlas.ts';
import { createDirectory } from '../../src/domain/content/catalog.ts';
import { examplesFor, fileEntries, fileLinks, fileName, fileNeighbors, findFiles, isBuildFile } from '../../src/domain/system-files.ts';
import { sourcePages, findSources } from '../../src/domain/source-index.ts';

if(staticContentManifest.status!=='ready')throw Error('Missing original manifest');
const manifest=staticContentManifest.manifest;
const root=createAtlas(manifest,windowsCatalog,catalogIdentity.digest);
const directory=root.directory;
const catalog=directory.catalog;
if(!catalog)throw Error('Missing Windows catalog');
const entries=fileEntries(directory);
const kernel=entries.find(e=>e.file.name==='kernel32.dll');
if(!kernel)throw Error('Missing kernel32');

it('covers file names and every listed call with exact return links',()=>{
  expect(entries.length).toBeGreaterThan(100);
  expect(entries).toHaveLength(catalog.files.length);
  expect(entries.flatMap(e=>e.examples).length).toBeGreaterThan(400);
  for(const entry of entries){
    expect(entry.title).toBeTruthy();
    expect(entry.label).toBeTruthy();
    const {name,component,topic,uses}=entry.file;
    const normalized=name.toUpperCase();
    expect(findFiles(entries,normalized,'')[0]).toBe(entry);
    const result=search(root,normalized);
    expect(result.status==='ready'&&result.results.some(row=>row.kind==='file'&&row.title===name&&row.id==='component.'+component)).toBe(true);
    expect(directory.members.get('component.'+component)).toContain('workflow.'+topic);
    expect(entry.examples.length).toBe(uses.length);
    for(const example of entry.examples){
      const use=uses.find(use=>'workflow.'+use.topic===example.topic&&use.op===example.op);
      expect(use?.source).toBe(example.source);
      expect(examplesFor(entry.examples,example.name,example.op?'program':'api')).toContain(example);
    }
  }
});

it('matches only the final file name of a path, preserves original lookups and separates API sets from libraries',()=>{
  const path='"C:\\Users\\Example\\WININIT.EXE"';
  expect(fileName(path)).toBe('wininit.exe');
  expect(search(root,path)).toEqual(search(root,'wininit.exe'));
  expect(fileName('chapter/source.sys/something')).toBe('chapter/source.sys/something');
  expect(fileName('ＤＩＳＫ.ＳＹＳ')).toBe('disk.sys');
  expect(findFiles(entries,'file open','library')).toContain(kernel);
  expect(findFiles(entries,'ReadFile','library')[0]).toBe(kernel);
  expect(findFiles(entries,'ReadFile','driver')).toEqual([]);
  expect(findFiles(entries,'wsl','contract')[0]?.file.name).toBe('api-ms-win-wsl-api-l1-1-0.dll');
  expect(findFiles(entries,'ole32.dll','contract')).toEqual([]);
  const main=search(root,'ReadFile');
  expect(main.status==='ready'&&main.results[0]?.lab).toBe(true);
  expect(examplesFor(kernel.examples,'SetFilePointerEx','program')[0]).toMatchObject({topic:'workflow.windows',op:'seek'});
  expect(examplesFor(kernel.examples,'CreateFileW','api').map(row=>row.topic)).toContain('workflow.file-open');
  expect(examplesFor(kernel.examples,'SetFilePointerEx','api')).toHaveLength(0);
});

it('shows which filenames cite a source in the correct topic',()=>{
  const results=findSources(sourcePages(directory),{query:'hal.dll',scope:'workflow.hardware',kind:'file',role:''});
  expect(results.some(page=>page.topics.some(topic=>topic.uses.some(use=>use.label==='hal.dll'&&use.kind==='file')))).toBe(true);
});

it('rejects altered targets, fake paths, duplicate names, unrelated citations and wrong operations',()=>{
  const {file}=kernel;
  const build=(files:unknown[])=>()=>createDirectory(manifest,{...catalog,files});
  expect(build([file,{...file,name:file.name.toUpperCase()}])).toThrow(/Duplicate Windows file/);
  expect(build([{...file,name:'dir/file.dll'}])).toThrow();
  expect(build([{...file,component:'invalid'}])).toThrow(/file location/);
  expect(build([{...file,uses:[{topic:'windows',source:'readirp'}]}])).toThrow(/exact API citation/);
  expect(build([{...file,uses:[{topic:'windows',source:'read',op:'seek'}]}])).toThrow(/exact API citation/);
  expect(build([{...file,uses:[{topic:'file-open',source:'read'}]}])).toThrow(/exact API citation/);
},20000);

it('keeps declaration, include and linker stages separate from related components',()=>{
  const main=fileLinks(directory,'workflow.windows');
  expect(main.build.map(f=>[f.kind,f.name])).toEqual([
    ['include','windows.h'],['header','fileapi.h'],['link','kernel32.lib'],
  ]);
  expect(main.cited.map(f=>f.name)).toEqual(['kernel32.dll']);
  expect(fileLinks(directory,'workflow.windows','component.win32').build).toEqual(main.build);
  const native=fileLinks(directory,'workflow.windows','component.ntdll');
  expect(native.direct.map(f=>f.name)).toContain('ntdll.dll');
  expect(native.build).toEqual([]);
  expect(native.cited).toEqual([]);
  const headers=fileLinks(directory,'workflow.win32','component.win-headers');
  expect(headers.relatedBuild.map(f=>f.name)).toContain('windows.h');
  expect(fileLinks(directory,'workflow.windows',undefined,'seek').build).toEqual(main.build);
  expect(fileLinks(directory,'workflow.file-open').build).toEqual(main.build);
  expect(fileName('C:/Sample Project/Include/WINDOWS.H')).toBe('windows.h');
  expect(fileName('"C:/Sdk/Lib/Kernel32.Lib"')).toBe('kernel32.lib');
});

it('indexes every file use in both directions and keeps build files out of component links',()=>{
  const pages=sourcePages(directory);
  const urls=new Map(pages.map(page=>[page.url,page]));
  const missing:string[]=[];
  for(const {file,examples} of entries){
    const {same,linked}=fileNeighbors(directory,file);
    if(isBuildFile(file))expect([same,linked]).toEqual([[],[]]);
    expect([...same,...linked.flatMap(link=>link.group)].some(other=>other===file||isBuildFile(other))).toBe(false);
    const ids=new Set<string>();
    for(const {edge,topic,from,to,group} of linked){
      expect(directory.slices.get(topic)?.records.relationships).toContain(edge);
      expect([edge.fromId,edge.toId]).toEqual([from.id,to.id]);
      expect(from.id===to.id).toBe(false);
      const other=from.id==='component.'+file.component?to.id:from.id;
      expect([from.id,to.id]).toContain('component.'+file.component);
      expect(group.every(item=>'component.'+item.component===other)).toBe(true);
      expect(ids.has(other)).toBe(false);
      ids.add(other);
    }
    for(const example of examples){
      const links=fileLinks(directory,example.topic,undefined,example.op);
      if(!(isBuildFile(file)?links.build:links.cited).includes(file))missing.push(file.name+' · '+example.name);
      const url='https://learn.microsoft.com/en-us/'+catalog.sources[example.source]?.path;
      const uses=urls.get(url)?.topics.find(t=>t.id===example.topic)?.uses.filter(u=>u.id==='file.'+file.name);
      if(uses?.length!==1||uses[0]?.fileFocus?.call!==example.name)missing.push(file.name+' · '+url);
    }
  }
  expect(missing).toEqual([]);
},20000);

it('finds exact call names across labs, linked files and sources without displacing the code example',()=>{
  const result=search(root,'ReadFile');
  if(result.status!=='ready')throw Error('Unavailable');
  const files=result.results.filter(hit=>hit.kind==='file');
  expect(files.map(f=>f.title)).toEqual(expect.arrayContaining(['fileapi.h','kernel32.lib','windows.h','kernel32.dll']));
  expect(files.find(f=>f.title==='fileapi.h')).toMatchObject({fileFocus:{topic:'workflow.windows',call:'ReadFile'},fileHere:true});
  const path=search(root,'SetFilePointerEx');
  if(path.status!=='ready')throw Error('Unavailable');
  expect(path.results.filter(f=>f.kind==='file'&&f.fileFocus?.op==='seek'&&f.fileHere)).toHaveLength(4);
  const partial=search(root,'SetFilePoin');
  expect(partial.status==='ready'&&partial.results.some(r=>r.kind==='file'&&r.fileFocus)).toBe(false);
  const pages=findSources(sourcePages(directory),{query:'windows.h',kind:'file',scope:'workflow.windows',role:''});
  expect(pages.some(p=>p.url.endsWith('nf-fileapi-readfile'))).toBe(true);
});

it('rejects files that change the documented role or erase every example',()=>{
  const build=(file:unknown)=>()=>createDirectory(manifest,{...catalog,files:[file]});
  const header=entries.find(t=>t.file.name==='fileapi.h')?.file;
  expect(build({...header,kind:'library'})).toThrow(/Build file name/);
  expect(build({...header,name:'fileapi.lib'})).toThrow(/Build file name/);
  expect(build({...header,uses:[]})).toThrow(/needs an exact call/);
  expect(build({...kernel.file,kind:'data',name:'hiberfil.sys'})).toThrow(/cannot provide calls/);
  expect(build({...kernel.file,kind:'image',name:'Winre.wim'})).toThrow(/cannot provide calls/);
},20000);
