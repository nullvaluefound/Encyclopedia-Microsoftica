import {expect,it} from 'vitest';
import {windowsCatalog,catalogIdentity} from '../../src/adapters/content/windows.ts';
import {staticContentManifest} from '../../src/adapters/content/static-content-manifest.ts';
import {createAtlas} from '../../src/domain/atlas.ts';
import {labLanguages} from '../../src/domain/content/catalog-schema.ts';
import {listing,runProgram} from '../../src/domain/simulation/program.ts';
import {stopAfter,watchPath} from '../../src/application/program-watch.ts';

if(staticContentManifest.status!=='ready')throw Error('Missing manifest');
const catalog=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest).directory.catalog;
if(!catalog)throw Error('Missing atlas');
const programs=catalog.programs;

it('tracks each starter and solution as modeled values with the same transitions in all languages',()=>{
  let count=0;
  for(const p of programs){
    for(const sample of [p.starter,p.solution]){
      let first:string|undefined;
      for(const language of labLanguages){
        const raw=listing(p,language,sample);
        const run=runProgram(p,language,raw,'test');
        if(!run.ok)throw Error(p.id+' '+run.error.code);
        const original=JSON.stringify(run);
        const trace=watchPath(p,run);
        const all=JSON.stringify(trace.fields);
        first??=all;
        expect(all,p.id+' '+language).toBe(first);
        expect(all).not.toMatch(/undefined|NaN|\bnull\b|\[object Object\]|\b(?:stage|won|goal)\b/);
        expect(JSON.stringify(run)).toBe(original);
        expect(trace.initial).toBe(run.timeline[0]?.before);
        expect(trace.fields.length).toBeGreaterThan(1);
        for(const field of trace.fields){
          expect(field.steps.length).toBe(run.timeline.length+1);
          expect(field.steps.filter(v=>!v.trim())).toEqual([]);
          for(let i=1;i<field.steps.length;i++){
            expect(field.changes.includes(i)).toBe(field.steps[i]!==field.steps[i-1]);
          }
        }
        if(sample===p.solution){
          expect(run.won).toBe(true);
          expect(trace.fields.some(field=>field.changes.length)).toBe(true);
        }
        count++;
      }
    }
  }
  expect(count).toBeGreaterThanOrEqual(440);
});

it('includes repeated values and blank line offsets but excludes unreachable calls',()=>{
  const fields=(id:string,text?:string)=>{
    const p=programs.find(item=>item.id===id);
    if(!p)throw Error(id);
    const run=runProgram(p,'python',text??listing(p,'python',p.solution),'test');
    if(!run.ok)throw Error(run.error.code);
    return {run,fields:watchPath(p,run).fields};
  };
  expect(fields('windows').fields[0]).toEqual({name:'File offset',steps:['0','9','12','12'],changes:[1,2]});
  expect(fields('windows-ui').fields.find(f=>f.name==='Visible style')?.changes).toEqual([2,4,7]);
  expect(fields('com').fields.find(f=>f.name==='Cleanups due')?.steps).toEqual(['0','1','2','2','1','0']);
  const {run,fields:stopped}=fields('com','\nole32.CoUninitialize()\n\nole32.CoInitializeEx(None, 2)');
  expect(run.stopped).toBe(true);
  expect(run.timeline).toHaveLength(1);
  expect(run.ranges.map(r=>r.line)).toEqual([2,4]);
  expect(stopped[0]?.steps).toEqual(['None','None']);
  expect(stopped[0]?.changes).toEqual([]);
});

it('continues to the earliest later reachable breakpoint or end, including adjacent stops',()=>{
  for(let length=1;length<=16;length++){
    for(let at=0;at<=length;at++){
      for(let target=0;target<length;target++){
        const stops=[length+1,length-1,target,-1,0,at,2.5];
        const expected=Array.from({length},(_,i)=>i).find(i=>i>at&&stops.includes(i))??length;
        expect(stopAfter(at,length,stops)).toBe(expected);
        expect(stopAfter(at,length,[])).toBe(length);
      }
    }
  }
});
