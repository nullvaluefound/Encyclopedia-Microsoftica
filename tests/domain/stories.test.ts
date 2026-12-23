import { expect, it } from 'vitest';
import { catalogIdentity, windowsCatalog } from '../../src/adapters/content/windows.ts';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { reduce, start, labPreset } from '../../src/application/workbench.ts';
import { renderLab, readLab } from '../../src/domain/simulation/recognizer.ts';
import { atlasFor, createAtlas } from '../../src/domain/atlas.ts';
import { createDirectory } from '../../src/domain/content/catalog.ts';
import { sceneProgram,storyResults } from '../../src/domain/story-finder.ts';
import { search } from '../../src/domain/lookup.ts';
import { scenes, storyForTopic, advance, chooseEnding, firstScene, stage, storyEventId, type Position } from '../../src/domain/stories.ts';

if(staticContentManifest.status!=='ready')throw new Error('Missing original manifest');
const root=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);
const entries=root.directory.catalog;
if(!entries)throw new Error('Missing atlas');
const {stories}=entries;

it('stops every illustrated path at the decision and keeps the exact event even for returning components',()=>{
  expect(stories).toHaveLength(32);
  const checks=new Set<string>();
  const initial=start(root);
  let studied=initial;
  for(const story of stories){
    let place:Position=firstScene;
    for(const step of story.start){
      const frame=stage(story,place);
      expect(frame.current).toBe(step);
      expect(frame.final).toBe(false);
      place=advance(story,place);
    }
    expect(stage(story,place).selecting).toBe(true);
    expect(advance(story,place)).toBe(place);
    for(const choice of [0,1] as const){
      expect(advance(story,{...place,choice})).toEqual({...place,choice});
      let end=chooseEnding(story,choice);
      for(const step of story.paths[choice].steps){
        expect(stage(story,end).current).toBe(step);
        expect(stage(story,end).selecting).toBe(false);
        end=advance(story,end);
      }
      const frame=stage(story,end);
      expect(frame.final).toBe(true);
      expect(advance(story,end)).toBe(end);
      for(const scene of frame.steps){
        const path=atlasFor(root,'workflow.'+scene.topic);
        const e=path.event(storyEventId(scene));
        expect(e.sourceIds.length).toBeGreaterThan(0);
        const next=reduce(root,initial,{type:'topic',id:path.workflow.id,selectedId:e.id,pane:'architecture'});
        expect(next.study.context).toMatchObject({graphId:e.componentId,traceId:e.id,selectedId:e.id});
      }
      const {entry}=atlasFor(root,'workflow.'+frame.current.topic);
      checks.add(entry.id);
      studied=reduce(root,studied,{type:'review',id:entry.id,index:entry.check.answer});
      expect(studied.study.attempts[entry.id]?.demonstrated).toBe(true);
      expect(studied.study.context).toEqual(initial.study.context);
    }
  }
  expect(checks.size).toBe(2*stories.length);
  const first=stories[0];
  if(!first)throw new Error('Expected a story');
  expect(()=>stage(first,{index:100,choice:0})).toThrow(/Unknown story position/);
});

it('fails compilation when a scene is attached to the wrong trace',()=>{
  const changed=structuredClone(stories);
  const scene=changed[0]?.start[0];
  if(!scene)throw new Error('Expected an opening scene');
  scene.event='missing-event';
  expect(()=>createDirectory(root.manifest,{...entries,stories:changed},catalogIdentity.digest))
    .toThrow(/Story needs a sourced trace event/);
});

it('locates all story titles, decisions and scenes in their branches and links back from articles',()=>{
  for(const story of stories){
    const lookup=(query:string)=>{
      const result=search(root,query);
      if(result.status!=='ready')throw new Error(query);
      const hits=result.results.filter(item=>item.story?.id===story.id);
      expect(hits,story.id+' · '+query).toHaveLength(1);
      const hit=hits[0];
      if(!hit?.story)throw new Error(query);
      expect(hit.category).toBe('Stories');
      const {place}=hit.story;
      const frame=stage(story,place);
      expect(storyEventId(frame.current)).toBe(hit.id);
      expect(storyForTopic(story,'workflow.'+frame.current.topic,hit.id)).toEqual(place);
      return frame.current;
    };
    expect(lookup(story.title)).toBe(story.start[0]);
    for(const branch of story.paths)expect(lookup(branch.name)).toBe(branch.steps[0]);
    for(const scene of scenes(story))expect(lookup(scene.label)).toBe(scene);
  }
});

it('checks every story preset against its own lab and opens the named case across languages without running it',()=>{
  let total=0;
  for(const story of stories)for(const scene of scenes(story)){
    if(scene.preset===undefined)continue;
    const id='workflow.'+scene.topic;
    const dest=atlasFor(root,id);
    const lab=dest.chapter?.lab;
    const index=lab?.options.findIndex(o=>o.label===scene.preset);
    if(!lab||index===undefined||index<0)throw new Error(scene.label);
    for(const example of root.records.languageExamples){
      const startInLanguage=reduce(root,start(root),{type:'language',id:example.id});
      const intent={type:'lab-preset' as const,id,label:scene.preset};
      const next=reduce(root,startInLanguage,intent);
      expect(next.study.context).toMatchObject({selectedId:dest.labAnchor,pane:'simulation',lower:'simulation'});
      expect(dest.example(next.study.context.exampleId).language).toBe(example.language);
      expect(next.draft).toBe(renderLab(lab,example.language,index));
      const choice=readLab(lab,example.language,next.draft);
      expect(choice.ok&&choice.ir.argument).toBe(lab.options[index]?.value);
      expect(next.labResult).toBeNull();
      expect(next.runs).toEqual(startInLanguage.runs);
      expect(next.study.attempts).toEqual(startInLanguage.study.attempts);
      expect(labPreset(dest,next,scene.preset)?.conflict).toBe(false);
      ++total;
    }
  }
  expect(total).toBe(324*root.records.languageExamples.length);
  expect(stories.flatMap(scenes)).toHaveLength(329);
  expect(new Set(stories.flatMap(scenes).map(s=>s.topic)).size).toBe(182);
});

it('protects parked and active edits, explicit confirmation, the destination language and prior results',()=>{
  const id='workflow.vm-memory';
  const path=atlasFor(root,id);
  const intent={type:'lab-preset' as const,id,label:'Startup'};
  const opened=reduce(root,start(root),{type:'topic',id,pane:'simulation'});
  const language=path.records.languageExamples.find(e=>e.language==='rust');
  if(!language)throw new Error('Missing language');
  const selected=reduce(root,opened,{type:'language',id:language.id});
  const saved=reduce(root,selected,{type:'simulate',validateOnly:false});
  expect(saved.labResult).not.toBeNull();
  for(const prior of [saved,reduce(root,selected,{type:'edit',text:'keep my draft'})]){
    expect(labPreset(path,prior,'Startup')?.conflict).toBe(true);
    expect(reduce(root,prior,intent)).toBe(prior);
    const elsewhere=reduce(root,prior,{type:'topic',id:'workflow.windows'});
    expect(labPreset(path,elsewhere,'Startup')).toMatchObject({language:'rust',conflict:true});
    expect(reduce(root,elsewhere,intent)).toBe(elsewhere);
    const keep=reduce(root,elsewhere,{type:'topic',id,pane:'simulation'});
    expect(keep.draft).toBe(prior.draft);
    expect(keep.labResult).toBe(prior.labResult);
    const change=reduce(root,elsewhere,{...intent,replace:true});
    expect(change.study.context.exampleId).toBe(language.id);
    expect(change.draft).toContain('VirtualQuantity');
    expect(change.labResult).toBeNull();
    expect(change.runs).toBe(prior.runs);
    const simulated=reduce(root,change,{type:'simulate',validateOnly:false});
    expect(reduce(root,simulated,intent).labResult).toBe(simulated.labResult);
  }
});

it('rejects a stale scene preset during content validation and checks the action again before editing',()=>{
  const changed=structuredClone(stories);
  const scene=changed[0]?.start[0];
  if(!scene)throw new Error('Expected a scene');
  scene.preset='Missing choice';
  expect(()=>createDirectory(root.manifest,{...entries,stories:changed},catalogIdentity.digest))
    .toThrow(/Story preset must match a named lab option/);
  const init=start(root);
  for(const id of ['workflow.dialogs','workflow.file-open','workflow.unknown'])
    expect(reduce(root,init,{type:'lab-preset',id,label:scene.preset,replace:true})).toBe(init);
});

it('opens every matching scene by name and keeps a subject filter within that part of Windows',()=>{
  const find=(text:string,area='')=>storyResults(root.directory,text,area);
  expect(find('').map(h=>h.story.id)).toEqual(stories.map(s=>s.id));
  for(const story of stories){
    for(const step of scenes(story)){
      const hit=find(step.label).find(r=>r.story===story);
      expect(hit?.stop?.scene,step.label).toBe(step);
      if(!hit?.stop)throw Error('Missing scene');
      expect(stage(story,hit.stop.place).current).toBe(step);
    }
  }
  for(const area of entries.contents){
    const topics=new Set(area.sections.flatMap(s=>s.topics));
    const matches=find('',area.id);
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.map(h=>h.story.id)).toEqual(stories.filter(s=>scenes(s).some(frame=>topics.has(frame.topic))).map(s=>s.id));
    for(const item of matches)expect(topics.has(item.stop?.scene.topic??'')).toBe(true);
  }
  expect(find('Check both dimensions','files')).toHaveLength(0);
  expect(find('PowerShell')[0]?.story.id).toBe('console');
  expect(find('What does recv mean?')[0]?.stop?.place).toEqual({index:3,choice:1});
  expect(find('  CREATEthread  ')[0]?.stop?.place).toEqual({index:3,choice:0});
  expect(find('GetExitCodeProcess')[0]?.stop?.place).toEqual({index:3,choice:1});
  expect(find('ReadFile')[0]?.matched).toBe('ReadFile');
});

it('checks every authored multi-call destination and rejects a foreign operation',()=>{
  const steps=stories.flatMap(scenes);
  const linked=steps.filter(s=>s.operation);
  expect(linked).toHaveLength(56);
  for(const step of steps){
    const target=sceneProgram(root.directory,step);
    expect(target?.call.op).toBe(step.operation);
    if(!target)continue;
    expect(target.program.calls).toContain(target.call);
    const hit=storyResults(root.directory,target.call.name,'').find(r=>scenes(r.story).includes(step));
    expect(hit?.matched,step.label).toBe(target.call.name);
  }
  const changed=structuredClone(stories);
  const opening=changed[0]?.start[0];
  if(!opening)throw Error('Missing story');
  opening.operation='startWorker';
  expect(()=>createDirectory(root.manifest,{...entries,stories:changed},catalogIdentity.digest)).toThrow(/Story call must match/);
});
