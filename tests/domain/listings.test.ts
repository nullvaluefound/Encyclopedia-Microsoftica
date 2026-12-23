import { expect, it } from 'vitest';
import { checkObservations } from '../../scripts/content/observations.ts';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { catalogIdentity, windowsCatalog } from '../../src/adapters/content/windows.ts';
import { labPreset, reduce, start } from '../../src/application/workbench.ts';
import { atlasFor, createAtlas, search } from '../../src/domain/atlas.ts';
import { labLanguages, type Listing } from '../../src/domain/content/catalog-schema.ts';
import { createDirectory } from '../../src/domain/content/catalog.ts';
import { sourcePages } from '../../src/domain/source-index.ts';

if(staticContentManifest.status!=='ready')throw Error('Missing original manifest');
const manifest=staticContentManifest.manifest;
const root=createAtlas(manifest,windowsCatalog,catalogIdentity.digest);
const directory=root.directory;
const catalog=directory.catalog;
if(!catalog)throw Error('Missing Windows catalog');
const rows=catalog.listings;
const names={c:'C++',csharp:'C#',rust:'Rust',python:'Python',powershell:'PowerShell'};

it('links all programs to the call, all citations and the requested language',()=>{
  const pages=sourcePages(directory);
  for(const row of rows){
    const id='workflow.'+row.topic;
    const path=atlasFor(root,id);
    for(const key of row.sources){
      const page=pages.find(page=>page.citations.some(ref=>ref.id==='source.atlas.'+key));
      expect(page?.topics.find(t=>t.id===id)?.uses).toContainEqual(expect.objectContaining({
        id:'listing.'+row.topic,kind:'listing',label:row.title,
      }));
    }
    for(const requested of labLanguages){
      for(const query of [names[requested]+' complete '+path.call+' example','complete '+path.call+' example in '+names[requested]]){
        const found=search(root,query);
        if(found.status!=='ready')throw Error('Missing '+query);
        expect(found.results[0]).toMatchObject({id,kind:'listing',category:'Complete examples',requested});
      }
    }
    const direct=search(root,path.call);
    expect(direct.status==='ready'&&direct.results[0]?.lab).toBe(true);
  }
});

// Map each model's human-readable output to the compact values printed by
// these particular samples. An actual call and a simulation can differ in scope.
function observed(topic:string,output:string){
  switch(topic){
    case 'win32':return output.split(' ')[0]?.replaceAll(',','');
    case 'native-conversion':return output.includes('caller')?'NT caller':'NT allocated';
    case 'native-severity':return output.slice(0,2)+(output[0]==='0'?' TRUE':' FALSE');
    case 'counted-text':return output.split(' ')[1];
    case 'io-buffers':return output.split(' · ')[1]?.split(' ')[0];
    case 'etw-payload':return output.split(' · ').map((s,i)=>s.split(' ')[i?0:1]).join(' ');
    case 'settings-text':return output;
    case 'heaps':case 'handles':case 'handle-identity':
    case 'unc-compare':case 'window-parent':case 'window-controls':case 'window-ancestors':return output.split(' ')[0];
    case 'date-patterns':return output.replace(' · ',' ').replace(' required','');
    case 'graphics':return output.split(' · ').map(s=>s[0]).join(' ');
    case 'find-order':return output.split(' ')[0]?.replace('−','-').replace('+','');
    case 'tls':return output.includes('scratch')?'scratch':output.includes('format')?'formatter':'NULL 0';
    case 'gdi-point':return output.startsWith('TRUE')?'1':'0';
    case 'network-order':return output.slice('Network bytes '.length).replace(' · ',' ');
    case 'time':return '2025-01-0'+output[0]+' '+output.split(' · ')[1]?.slice(0,8);
    case 'semaphores':return output.includes('unchanged')?'rejected':output.split(' → ')[1]?.split(' ')[0];
    case 'ipc':return output.split(' · ').map(s=>s.split(' ')[0]).join(' ');
    case 'addressing':return output.split(' · ')[0];
    case 'winsock-version':return output.split(' · ').map(s=>s.split(' ')[1]).join(' ');
    case 'wait-array':return output.startsWith('WAIT_TIMEOUT')?'timeout':output.split(' ')[2];
    case 'point-hit':return output.split(' · ').map(p=>p.slice(-1)).join(' ');
    case 'calendar-fields':return output.startsWith('Invalid')?'rejected':output.split(' ')[0];
    case 'file-times':return output.split(' ')[0]?.replace('−','-');
    case 'find-extension':return output.replace('Offset ','').replace(' · ',' ').replace('no extension','(none)');
    case 'normalization':return output.split(' · ')[1];
    case 'arrays':return output.includes('outside')?'outside':output.split('value ')[1];
    case 'gdi-box':return output.split(' ').filter((_,i)=>i===0||i===2||i===4).join(' ');
    case 'gdi-combine':return output.split(' · ')[1]?.split(' ')[0]+' '+(output.startsWith('Overlap')?'2':'3');
    case 'url-parts':return output.replaceAll(' · ',' ').replace('no query','(none)');
    case 'generic-rights':return new Map([
      ['FILE_GENERIC_READ','00120089'],['FILE_GENERIC_WRITE','00120116'],['FILE_GENERIC_EXECUTE','001200A0'],
    ]).get(output);
    case 'memory':return output.split(' · ').map(s=>s[0]).join(' ');
    default:return output.split(' ')[0];
  }
}

it('replays matching recorded inputs in each simulator language without executing the listing',()=>{
  const initial=start(root);
  for(const item of rows){
    const id='workflow.'+item.topic;
    const path=atlasFor(root,id);
    for(const result of item.results){
      if(!result.preset){
        expect(path.chapter).toBeFalsy();
        continue;
      }
      const label=result.preset;
      for(const language of labLanguages){
        const preset=labPreset(path,initial,label,language);
        expect(preset?.conflict).toBe(false);
        const editor=reduce(root,initial,{type:'lab-preset',id,label,language});
        expect(path.example(editor.study.context.exampleId).language).toBe(language);
        expect(editor.draft).toBe(preset?.text);
        expect(editor.draft).not.toBe(item.code[language].join('\n'));
        expect(editor.labResult).toBeNull();
        const {labResult:run}=reduce(root,editor,{type:'simulate',validateOnly:false});
        if(!run?.outcome)throw Error('Missing result in '+item.topic+' · '+language);
        const projected=run.ir.argument+' -> '+observed(item.topic,run.outcome.output);
        expect(projected,item.topic+' '+language+' '+label).toBe(result.difference?.model??result.text);
        if(result.difference)expect(result.text).not.toBe(projected);
      }
    }
  }
});

it('distinguishes the documented UNC exception from the matching program on this build',()=>{
  expect(rows.flatMap(row=>row.results.filter(r=>r.difference))).toEqual([
    expect.objectContaining({preset:'Bare first',text:'2 -> TRUE',difference:expect.objectContaining({model:'2 -> FALSE'})}),
  ]);
  const sample=rows.find(x=>x.topic==='unc-compare');
  const recording=catalog.evidence.checks['unc-compare'];
  if(!sample||!recording)throw Error('Missing UNC observation');
  expect(recording.output).toBe('0 -> TRUE\n1 -> FALSE\n2 -> TRUE');
  expect(sample.caveat).toContain(catalog.evidence.build);
  const altered={...sample,results:sample.results.map(r=>r.difference?
    {...r,difference:{...r.difference,model:r.text}}:r)};
  const listings=rows.map(item=>item===sample?altered:item);
  expect(()=>createDirectory(manifest,{...catalog,listings})).toThrow(/Invalid comparison/);
});

it('covers every subject and keeps the evidence for each staged source in the atlas',()=>{
  expect(catalog.evidence).toEqual(checkObservations(rows));
  for(const subject of catalog.contents){
    expect(subject.sections.some(section=>section.topics.some(key=>rows.some(row=>row.topic===key))),subject.title).toBe(true);
  }
  const missing={...catalog.evidence,checks:{}};
  expect(()=>createDirectory(manifest,{...catalog,evidence:missing})).toThrow(/number of Windows observations/);
});

it('protects a parked cross-language draft until explicit replacement',()=>{
  const id='workflow.windows',label='96 bytes';
  const open=reduce(root,start(root),{type:'edit',text:'untouched draft'});
  const away=reduce(root,open,{type:'topic',id:'workflow.file-open'});
  const prompt=labPreset(root,away,label,'rust');
  expect(prompt?.conflict).toBe(true);
  expect(prompt?.previous).toBe('Python');
  const action={type:'lab-preset',id,label,language:'rust'} as const;
  expect(reduce(root,away,action)).toBe(away);
  const moved=reduce(root,away,{...action,replace:true});
  expect(moved.draft).toBe(prompt?.text);
  expect(moved.study.context.exampleId).toBe(prompt?.exampleId);
  expect(moved.buffers['workflow.file-open']?.draft).toBe(away.draft);
});

it('rejects missing stages, unlinked sources and unknown simulator inputs',()=>{
  const build=(listings:Listing[])=>()=>createDirectory(manifest,{...catalog,listings});
  const row=rows.find(item=>item.topic==='windows');
  if(!row)throw Error('Missing example');
  const invalid=(change:Partial<Listing>)=>build(rows.map(item=>item===row?{...row,...change}:item));
  expect(invalid({topic:'unlisted-topic'})).toThrow();
  expect(invalid({steps:row.steps.slice(1)})).toThrow();
  expect(invalid({sources:[...row.sources,'unlinked-page']})).toThrow();
  expect(invalid({results:row.results.map(result=>({...result,preset:'unlisted input'}))})).toThrow();
  expect(invalid({code:{...row.code,python:row.code.python.map(s=>s.replaceAll('ReadFile','Missing'))}})).toThrow();
  const moved=[...row.code.rust];
  moved[1]+='\n    ReadFile(';
  expect(invalid({code:{...row.code,rust:moved}})).toThrow(/Call steps differ/);
  expect(build([...rows,row])).toThrow();
});

it('pins every displayed source file and output to a Windows observation',()=>{
  const evidence=checkObservations(rows);
  const item=rows[0];
  if(!item)throw Error('Missing listing.');
  const row=evidence.checks[item.topic];
  if(!row)throw Error('Missing observation.');
  const unchanged=rows.slice(1);
  for(const lang of labLanguages) {
    const code={...item.code,[lang]:[...item.code[lang],'// changed']};
    expect(()=>checkObservations([{...item,code},...unchanged])).toThrow(/retest/);
  }
  expect(()=>checkObservations(unchanged)).toThrow(/verified set/);
  const results:Listing['results']=[{text:'different'}];
  expect(()=>checkObservations([{...item,results},...unchanged])).toThrow(/output/);
  row.runs.rust.testedAt='3000-02-01T00:00:00Z';
  expect(()=>checkObservations(rows,evidence)).toThrow(/retest/);
});
