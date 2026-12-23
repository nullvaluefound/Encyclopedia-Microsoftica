import {describe,expect,it} from 'vitest';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { catalogIdentity, windowsCatalog } from '../../src/adapters/content/windows.ts';
import { atlasFor, createAtlas } from '../../src/domain/atlas.ts';
import { runLandmarks } from '../../src/application/run-landmarks.ts';
import { simulate, simulateLab } from '../../src/domain/simulation/engine.ts';
import { withInput, withSharing } from '../../src/domain/simulation/recognizer.ts';

if(staticContentManifest.status!=='ready')throw new Error('Reviewed file-open pack unavailable');
const root=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);

describe('a simulation and its reference stops',()=>{
  it('maps each reviewed case to the call and its own explanation in all five languages',()=>{
    let forms=0;
    for(const slice of root.directory.slices.values()){
      const atlas=atlasFor(root,slice.id);
      const lab=atlas.chapter?.lab;
      expect(runLandmarks(atlas,null,null)).toBeUndefined();
      if(!lab)continue;
      for(const {id,language} of atlas.records.languageExamples){
        const text=atlas.examples[id];
        if(!text)throw Error(id);
        for(const option of lab.options){
          const draft=withInput(lab,language,text,option.value);
          if(!draft)throw Error(id);
          const result=simulateLab(lab,language,draft,atlas.model);
          if(!result.ok)throw Error(id);
          const run=runLandmarks(atlas,result.value,null);
          const components=run?.markers.map(marker=>atlas.events[marker.index]?.componentId);
          expect(components).toEqual([...new Set([atlas.labAnchor,'component.'+option.focus])]);
          expect(run?.inputs).toContain(lab.parameter+' '+option.value);
          expect(run?.output).toBe(option.output);
          expect(run?.status).toBe(option.status);
          forms++;
        }
      }
    }
    expect(forms).toBe(5585);
  },20_000);

  it('keeps the file name out of the timeline and distinguishes completion from the second open',()=>{
    const atlas=atlasFor(root,'workflow.file-open');
    for(const {id,language} of atlas.records.languageExamples){
      const text=atlas.examples[id]?.replace('notes.txt','Local-Draft.txt');
      if(!text)throw Error(id);
      for(const share of ['read','none'] as const){
        const draft=withSharing(language,text,share);
        if(!draft)throw Error(id);
        const tested=simulate(language,draft,atlas.model,true);
        const result=simulate(language,draft,atlas.model);
        if(!tested.ok||!result.ok)throw Error(id);
        expect(runLandmarks(atlas,null,tested.value)).toBeUndefined();
        const run=runLandmarks(atlas,null,result.value);
        expect(run?.markers.map(marker=>atlas.events[marker.index]?.id)).toEqual([
          atlas.explain('share').traceId,atlas.explain('result').traceId,
        ]);
        expect(run?.output).toContain(share==='read'?'allowed':'blocked');
        expect(JSON.stringify(run)).not.toContain('Local-Draft');
      }
    }
  });
});
