import {expect,it} from 'vitest';
import {staticContentManifest} from '../../src/adapters/content/static-content-manifest.ts';
import {windowsCatalog,catalogIdentity} from '../../src/adapters/content/windows.ts';
import {labLanguages} from '../../src/domain/content/catalog-schema.ts';
import {atlasFor,createAtlas} from '../../src/domain/atlas.ts';
import {predictionSet} from '../../src/application/prediction.ts';
import {stepThrough} from '../../src/application/step-through.ts';

if(staticContentManifest.status!=='ready')throw Error('Missing content');
const root=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);

it('tracks the call and result against unambiguous events for every preset and language',()=>{
  let scenarios=0,frames=0,before=0,both=0;
  const errors:string[]=[];
  for(const id of root.directory.slices.keys()){
    const path=atlasFor(root,id);
    for(const language of labLanguages){
      const exercise=predictionSet(path,language);
      if(!exercise)throw Error(id+' '+language);
      for(const test of exercise.cases){
        const steps=stepThrough(path,exercise.sample,test.text);
        if(!steps)throw Error(id+' '+language+' '+test.label);
        scenarios++;
        const {run,callAt}=steps;
        const call=run.reading.anchor;
        const related=path.events.filter(e=>e.componentId===run.focus);
        const result=path.events.findIndex(e=>e.componentId===run.focus);
        if(related.length!==1||path.events[call]?.componentId!==path.labAnchor||
          steps.frames[callAt]?.kind!=='call'||steps.frames.at(-1)?.value!==test.output||
          run.focus!==test.focus||!path.events[result]?.sourceIds.length){
          errors.push(id+' '+language+' '+test.label);
        }
        if(result<call)before++;
        if(result===call)both++;
        const keys=new Set<string>();
        for(const frame of steps.frames){
          frames++;
          const {field}=frame;
          const {start,end}=field.range;
          const key=frame.kind+'-'+start;
          if(keys.has(key)||test.text.slice(start,end)!==field.code||!field.code||
            !frame.title||!frame.detail)errors.push(id+' '+language+' '+key);
          keys.add(key);
        }
      }
    }
  }
  expect(errors.slice(0,12)).toEqual([]);
  expect(scenarios).toBe(5595);
  expect(frames).toBe(37458);
  expect(before).toBeGreaterThan(0);
  expect(both).toBeGreaterThan(0);
  expect(before+both).toBeLessThan(scenarios);
},30000);
