import {expect,it} from 'vitest';
import {staticContentManifest} from '../../src/adapters/content/static-content-manifest.ts';
import {catalogIdentity,windowsCatalog} from '../../src/adapters/content/windows.ts';
import {createAtlas,search,atlasFor} from '../../src/domain/atlas.ts';
import {mapNames,taskNames,operationNames,vocabulary,nearSpelling} from '../../src/domain/question.ts';

if(staticContentManifest.status!=='ready')throw new Error('Missing original manifest');
const atlas=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);
const ask=(q:string,words=false)=>{
  const answer=search(atlas,q,words);
  if(answer.status!=='ready')throw new Error('Lookup failed for '+q);
  return answer;
};

it('keeps ordinary requests, exit code suffixes and language-specific lab names intact',()=>{
  for(const [query,op,language] of [
    ['I want to create a window in C++','newView','c'],
    ['I’d like to start a process in Python','startChild','python'],
    ['Please show me how to start a worker thread using C#','startWorker','csharp'],
    ['I need to get a thread exit code with PowerShell','statusWorker','powershell'],
    ['Rust read a child exit code example','statusChild','rust'],
  ] as const){
    expect(ask(query).results[0],query).toMatchObject({kind:'program',palette:{operation:{op},language}});
    expect(ask(query,true).results).toHaveLength(0);
  }
  expect(ask('How does Windows create a process?').results[0]?.palette?.operation.name).toBe('CreateProcessW');
  expect(ask('What is the process creation API?').results[0]?.title).toBe('CreateProcessW');
  expect(ask('Which header declares CreateThread?').results[0]?.title).toBe('processthreadsapi.h');
  expect(ask('Which DLL exports GetExitCodeThread?').results[0]?.title).toBe('kernel32.dll');
  expect(ask('I want to create a thread using COBOL').hint).toBeUndefined();
});

it('keeps topic hints tied to the current map and task hints tied to all five editable examples',()=>{
  for(const [id,terms] of Object.entries(taskNames)){
    const path=atlasFor(atlas,'workflow.'+id);
    for(const phrase of terms){
      const q='How can I '+phrase+'?';
      expect(ask(q).results[0],q).toMatchObject({lab:true,id:path.workflow.id});
      for(const row of path.records.languageExamples){
        const example='How do I '+phrase+' in '+row.title+'?';
        expect(ask(example).results[0],example).toMatchObject({id:row.id,kind:'language-example'});
      }
    }
  }
  for(const [id,phrases] of Object.entries(mapNames))for(const text of phrases){
    const query=/^(why|what|can) /.test(text)?text+'?':'Tell me about '+text+'?';
    expect(ask(query).results.some(hit=>hit.kind==='workflow'&&hit.id==='workflow.'+id),query).toBe(true);
  }
  for(const text of vocabulary.keys()){
    expect(ask('What is '+text+'?').hint,text).toBeDefined();
  }
},20000);

it('maps each operation phrase to the intended call and lab, even for shared names and languages',()=>{
  const calls=(atlas.directory.catalog?.programs??[]).flatMap(p=>p.calls.map(c=>[c.op,'workflow.'+p.id] as const));
  expect(Object.keys(operationNames).sort()).toEqual(calls.map(([op])=>op).sort());
  for(const [op,id] of calls){
    const path=atlasFor(atlas,id);
    for(const phrase of operationNames[op]??[]){
      const q='How can I '+phrase+'?';
      expect(ask(q).results[0],q).toMatchObject({id,kind:'program',palette:{operation:{op}}});
      for(const row of path.records.languageExamples){
        const example='How do I '+phrase+' in '+row.title+'?';
        expect(ask(example).results[0],example).toMatchObject({id,kind:'program',palette:{operation:{op},language:row.language}});
      }
    }
  }
  expect(ask('C++ create a window example').results[0]?.palette?.operation.name).toBe('CreateWindowExW');
  expect(ask('How can I create a window in BASIC?').hint).toBeUndefined();
},30000);

it('uses canonical explanations for comparisons and refuses to invent a missing second term',()=>{
  for(const text of ['process vs thread','Compare a process with a thread','What’s the difference between a process and a thread?']){
    const {results,hint}=ask(text);
    expect(hint).toEqual({label:'Compare',terms:['Process','Thread']});
    expect(results.map(hit=>hit.title)).toEqual(['Process','Thread']);
    for(const match of results){
      const term=atlas.get(match.id);
      expect(term.kind).toBe('glossary-term');
      if(term.kind==='glossary-term')expect(match.explanation).toBe(term.definition);
    }
  }
  expect(ask('User mode vs kernel mode').hint?.terms).toEqual(['User mode','Kernel mode']);
  expect(ask('What is the difference between a mutex and a semaphore?').hint?.terms).toEqual(['Mutex','Semaphore']);
  expect(ask('Thread vs unlistedThing').hint).toBeUndefined();
  expect(ask('Thread vs Thread').hint).toBeUndefined();
  expect(ask('COM vs RPC').hint?.terms).toEqual(['COM and RPC','Remote Procedure Call']);
});

it('names the focus, scopes questions to the relevant results and retains direct keyword lookup',()=>{
  expect(ask('What is Windows?').results[0]?.id).toBe('workflow.windows');
  expect(ask('What is the Windows kernel?').results[0]?.id).toBe('component.kernel');
  expect(ask('What is Active Directory?').results[0]?.id).toBe('component.adds');
  expect(ask('What is a file handle?').results[0]?.id).toBe('glossary.file-handle');
  expect(ask('Why did I get ERROR_MORE_DATA?').results[0]?.kind).toBe('result');
  expect(ask('What is NTDLL.DLL?').results[0]?.id).toBe('component.ntdll');
  expect(ask('What is NTDLL.DLL?',true).results).toHaveLength(0);
  expect(ask('What is user32.dll?').results[0]).toMatchObject({kind:'file',title:'user32.dll'});
  expect(ask('How does Windows open a file?').results[0]).toMatchObject({id:'workflow.file-open',lab:true});
  expect(ask('How do I use ReadFile() in Rust?').results[0]?.id).toBe('example.windows.rust');
  expect(ask('How to read a file with Python').results[0]?.id).toBe('example.windows.python');
  expect(ask('C++ open file example').results[0]?.id).toBe('example.file-open.c');
  expect(ask('How do I call GetProcessId in C++?').results[0]?.palette?.operation.name).toBe('GetProcessId');
  expect(ask('How do I create a window in C++?').results[0]?.palette?.operation.name).toBe('CreateWindowExW');
  expect(ask('How do I use virtual machines in C++?').hint).toMatchObject({label:'Related map'});
  expect(ask('What is a CPU?').results[0]?.title).toBe('Processor');
  expect(ask('How to read a file in C#?').results.every(r=>r.kind==='language-example'||r.palette)).toBe(true);
  expect(ask('How can I open a file in COBOL?').hint).toBeUndefined();
  for(const q of ['ReadFile','ERROR_MORE_DATA','workflow.windows','NTDLL.DLL','FileAPI.H','NtQuerySystemTime','/','C++','C#','PowerShell','A term we did not write']){
    expect(ask(q)).toEqual(ask(q,true));
  }
});

it('distinguishes runtime, declaration, include and linker files using existing call records',()=>{
  for(const [question,expected] of [
    ['Which DLL exports ReadFile?','kernel32.dll'],['Which header declares ReadFile?','fileapi.h'],
    ['What library do I need for RegGetValueW?','advapi32.lib'],['DLL for NtQuerySystemTime','ntdll.dll'],
    ['Which header is CreateFileW defined in?','fileapi.h'],['ReadFile lib','kernel32.lib'],
    ['Which include file for ReadFile?','windows.h'],
  ] as const){
    const {results}=ask(question);
    expect(results[0]?.title,question).toBe(expected);
    for(const row of results){
      expect(row.kind).toBe('file');
      expect(row.fileFocus?.call).toBeTruthy();
      expect(row.fileFocus?.topic).toMatch(/^workflow\./);
    }
  }
  expect(ask('Which DLL exports UnknownFunction?').hint).toBeUndefined();
  expect(ask('Which DLL exports ReadFile?').results[0]?.fileFocus).toEqual({topic:'workflow.windows',call:'ReadFile'});
  expect(ask('read file').results[0]?.id).toBe('workflow.windows');
});

it('offers small spelling corrections only on a miss, without changing numbers or choosing a match',()=>{
  for(const [q,valid] of [['CretaeFileW','CreateFileW'],['ntqeurysystemtime','NtQuerySystemTime'],['RedFile','ReadFile'],['What is NtQeurySystemTime?','NtQuerySystemTime']] as const){
    const result=ask(q);
    expect(result.results).toEqual([]);
    expect(result.suggestions,q).toContain(valid);
    expect(ask(valid).results[0]?.lab).toBe(true);
  }
  expect(nearSpelling('kernel64.dll','kernel32.dll')).toBe(false);
  expect(nearSpelling('kernel31.dll','kernel32.dll')).toBe(false);
  expect(nearSpelling('kernel3.dll','kernel32.dll')).toBe(false);
  expect(nearSpelling('ntdll','ntdll')).toBe(false);
  expect(nearSpelling('ntdll','ntdl')).toBe(true);
  expect(ask('cn')).not.toHaveProperty('suggestions');
  expect(ask('absent-example-q8x7zz')).toEqual({status:'ready',results:[]});
});

it('follows every printed topic name and its language examples without losing section order',()=>{
  for(const path of atlas.directory.slices.values()){
    for(const query of [path.label,'Explain '+path.label,'Open '+path.label,'Tell me about '+path.label]){
      expect(ask(query).results[0],query).toMatchObject({kind:'workflow',id:path.id});
    }
    for(const example of path.records.languageExamples){
      const query=path.label+' in '+example.title;
      expect(ask(query).results[0],query).toMatchObject({kind:'language-example',id:example.id});
    }
  }
  const areas=atlas.directory.catalog?.contents??[];
  expect(areas.length).toBeGreaterThan(0);
  for(const area of areas){
    for(const group of [area,...area.sections]){
      const topics='topics' in group?group.topics:area.sections.flatMap(section=>section.topics);
      const query='Topics in '+group.title;
      expect(ask(query).results.map(row=>row.id),query).toEqual(topics.map(id=>'workflow.'+id));
    }
  }
},45000);

it('distinguishes the Windows component from a request to use its code example',()=>{
  for(const [phrase,id] of [
    ['How do I interact with the Windows Registry in Python?','example.registry.python'],
    ['How do I interact with a window in Rust?','example.windows-ui.rust'],
    ['How do I use COM in Python?','example.com.python'],
    ['PowerShell objects in Python','example.ps-objects.python'],
    ['Win32 API in C++','example.win32.c'],
    ['Read registry values in Python','example.registry.python'],
  ] as const)expect(ask(phrase).results[0]?.id,phrase).toBe(id);
  expect(ask('How does an app open a file?').results[0]).toMatchObject({lab:true,id:'workflow.file-open'});
  expect(ask('Which API reads a file?').results[0]).toMatchObject({lab:true,id:'workflow.windows'});
  expect(ask('What is NTDLL.DLL?').results[0]?.id).toBe('component.ntdll');
});
