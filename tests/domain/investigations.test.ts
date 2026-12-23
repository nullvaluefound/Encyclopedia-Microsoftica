import {expect,it} from 'vitest';
import {staticContentManifest} from '../../src/adapters/content/static-content-manifest.ts';
import {windowsCatalog,catalogIdentity} from '../../src/adapters/content/windows.ts';
import {createAtlas,atlasFor,search} from '../../src/domain/atlas.ts';
import {initialStudy,mark,type Study} from '../../src/domain/learning.ts';
import {investigate,investigationOptions,matchInvestigations} from '../../src/domain/investigations.ts';
import {experimentNames,experiments} from '../../src/domain/experiments.ts';
import {stage} from '../../src/domain/stories.ts';
import {parseHash} from '../../src/application/navigation.ts';

if(staticContentManifest.status!=='ready')throw Error('Missing manifest');
const root=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);
const {directory}=root;
const fresh=initialStudy(root);
const make=(id:string,study:Study=fresh)=>{
  const row=investigate(directory,study,id);
  if(!row)throw Error('Missing question '+id);
  return row;
};
const entries=Array.from(directory.slices.keys(),id=>make(id));
const home='workflow.windows';
it('pairs every article with another practice, its questions and the original program and scene when available',()=>{
  const counts={programs:0,stories:0,office:0,listings:0};
  const available=new Set<string>();
  const prompts=new Set<string>();
  for(const row of entries){
    const {topic,id,key,article,other,program,goals}=row;
    expect(topic.id).toBe(id);
    expect(row.done).toBe(0);
    expect(row.started).toBe(false);
    expect(row.current?.kind).toBe('practice');
    expect(row.total).toBe(program?5:4);
    expect(other.id).toBe('workflow.'+article.compare);
    expect(other.id).not.toBe(id);
    expect(goals.at(-1)?.topic).toBe(other.id);
    const link=parseHash(root,'#/investigate/'+key);
    expect(link.ok&&link.visit?.type==='investigate'&&link.value.selectedId===topic.anchor).toBe(true);
    prompts.add(article.question);
    if(program)counts.programs++;
    const extra=investigationOptions(directory,row);
    if(!extra)throw Error('Missing options');
    for(const record of extra.story){
      const story=directory.catalog?.stories.find(item=>item.id===record.id);
      if(!story)throw Error('Missing story');
      expect(stage(story,record.place).current.topic).toBe(key);
    }
    if(extra.story.length)counts.stories++;
    for(const {place} of extra.office){
      const office=directory.catalog?.infrastructure.find(item=>item.id===place.id);
      expect(office?.variants[place.variant].steps[place.index]?.topic).toBe(key);
    }
    if(extra.office.length)counts.office++;
    for(const name of extra.experiment){
      available.add(name);
      expect(experiments[name].topics).toContain(key);
    }
    if(extra.listing)counts.listings++;
  }
  expect(prompts.size).toBe(directory.slices.size);
  expect(counts).toEqual({programs:48,stories:182,office:16,listings:48});
  expect(available).toEqual(new Set(experimentNames));
  expect(investigate(directory,fresh,'workflow.constructor')).toBeUndefined();
});
it('projects each earned result once without modifying the study and keeps misses reviewable',()=>{
  for(const item of entries){
    const {id,other,program}=item;
    const path=atlasFor(root,id);
    let study=initialStudy(path);
    for(const lesson of path.records.learningSteps){
      expect(make(id,study).lesson.id).toBe(lesson.id);
      study=mark(study,lesson,lesson.check.answer);
    }
    const first=path.entry;
    expect(make(id,study).done).toBe(1);
    study=mark(study,first,(first.check.answer+1)%first.check.choices.length);
    const review=make(id,study);
    expect(review.review).toEqual([first]);
    expect(review.lesson.id).toEqual(first.id);
    expect(review.done).toBe(1);
    study={...study,practice:{[id]:true},traceGoals:{[id]:true}};
    expect(make(id,study).current?.kind).toBe(program?'program':'transfer');
    const finished:Study={...study,practice:{...study.practice,[other.id]:true},
      ...(program?{programGoals:{[id]:true}}:{})};
    const before=JSON.stringify(finished);
    const projected=make(id,finished);
    expect(projected.done).toBe(item.total);
    expect(projected.current).toBeUndefined();
    expect(matchInvestigations([projected],'','done')).toHaveLength(1);
    expect(matchInvestigations([projected],'','review')).toHaveLength(1);
    expect(matchInvestigations([projected],'','active')).toHaveLength(0);
    expect(JSON.stringify(finished)).toBe(before);
    expect(make(id,mark(finished,first,first.check.answer)).review).toHaveLength(0);
  }
});
it('searches by topic, program call and bridge and separates review, completion and pending work',()=>{
  expect(matchInvestigations(entries,'SetFilePointerEx 256','program').map(p=>p.id)).toEqual([home]);
  expect(matchInvestigations(entries,'file cache readfile','all').map(p=>p.id)).toContain(home);
  expect(matchInvestigations(entries,'','program')).toHaveLength(48);
  for(const filter of ['active','done','review'] as const)expect(matchInvestigations(entries,'',filter)).toHaveLength(0);
  const active=make(home,{...fresh,practice:{'workflow.caching':true}});
  expect(matchInvestigations([active],'','active')).toHaveLength(1);
  expect(active.done).toBe(1);
  expect(active.goals[0].done).toBe(false);
  expect(active.goals.at(-1)?.done).toBe(true);
  const wrong=make(home,mark(fresh,root.entry,(root.entry.check.answer+1)%root.entry.check.choices.length));
  expect(wrong.done).toBe(0);
  expect(matchInvestigations([wrong],'','active')).toHaveLength(1);
  expect(matchInvestigations([wrong],'','review')).toHaveLength(1);
});

it('leaves normal API ordering unchanged and handles every explicit investigation query',()=>{
  const plain=search(root,'ReadFile');
  expect(plain.status==='ready'&&plain.results[0]?.lab).toBe(true);
  const story=search(root,'Investigate a slow app');
  expect(story.status==='ready'&&story.results[0]?.story?.id).toBe('diagnose');
  const task=search(root,'investigate ReadFile');
  expect(task.status==='ready'&&task.results[0]?.kind).toBe('investigation');
  expect(task.status==='ready'&&task.results[0]?.id).toBe(home);
  const all=search(root,'Investigations');
  expect(all.status==='ready'&&all.results).toHaveLength(entries.length);
  for(const plan of entries){
    const result=search(root,'investigate '+plan.article.question);
    expect(result.status==='ready'&&result.results[0]?.id,plan.key).toBe(plan.id);
  }
  const operations=search(root,'investigate SetFilePointerEx');
  expect(operations.status==='ready'&&operations.results.some(p=>p.id===home)).toBe(true);
  const missing=search(root,'investigate something_that_isnt_canonical');
  expect(missing.status==='ready'&&missing.results).toHaveLength(0);
});
