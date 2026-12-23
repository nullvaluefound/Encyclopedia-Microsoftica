import { expect, it } from 'vitest';
import { catalogIdentity, windowsCatalog } from '../../src/adapters/content/windows.ts';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { labPreset, reduce, start } from '../../src/application/workbench.ts';
import { atlasFor, createAtlas, search } from '../../src/domain/atlas.ts';
import { findResults, outputSymbols, resultRows, sharingCases } from '../../src/domain/results.ts';

if(staticContentManifest.status!=='ready')throw new Error('Missing original manifest');
const root=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);
const rows=resultRows(root.directory);

it('matches all displayed symbols exactly and keeps global results under their own topic filter',()=>{
  const codes=new Set(rows.flatMap(row=>row.symbols));
  expect(codes.size).toBe(95);
  for(const code of codes){
    const examples=rows.filter(row=>row.symbols.includes(code));
    const topics=new Set(examples.map(row=>row.id));
    const query=code.toLowerCase();
    expect(findResults(rows,query,'')).toEqual(examples);
    const result=search(root,query);
    if(result.status!=='ready')throw new Error(code);
    const hits=result.results.filter(hit=>hit.kind==='result'&&hit.title===code);
    expect(hits).toHaveLength(1);
    expect(result.results[0]).toMatchObject({kind:'result',category:'Results',title:code,topicCount:topics.size});
    for(const id of topics){
      const here=search(atlasFor(root,id),query);
      if(here.status!=='ready')throw new Error(id);
      expect(here.results[0]?.id).toBe(id);
    }
  }
  expect(outputSymbols('S_FALSE','S_FALSE · S_OK')).toEqual(['S_FALSE','S_OK']);
  expect(findResults(rows,'Ｓ＿ＦＡＬＳＥ','').map(e=>e.status)).not.toContain('WBEM_S_FALSE');
  expect(findResults(rows,'S_FALSE','','workflow.com').map(e=>e.label)).toEqual(['STA · 2']);
  expect(findResults(rows,'RegGetValueW retry','').map(e=>e.label)).toEqual(['2 bytes']);
  expect(findResults(rows,'ERROR_MORE_DATA','Devices')).toEqual(rows.filter(r=>r.symbols.includes('ERROR_MORE_DATA')&&r.group==='Devices'));
  expect(findResults(rows,'','',root.pack.entryWorkflowId)).toHaveLength(2);
  expect(findResults(rows,'missing_symbol_here','')).toEqual([]);
});

it('recreates every worked case in all five languages with matching output, focus and evidence',()=>{
  expect(rows.length).toBe(1119);
  expect(new Set(rows.map(row=>row.id)).size).toBe(root.directory.slices.size);
  const initial=start(root);
  const languages=root.records.languageExamples.map(ex=>reduce(root,initial,{type:'language',id:ex.id}));
  let total=0;
  for(const row of rows){
    const path=atlasFor(root,row.id);
    expect(path.indexed.get(row.component)?.kind).toBe('component');
    for(const state of languages){
      const next=reduce(root,state,{type:'lab-preset',id:row.id,label:row.label});
      const ex=path.example(next.study.context.exampleId);
      expect(ex.language).toBe(root.example(state.study.context.exampleId).language);
      expect(ex.sourceIds.length).toBeGreaterThan(0);
      expect(next.labResult??next.simulation).toBeNull();
      const run=reduce(root,next,{type:'simulate',validateOnly:false});
      if(path.chapter){
        const value=run.labResult;
        expect(value?.ir.argument).toBe(row.value);
        if(row.factor)expect(value?.ir.factor).toBe(String(row.factor.initial));
        const out=value?.outcome;
        if(!out||out.output!==row.output||out.explanation!==row.explanation||out.status!==row.status||
          'component.'+out.focus!==row.component)throw new Error(row.id+' '+row.label+' '+ex.language);
      }else{
        const value=run.simulation;
        const share=sharingCases.find(c=>c.label===row.label)?.share;
        expect(value?.ir.share).toBe(share);
        expect(value?.outcome).toMatchObject({status:row.status,compatibleReader:share==='none'?'blocked':'permitted'});
      }
      total++;
    }
  }
  expect(languages).toHaveLength(5);
  expect(total).toBe(rows.length*5);
},30000);

it('protects the original file-open result and a renamed path when suggesting another sharing mode',()=>{
  const id=root.pack.entryWorkflowId;
  const path=atlasFor(root,id);
  const opened=reduce(root,start(root),{type:'topic',id,pane:'simulation'});
  const custom=reduce(root,opened,{type:'edit',text:opened.draft.replace('notes.txt','custom.txt')});
  for(const session of [custom,reduce(root,opened,{type:'simulate',validateOnly:false})]){
    const intent={type:'lab-preset' as const,id,label:'Exclusive'};
    expect(labPreset(path,session,intent.label)?.conflict).toBe(true);
    expect(reduce(root,session,intent)).toBe(session);
    const parked=reduce(root,session,{type:'topic',id:root.workflow.id});
    expect(reduce(root,parked,intent)).toBe(parked);
    const changed=reduce(root,parked,{...intent,replace:true});
    expect(changed.simulation).toBeNull();
    expect(reduce(root,changed,{type:'simulate',validateOnly:false}).simulation?.ir.share).toBe('none');
    expect(changed.runs).toBe(session.runs);
  }
});
