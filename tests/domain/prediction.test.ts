import {expect,it} from 'vitest';
import {staticContentManifest} from '../../src/adapters/content/static-content-manifest.ts';
import {windowsCatalog,catalogIdentity} from '../../src/adapters/content/windows.ts';
import {labLanguages} from '../../src/domain/content/catalog-schema.ts';
import {atlasFor,createAtlas} from '../../src/domain/atlas.ts';
import {checkPredictions,predictionSet,predictionQualifier} from '../../src/application/prediction.ts';
import {labPreset,start} from '../../src/application/workbench.ts';

if(staticContentManifest.status!=='ready')throw Error('Missing content');
const root=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);

it('matches every predicted output with its editable preset, comparison scenario and component in all five languages',()=>{
  let trials=0;
  const issues:string[]=[];
  const state=start(root);
  for(const id of root.directory.slices.keys()){
    const path=atlasFor(root,id);
    let signature='';
    for(const language of labLanguages){
      const data=predictionSet(path,language);
      if(!data){issues.push(id+' missing '+language);continue;}
      const identity=JSON.stringify(data.answers.map(c=>[c.value,c.label,c.status,c.output,c.focus]));
      if(signature&&identity!==signature)issues.push(id+' changed in '+language);
      signature=identity;
      const attempts=new Map<string,string>();
      let round=checkPredictions(data.cases,data.first,attempts);
      for(const item of data.cases){
        trials++;
        const target=labPreset(path,state,item.label,language);
        const node=path.indexed.get(item.focus);
        if(!data.answers.includes(item)||!item.text||node?.kind!=='component'||target?.text!==item.text||
          item.reading.fragment.text!==item.text||item.reading.argument!==item.value||!item.explanation||!item.output){
          issues.push(id+' '+language+' '+item.label);
        }
        attempts.set(item.value,item.value);
        round=checkPredictions(data.cases,item,attempts);
        if(round.done!==attempts.size||round.review)issues.push(id+' score '+item.label);
      }
      if(round.next)issues.push(id+' unfinished');
    }
  }
  expect(issues.slice(0,16)).toEqual([]);
  expect(trials).toBe((21*2+341*3+13*4+2)*5);
  expect(state).toEqual(start(root));
},30000);

it('returns to a missed prediction after unseen inputs and allows correction in a different language',()=>{
  const path=atlasFor(root,'workflow.windows');
  const example=predictionSet(path,'c');
  const other=predictionSet(path,'python');
  if(!example||!other)throw Error('Missing read exercise');
  const first=example.first;
  expect(first.value).toBe('256');
  expect(example.cases.map(c=>predictionQualifier(path,c))).toEqual(['Full read','Full read','Short read']);
  const attempts=new Map([[first.value,'32']]);
  for(const item of example.cases.filter(c=>c!==first)){
    expect(checkPredictions(example.cases,first,attempts)).toMatchObject({next:item,review:false});
    attempts.set(item.value,item.value);
  }
  expect(checkPredictions(other.cases,other.first,attempts)).toEqual({done:2,total:3,next:other.first,review:true});
  attempts.set(first.value,first.value);
  expect(checkPredictions(example.cases,first,attempts)).toEqual({done:3,total:3,next:undefined,review:false});
});
