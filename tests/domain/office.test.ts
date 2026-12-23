import {expect,it} from 'vitest';
import {staticContentManifest} from '../../src/adapters/content/static-content-manifest.ts';
import {catalogIdentity,windowsCatalog} from '../../src/adapters/content/windows.ts';
import {labPreset,reduce,start} from '../../src/application/workbench.ts';
import {atlasFor,createAtlas,search} from '../../src/domain/atlas.ts';
import {labLanguages,type WindowsCatalog} from '../../src/domain/content/catalog-schema.ts';
import {createDirectory} from '../../src/domain/content/catalog.ts';
import {office,stations,locate,officeState,selectStation,firstStop} from '../../src/domain/office.ts';
import {simulateLab} from '../../src/domain/simulation/engine.ts';

if(staticContentManifest.status!=='ready')throw Error('Missing file-open manifest');
const manifest=staticContentManifest.manifest;
const root=createAtlas(manifest,windowsCatalog,catalogIdentity.digest);
const items=root.directory.catalog?.infrastructure??[];
const state=start(root);

it('supports every office station from every reachable step and cycles through repeated visits',()=>{
  expect(items.length).toBe(12);
  expect(stations.length).toBe(16);
  for(const key of stations){
    const item=items.find(s=>s.id===office[key].home);
    if(!item)throw Error(key);
    expect(locate(item,step=>step.host===key)).toBeDefined();
  }
  let visits=0;
  for(const scenario of items)for(const variant of [0,1] as const){
    const {steps}=scenario.variants[variant];
    for(const [index,step] of steps.entries()){
      visits++;
      const pos={id:scenario.id,variant,index};
      for(const key of stations){
        const next=selectStation(items,pos,key);
        const result=officeState(items,next);
        expect(result.step.host).toBe(key);
        if(steps.some(s=>s.host===key)){
          expect(next.id).toBe(pos.id);
          expect(next.variant).toBe(pos.variant);
        }
        if(step.host===key){
          const options=steps.map((s,i)=>s.host===key?i:-1).filter(n=>n>=0);
          expect(next.index).toBe(options.find(n=>n>index)??options[0]);
        }
      }
    }
  }
  expect(visits).toBe(97);
  expect(officeState(items,{id:'missing-case',index:-1,variant:1}).at).toEqual(firstStop('lookup'));
  expect(officeState(items,{id:'web',index:Infinity,variant:1}).at.index).toBe(0);
});

it('resolves local citations and renders the selected output in all five languages for each stop',()=>{
  let count=0;
  for(const scenario of items)for(const path of scenario.variants)for(const step of path.steps){
    const atlas=atlasFor(root,'workflow.'+step.topic);
    const id='component.'+step.component;
    expect(atlas.node(id).id).toEqual(id);
    expect(step.sources.length).toBeGreaterThan(0);
    for(const key of step.sources)expect(atlas.records.sources.some(row=>row.id==='source.atlas.'+key)).toBe(true);
    if(!atlas.chapter)throw Error(step.topic);
    const lab=atlas.chapter.lab;
    const option=lab.options.find(item=>item.label===step.preset);
    if(!option)throw Error(step.preset);
    for(const language of labLanguages){
      const preset=labPreset(atlas,state,step.preset,language);
      if(!preset)throw Error(step.heading+' '+language);
      const run=simulateLab(lab,language,preset.text,atlas.model);
      if(!run.ok)throw Error(step.heading+' '+language);
      expect(run.value.outcome?.output).toEqual(option.output);
      const next=reduce(root,state,{type:'lab-preset',id:atlas.workflow.id,label:step.preset,language,replace:false});
      expect(next.draft).toEqual(preset.text);
      expect(next.study.context.exampleId).toEqual(preset.exampleId);
      count++;
    }
  }
  expect(count).toBe(485);
});

it('finds the network, each question, and its distinctive keywords from Search',()=>{
  for(const query of ['office network','windows infrastructure','office map']){
    const found=search(root,query);
    if(found.status!=='ready')throw Error(query);
    expect(found.results.filter(m=>m.office)).toHaveLength(items.length);
  }
  for(const item of items){
    for(const query of [item.title,item.question,...item.keywords]){
      const found=search(root,query);
      if(found.status!=='ready')throw Error(query);
      expect(found.results.find(m=>m.office?.target.id===item.id),query).toBeDefined();
    }
  }
});

it('opens the requested branch for each case search and shows its name',()=>{
  for(const item of items)for(const variant of [0,1] as const){
    const path=item.variants[variant];
    for(const term of path.keywords){
      const query='  '+term.toUpperCase().replaceAll(' ','  ')+'  ';
      const found=search(root,query);
      if(found.status!=='ready')throw Error(query);
      const result=found.results.findIndex(m=>m.office?.target.id===item.id);
      expect(result,term).toBeGreaterThanOrEqual(0);
      expect(result,term).toBeLessThan(12);
      expect(found.results[result]?.office,term).toMatchObject({target:{variant,index:0},branch:path.label});
    }
  }
});

it('rejects a missing step, mismatched source, unknown component or unrecognized preset',()=>{
  const invalid=structuredClone(windowsCatalog) as WindowsCatalog;
  const target=invalid.infrastructure[0]?.variants[0].steps[0];
  if(!target)throw Error('Missing first step');
  const original={...target};
  for(const [change,message] of [
    [{topic:'missing'},'Missing office component'],
    [{sources:['iis']},'Unlinked office reference'],
    [{component:'hv-signal'},'Missing office component'],
    [{preset:'nonexistent'},'Unknown office preset'],
  ] as const){
    Object.assign(target,original,change);
    expect(()=>createDirectory(manifest,invalid)).toThrow(message);
  }
});
