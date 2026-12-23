import { describe, expect, it } from 'vitest';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { catalogIdentity, windowsCatalog } from '../../src/adapters/content/windows.ts';
import { anchorable, atlasFor, createAtlas } from '../../src/domain/atlas.ts';
import { sceneId,stage,scenes,savedScene,storyEventId } from '../../src/domain/stories.ts';
import { storyResults } from '../../src/domain/story-finder.ts';
import { buildGuide } from '../../src/domain/study-guide.ts';
import { findSaved, library, savedCounts } from '../../src/domain/library.ts';
import {
  canWrite, defaults, exportStudy, fitsLibrary, initialStudy, libraryBudget, libraryBytes, maxArtifacts, maxImportBytes,
  maxRevision, overall, progressLabel, readImport, type Envelope, type Study,
} from '../../src/domain/learning.ts';
import { reduce, start } from '../../src/application/workbench.ts';

if(staticContentManifest.status!=='ready')throw Error('Missing file-open manifest');
const root=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);
const members=[...root.directory.index.values()].filter(anchorable);
const topics=[...root.directory.slices.keys()];
const bookmark={bookmark:true,note:'',fallback:null};

describe('Library capacity',()=>{
  it('fits a bookmark on every topic and component and enforces a bounded collection',()=>{
    const items:Study['artifacts']=Object.fromEntries(members.slice(0,maxArtifacts(root)).map(({id})=>[id,bookmark]));
    expect(members.filter(m=>m.kind==='workflow'||m.kind==='component'||m.kind==='glossary-term').length).toBeLessThan(maxArtifacts(root));
    expect(fitsLibrary(root,items)).toBe(true);
    expect(fitsLibrary(root,{...items,'component.one-more':bookmark})).toBe(false);
    expect(fitsLibrary(root,{...items,'component.one-more':{...bookmark,note:'z'}})).toBe(false);
    const first=members[0];
    if(!first)throw Error('No items');
    const state=start(root,{...initialStudy(root),artifacts:items});
    const changed=reduce(root,state,{type:'artifact',id:first.id,note:'📗'});
    expect(changed.study.artifacts[first.id]?.note).toBe('📗');
    const opposite=members.at(-1);
    if(!opposite)throw Error('No items');
    expect(canWrite(root,items,opposite.id,'')).toBe(false);
    expect(reduce(root,state,{type:'artifact',id:opposite.id,toggle:true})).toBe(state);
  });

  it('reserves space for every quiz, practice goal and trail even when a library is full',()=>{
    const study=initialStudy(root);
    study.preferences={...defaults,playgroundHeight:600,inspectorWidth:520};
    study.practice={};
    study.traceGoals={};
    study.programGoals={};
    for(const program of root.directory.catalog?.programs??[])study.programGoals['workflow.'+program.id]=true;
    for(const topic of topics){
      const path=atlasFor(root,topic);
      study.practice[topic]=true;
      study.traceGoals[topic]=true;
      for(const step of path.records.learningSteps){
        study.attempts[step.id]={count:1_000_000,latest:step.check.answer,demonstrated:true,outcome:step.check.outcome};
      }
    }
    const {selectedId,traceId,lessonId}=study.context;
    study.context.trail=Array.from({length:24},()=>({selectedId,traceId,lessonId}));
    const note='\u0000'.repeat(1490)+'🤖↕¡"\\\ud800';
    for(const {id} of members){
      if(!canWrite(root,study.artifacts,id,note))break;
      study.artifacts[id]={bookmark:false,note,fallback:root.componentOf(root.get(id))??null};
    }
    const used=libraryBytes(study.artifacts);
    expect(Object.keys(study.artifacts).length).toBeGreaterThan(100);
    expect(used).toBeLessThanOrEqual(libraryBudget(root));
    expect(used).toBeGreaterThan(libraryBudget(root)-9300);
    expect(used).toBe(Buffer.byteLength(JSON.stringify(study.artifacts))+1);
    const rejected=members[Object.keys(study.artifacts).length]?.id;
    if(!rejected)throw Error('Missing unused item');
    const state=start(root,study);
    expect(reduce(root,state,{type:'artifact',id:rejected,note})).toBe(state);
    const envelope:Envelope={
      schemaVersion:2,catalogVersion:root.directory.catalog?.version,revision:maxRevision,packId:root.pack.packId,
      packVersion:root.pack.version,packDigest:root.manifest.digest,digest:catalogIdentity.digest,
      updatedAt:'2026-12-20T04:00:00.000Z',study,
    };
    const json=exportStudy(envelope);
    expect(Buffer.byteLength(json)).toBeLessThanOrEqual(maxImportBytes);
    const loaded=readImport(root,json);
    if(!loaded.ok)throw Error(loaded.error);
    expect(loaded.value).toEqual(envelope);
    expect(overall(root,loaded.value.study).percent).toBe(100);
    expect(progressLabel({done:1,percent:0})).toBe('<1%');
    expect(progressLabel({done:0,percent:0})).toBe('0%');
    expect(progressLabel({done:17,percent:75})).toBe('75%');
  });

  it('searches across an item, its topic, and the private note with stable scope and order',()=>{
    const index=library(root,{
      'workflow.windows':bookmark,
      'component.ntdll':{...bookmark,note:'Call contracts'},
      'component.old':{...bookmark,note:'retired',bookmark:false},
    });
    expect(index.entries[0]?.type).toBe('Former items');
    expect(findSaved(index,'notes','call native','','workflow.native',false).map(i=>i.id)).toEqual(['component.ntdll']);
    expect(findSaved(index,'notes','NTDLL','Components','workflow.windows',true)).toHaveLength(1);
    expect(findSaved(index,'saved','','Articles','',true).map(i=>i.id)).toEqual(['workflow.windows']);
    expect(findSaved(index,'bookmarks','retired','','',true)).toHaveLength(0);
    expect(findSaved(index,'saved','ＲＥＴＩＲＥＤ','','',true)).toHaveLength(1);
  });
});

describe('saved items on a learning path',()=>{
  const shared='component.ntdll';
  const ids=['workflow.file-open','workflow.native'];
  const scope={title:'Selected path',ids};
  const items={
    [shared]:{...bookmark,note:'One note across uses'},
    'workflow.native':{...bookmark,bookmark:false,note:'Compare clocks'},
    'workflow.windows':bookmark,'component.retired':bookmark,
  };
  it('offers only topics on the chosen path and counts a shared note once',()=>{
    const data=library(root,items,scope);
    expect(data.entries.map(i=>i.id)).toEqual(['workflow.native',shared]);
    expect(data.entries[1]?.members).toEqual(ids);
    expect(data.topics.map(t=>t.id).sort()).toEqual(ids);
    expect(savedCounts(root,items,scope)).toEqual({bookmarks:1,notes:2,total:2});
    expect(findSaved(data,'notes','uses','','workflow.windows',false)).toEqual([]);
    expect(library(root,items).entries).toHaveLength(4);
  });
  it('resolves shared anchors in the selected use for guides and does not include notes by default',()=>{
    const byId=new Map([[shared,'workflow.file-open'],['workflow.native','workflow.native']]);
    const guide=buildGuide(root,items,{title:'Selected',ids:[shared,'workflow.native'],byId},
      {examples:true,language:'rust',checks:true,answers:true,notes:false});
    expect(guide.sheets.map(s=>s.topic)).toEqual(ids);
    expect(guide.hasNotes).toBe(false);
    expect(guide.sheets[0]?.code?.title).toBe('CreateFileW');
    expect(guide.sheets[1]?.code?.title).toBe('NtQuerySystemTime');
    expect(JSON.stringify(guide)).not.toContain('One note across uses');
  });
  it('counts the saved items on every path once, with no former or unrelated entries',()=>{
    const everything=Object.fromEntries(members.map(m=>[m.id,bookmark]));
    for(const plan of root.directory.catalog?.curriculum??[]){
      const scope={title:plan.title,ids:plan.topics.map(t=>'workflow.'+t)};
      const expected=new Set(scope.ids.flatMap(id=>[...atlasFor(root,id).indexed.values()].filter(anchorable).map(e=>e.id)));
      const result=savedCounts(root,everything,scope);
      expect(result).toEqual({bookmarks:expected.size,notes:0,total:expected.size});
    }
  });
});

describe('personal story annotations',()=>{
  const stories=root.directory.catalog?.stories??[];
  const entries=stories.flatMap(story=>scenes(story).map(scene=>({story,scene,id:sceneId(story,scene)})));
  const note='A private comparison';
  const envelope=(study:Study):Envelope=>({
    schemaVersion:2,catalogVersion:root.directory.catalog?.version,revision:9,packId:root.pack.packId,
    packVersion:root.pack.version,packDigest:root.manifest.digest,digest:catalogIdentity.digest,
    updatedAt:'2026-12-21T04:00:00.000Z',study,
  });
  it('reopens every saved scene by identity, including both endings, without marking a check or persisting answers',()=>{
    let state=start(root);
    const active=state.study.context;
    const collected=new Set<string>();
    for(const {story,scene,id} of entries){
      const target=savedScene(root.directory,id);
      if(!target)throw Error(id);
      expect(target.story).toBe(story);
      expect(stage(story,target.place).current).toBe(scene);
      expect(target.topic).toBe('workflow.'+scene.topic);
      expect(target.event.id).toBe(storyEventId(scene));
      expect(collected.has(id)).toBe(false);
      collected.add(id);
      state=reduce(root,state,{type:'artifact',id,note,toggle:true});
      expect(state.study.artifacts[id]).toEqual({note,bookmark:true,fallback:target.event.componentId});
    }
    expect(collected.size).toBe(329);
    expect(state.study.context).toBe(active);
    expect(state.study.attempts).toEqual({});
    const backup=exportStudy(envelope(state.study));
    expect(backup).not.toMatch(/"(?:choice|index|answer|selectedAnswer)"\s*:/);
    const loaded=readImport(root,backup);
    if(!loaded.ok)throw Error(loaded.error);
    expect(loaded.migrated).toBe(false);
    const data=library(root,loaded.value.study.artifacts);
    expect(findSaved(data,'notes','private comparison','Story steps','',true)).toHaveLength(entries.length);
    for(const entry of data.entries){
      const target=entry.target;
      if(!target)throw Error(entry.id);
      expect(stage(target.story,target.place).current).toBe(target.scene);
      expect(entry.entity?.id).toBe(target.event.id);
      expect(entry.members).toEqual([target.topic]);
    }
  });
  it('keeps story notes separate from trace notes and limits study guides, path totals and story searches to the requested scenes',()=>{
    const last=entries.at(-1);
    if(!last)throw Error('Missing ending');
    const {id,story,scene}=last;
    const target=savedScene(root.directory,id);
    if(!target)throw Error('No scene');
    const selected=reduce(root,start(root),{type:'artifact',id,note});
    const state=reduce(root,selected,{type:'artifact',id:target.event.id,note:'Independent trace annotation'});
    const items=state.study.artifacts;
    expect(Object.keys(items)).toHaveLength(2);
    const filtered=storyResults(root.directory,'','',(s,c)=>!!items[sceneId(s,c)]);
    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.stop?.scene).toBe(scene);
    expect(filtered[0]?.stop?.place.choice).toBe(1);
    const scope={title:'Scenes',ids:[target.topic]};
    expect(savedCounts(root,items,scope)).toEqual({notes:2,bookmarks:0,total:2});
    const other=topics.filter(t=>t!==target.topic);
    expect(library(root,items,{...scope,ids:other}).entries).toHaveLength(0);
    const data=library(root,items,scope);
    expect(findSaved(data,'saved',story.paths[1].name,'Story steps',target.topic,true).map(e=>e.id)).toEqual([id]);
    const options={examples:true,language:'rust' as const,checks:true,answers:false,notes:false};
    const guide=buildGuide(root,items,{...scope,ids:[id]},options);
    expect(guide.sheets[0]).toMatchObject({id,caption:target.caption,kind:'story step',intro:scene.body,fact:target.event.summary,note:''});
    expect(guide.sources.length).toBeGreaterThan(0);
    expect(JSON.stringify(guide)).not.toContain(note);
    const printed=buildGuide(root,items,{...scope,ids:[id]},{...options,notes:true});
    expect(printed.sheets[0]?.note).toBe(note);
    expect(JSON.stringify(printed)).not.toContain('Independent trace annotation');
    expect(reduce(root,state,{type:'remove-orphan',id})).toBe(state);
    expect(reduce(root,state,{type:'relink',id,destination:'component.ntdll'})).toBe(state);
    const cleared=reduce(root,state,{type:'artifact',id,note:''});
    expect(cleared.study.artifacts).toEqual({[target.event.id]:items[target.event.id]});
  });
  it('rejects malformed targets and preserves a retired story for manual recovery',()=>{
    const old='story.retired.missing.step';
    const state=start(root);
    expect(reduce(root,state,{type:'artifact',id:old,toggle:true})).toBe(state);
    expect(canWrite(root,{},old,'')).toBe(false);
    const load=(key:string)=>readImport(root,exportStudy(envelope({...state.study,artifacts:{[key]:{...bookmark,note}}})));
    expect(load('story.retired').ok).toBe(false);
    expect(load('story.retired.topic.event.extra').ok).toBe(false);
    const restored=load(old);
    if(!restored.ok)throw Error(restored.error);
    const data=library(root,restored.value.study.artifacts);
    expect(data.entries[0]).toMatchObject({id:old,type:'Former items',item:{note}});
    const recovered=reduce(root,start(root,restored.value.study),{type:'relink',id:old,destination:'component.ntdll'});
    expect(recovered.study.artifacts['component.ntdll']).toMatchObject({note,bookmark:true});
    expect(recovered.study.artifacts[old]).toBeUndefined();
  });
});
