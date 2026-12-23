import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { catalogIdentity, windowsCatalog } from '../../src/adapters/content/windows.ts';
import opening from '../../src/generated/windows/opening.json' with {type:'json'};
import { openingCatalog } from '../../src/domain/content/opening.ts';
import { hashFor, parseHash } from '../../src/application/navigation.ts';
import { hasDraft, reduce, start } from '../../src/application/workbench.ts';
import { reviewSet } from '../../src/domain/review.ts';
import { buildGuide, guideEntry, guideText } from '../../src/domain/study-guide.ts';
import { advanceDrill, guess, recalled, retryDrill, startDrill, traceCard } from '../../src/domain/trace-drill.ts';
import { prepareSearch } from '../../src/domain/lookup.ts';
import { stages, startTour, tourTask, tourView } from '../../src/application/tour.ts';
import { compareExamples } from '../../src/application/comparison.ts';
import { inputPlan,proposeEdit } from '../../src/application/input-edit.ts';
import { excerpt } from '../../src/domain/lookup.ts';
import { guideLines, readGuide, highlightArgument } from '../../src/application/code-guide.ts';
import { stepThrough } from '../../src/application/step-through.ts';
import { syntaxCues,syntaxFragment } from '../../src/application/syntax-guide.ts';
import { choices, comparisonInput, differences, trial } from '../../src/application/experiment.ts';
import { atlasFor, createAtlas, layerLinks, prepareAtlas, project, search } from '../../src/domain/atlas.ts';
import { createDirectory } from '../../src/domain/content/catalog.ts';
import { sourcePages, findSources } from '../../src/domain/source-index.ts';
import { graphLayout } from '../../src/domain/layout.ts';
import { groupedFigure,overviewFigure,roundedWire,sequenceFigure } from '../../src/domain/diagram.ts';
import { sequenceChart } from '../../src/domain/sequence-chart.ts';
import { branches, connections, matchComponents } from '../../src/domain/connections.ts';
import { beginRoute,extendRoute,matchingBranches,maxRoute,moveAlong,routeState } from '../../src/domain/route-draft.ts';
import { stopMarkers, topicNetwork, topicRing } from '../../src/domain/topic-network.ts';
import { CatalogSchema, labLanguages, type WindowsCatalog } from '../../src/domain/content/catalog-schema.ts';
import { stableSerialize } from '../../src/domain/content/ordering.ts';
import { byOutcome, curriculum, initialStudy, overall, readImport, restore, type Envelope } from '../../src/domain/learning.ts';
import { simulateLab } from '../../src/domain/simulation/engine.ts';
import { readLab, renderLab, withInput, withSharing, recognize } from '../../src/domain/simulation/recognizer.ts';
import { fileConditions, fileLimits, relatedTopics } from '../../src/domain/content/file-open.ts';
import { callGuide, findEntries, matchedPart, reading, referenceEntries } from '../../src/domain/reference.ts';

if (staticContentManifest.status !== 'ready') throw new Error('Missing original manifest');
const manifest=staticContentManifest.manifest;
const data=CatalogSchema.parse(windowsCatalog);
const root=createAtlas(manifest,data,catalogIdentity.digest);
const paths=[...root.directory.slices.keys()].map(id=>atlasFor(root,id));
it('requires complete, unambiguous subject navigation independently of learning path order',()=>{
  const all=data.contents.flatMap(entry=>entry.sections.flatMap(section=>section.topics));
  expect(all.map(key=>'workflow.'+key).sort()).toEqual([...root.directory.slices.keys()].sort());
  for(const fault of ['missing','duplicate','unknown','duplicate-section']){
    const contents=structuredClone(data.contents);
    const area=contents[0];
    const first=area?.sections[0];
    if(!first||!area)throw Error('Directory fixture');
    if(fault==='missing')first.topics.pop();
    if(fault==='duplicate')first.topics.push('windows');
    if(fault==='unknown')first.topics[0]='unpublished';
    if(fault==='duplicate-section')area.sections.push(first);
    expect(()=>createDirectory(manifest,{...data,contents})).toThrow(/directory/);
  }
});
it('recalls validated pairs in another language, keeps formatting and clears them on restore',()=>{
  const atlas=atlasFor(root,'workflow.io-buffers');
  const id=atlas.workflow.id;
  const action={type:'simulate',validateOnly:false} as const;
  let state=start(atlas);
  state=reduce(root,state,{type:'argument',value:'284'});
  state=reduce(root,state,{type:'factor',value:'4067'});
  const checked=reduce(root,state,{type:'simulate',validateOnly:true});
  expect(checked.runs).toEqual({});
  state=reduce(root,state,action);
  const first=state.labResult?.outcome;
  expect(first?.output).toContain('2 pages');
  const language=atlas.records.languageExamples.find(e=>e.language==='rust');
  if(!language)throw new Error('Missing Rust example');
  state=reduce(root,state,{type:'language',id:language.id});
  state=reduce(root,state,{type:'argument',value:'36'});
  state=reduce(root,state,{type:'factor',value:'20'});
  state=reduce(root,state,action);
  expect(state.runs[id]).toHaveLength(2);
  expect(state.labResult?.outcome?.output).toContain('1 page');
  const text=state.draft.replace(/\r?\n/g,'\r\n');
  state=reduce(root,state,{type:'edit',text});
  const broken=reduce(root,state,{type:'edit',text:'not code'});
  expect(reduce(root,broken,{type:'replay',index:1})).toBe(broken);
  expect(reduce(root,state,{type:'replay',index:2})).toBe(state);
  const prior=reduce(root,state,{type:'replay',index:1});
  expect(prior.draft).toContain('\r\n');
  expect(prior.labResult?.outcome).toEqual(first);
  expect(prior.runs[id]?.[0]).toEqual({value:'284',factor:'4067',exampleIds:[language.id,start(atlas).study.context.exampleId]});
  expect(prior.runs[id]).toHaveLength(2);
  expect(prior.study).not.toHaveProperty('runs');
  expect(reduce(root,prior,{type:'restore',study:prior.study}).runs).toEqual({});
  const changed=reduce(root,prior,{type:'topic',id:'workflow.windows'});
  const cleared=reduce(root,reduce(root,changed,action),{type:'forget-runs'});
  expect(cleared.runs).toEqual(prior.runs);
  expect(cleared.labResult?.outcome).toBeTruthy();
});

it('limits history and excludes unrecognized drafts, file paths and source text',()=>{
  let state=start(atlasFor(root,'workflow.windows'));
  for(let i=1;i<=15;i++){
    state=reduce(root,state,{type:'argument',value:String(i)});
    state=reduce(root,state,{type:'simulate',validateOnly:false});
  }
  const inputs=state.runs['workflow.windows'];
  expect(inputs).toHaveLength(12);
  expect(inputs?.at(-1)?.value).toBe('4');
  state=reduce(root,state,{type:'topic',id:'workflow.file-open'});
  const privateName=state.draft.replace(/Atlas\/[^".]+[.]txt/,'Atlas/private.txt');
  expect(privateName).toContain('private.txt');
  state=reduce(root,state,{type:'edit',text:privateName});
  const done=reduce(root,state,{type:'simulate',validateOnly:false});
  expect(done.runs['workflow.file-open']).toEqual([{value:'read',exampleIds:[state.study.context.exampleId]}]);
  expect(JSON.stringify(done.runs)).not.toContain('private');
  const damaged=reduce(root,done,{type:'edit',text:'wrong'});
  expect(reduce(root,damaged,{type:'simulate',validateOnly:false}).runs).toBe(done.runs);
});
it('reviews eligible checks across topics without moving the workbench or erasing credit',()=>{
  const atlas=atlasFor(root,'workflow.windows');
  const first=start(atlas);
  let state=first;
  expect(reviewSet(atlas,state.study,'earned')).toHaveLength(0);
  expect(reviewSet(atlas,state.study,'missed')).toHaveLength(0);
  const initial=reviewSet(atlas,state.study,'mixed');
  expect(initial).toHaveLength(5);
  expect(new Set(initial.map(row=>row.lesson.id)).size).toBe(5);
  expect(initial[0]?.topic).toBe('workflow.windows');
  expect(reviewSet(atlas,state.study,'path').map(row=>row.topic).sort()).toEqual(
    curriculum(atlas,state.study).active?.members.map(t=>t.id).sort());
  for(const path of paths){
    const locked=path.records.learningSteps.find(l=>l!==path.entry);
    if(!locked)throw new Error('Missing second check');
    expect(reduce(root,state,{type:'review',id:locked.id,index:locked.check.answer})).toBe(state);
  }
  const other=initial[1]?.lesson;
  if(!other)throw new Error('Missing second topic');
  const id=other.id;
  const right=other.check.answer;
  const wrong=(right+1)%3;
  for(const index of [0.1,NaN,-1,3])expect(reduce(root,state,{type:'review',id,index})).toBe(state);
  for(const key of ['unknown.id','component.win32'])expect(reduce(root,state,{type:'review',id:key,index:1})).toBe(state);
  state=reduce(root,state,{type:'review',id,index:right});
  expect(reviewSet(atlas,state.study,'earned').map(r=>r.lesson.id)).toEqual([id]);
  state=reduce(root,state,{type:'review',id,index:wrong});
  expect(reviewSet(atlas,state.study,'mixed')[0]?.lesson.id).toBe(id);
  expect(reviewSet(atlas,state.study,'missed').map(r=>r.lesson.id)).toEqual([id]);
  expect(overall(atlas,state.study).done).toBe(1);
  state=reduce(root,state,{type:'review',id,index:right});
  expect(reviewSet(atlas,state.study,'missed')).toHaveLength(0);
  expect(state.study.context).toBe(first.study.context);
  expect(state.draft).toBe(first.draft);
  expect(state.study.attempts[id]).toMatchObject({count:3,latest:right,demonstrated:true});
});
it('a learner can reach and complete every check using mixed review sets',()=>{
  let state=start(root);
  const {total}=overall(root,state.study);
  const seen=new Set<string>();
  for(let iteration=0;iteration<total&&seen.size<total;iteration++){
    const round=reviewSet(root,state.study,'mixed');
    const fresh=round.filter(item=>item.reason==='New');
    expect(fresh.length).toBeGreaterThan(0);
    for(const {lesson} of fresh){
      state=reduce(root,state,{type:'review',id:lesson.id,index:lesson.check.answer});
      seen.add(lesson.id);
    }
  }
  expect(seen.size).toBe(total);
  expect(overall(root,state.study).percent).toBe(100);
  expect(reviewSet(root,state.study,'mixed').every(q=>q.reason==='Recall')).toBe(true);
});
it('steps only through fully recognized code, preserving all 5 languages and the modeled outcome',()=>{
  for(const path of paths)for(const example of path.records.languageExamples){
    const original=path.examples[example.id]??'';
    expect(stepThrough(path,example,original+'\nunknown()')).toBeUndefined();
    const lab=path.chapter?.lab;
    const inputs=lab?lab.options.map(o=>renderLab(lab,example.language,o.value)):[original];
    for(const input of inputs){
      const draft=input.replace(/\r?\n/g,'\r\n')+'\r\n';
      const session=stepThrough(path,example,draft);
      if(!session)throw new Error('Cannot step through '+path.label+' · '+example.title);
      const {run,frames,callAt,values}=session;
      expect(values.length).toBeGreaterThan(0);
      expect(new Set(values.map(row=>row.name+'-'+row.value)).size).toBe(values.length);
      expect(new Set(frames.map(f=>f.kind+'-'+f.field.range.start)).size).toBe(frames.length);
      expect(frames[callAt]?.kind).toBe('call');
      expect(frames.at(-2)?.kind).toBe('model');
      expect(frames.at(-1)?.value).toBe(run.output);
      expect(path.node(run.focus).kind).toBe('component');
      for(const frame of frames){
        const {code,range}=frame.field;
        expect(draft.slice(range.start,range.end)).toBe(code);
        expect(code.length).toBeGreaterThan(0);
        if(frame.kind==='argument')expect(frame.value).toBe(code);
      }
      expect(JSON.stringify(values)).not.toMatch(/undefined|NaN|Infinity/);
      if(path.workflow.id==='workflow.native')expect(frames[callAt+1]?.kind).toBe('input');
    }
  }
},30000);
const file=atlasFor(root,manifest.pack.entryWorkflowId);
it('keeps one lifeline per participant and the same start, direction and end as every event',()=>{
  for (const path of paths) {
    const {lanes,rows}=sequenceChart(path);
    expect(lanes.map(n=>n.id)).toEqual([...new Set(path.events.map(event=>event.componentId))]);
    expect(rows).toHaveLength(path.events.length);
    for (const row of rows) {
      const {start,end,index,edge,event,column,span,direction}=row;
      expect(event).toBe(path.events[index]);
      expect(lanes[start]?.id).toBe(event.componentId);
      expect(column-1).toBe(Math.min(start,end));
      expect(column+span-2).toBe(Math.max(start,end));
      if (edge) {
        expect(lanes[start]?.id).toBe(edge.fromId);
        expect(lanes[end]?.id).toBe(edge.toId);
        expect(lanes[end]?.id).toBe(path.events[index+1]?.componentId);
        expect(direction).toBe(start>end?'left':start<end?'right':'self');
      } else {
        expect(index).toBe(path.events.length-1);
        expect(direction).toBe('end');
      }
    }
  }
  const fileChart=sequenceChart(file);
  expect(fileChart.rows.at(-2)).toMatchObject({direction:'left',end:0});
  expect(fileChart.rows.at(-1)).toMatchObject({direction:'end',start:0});
});
const baseline:Envelope={
  schemaVersion:2, catalogVersion:data.version, revision:4, packId:manifest.pack.packId,
  packVersion:manifest.pack.version, packDigest:manifest.digest, digest:catalogIdentity.digest,
  updatedAt:'2026-12-20T04:00:00.000Z',study:initialStudy(root),
};

describe('Encyclopedia',()=>{
  it('indexes each page once while preserving every citation and its exact uses in each topic',()=>{
    const pages=sourcePages(root.directory);
    const sources=Array.from(root.directory.index.values()).filter(r=>r.kind==='source');
    expect(pages).toHaveLength(new Set(sources.map(s=>s.url)).size);
    expect(pages.flatMap(p=>p.citations.map(ref=>ref.id)).sort()).toEqual(sources.map(s=>s.id).sort());
    const missing:string[]=[];
    for(const page of pages){
      const ids=new Set(page.citations.map(ref=>ref.id));
      const topics=new Set(page.citations.flatMap(ref=>root.directory.members.get(ref.id)??[]));
      for(const row of data.listings){
        if(row.sources.some(key=>ids.has('source.atlas.'+key)))topics.add('workflow.'+row.topic);
      }
      if(page.topics.length!==topics.size)missing.push(page.url);
      for(const topic of page.topics){
        const slice=root.directory.slices.get(topic.id);
        if(!slice||!topics.has(topic.id)||!topic.uses.length){missing.push(topic.id);continue;}
        const keys=Object.values(slice.records).flat().filter(row=>row.kind!=='source'&&row.sourceIds.some(id=>ids.has(id))).map(row=>row.id);
        const program=root.directory.catalog?.programs.find(p=>p.id===slice.chapter?.id);
        for(const file of root.directory.catalog?.files??[]){
          const cited=file.topic===slice.chapter?.id&&file.sources.some(key=>ids.has('source.atlas.'+key));
          const listed=file.uses.some(use=>'workflow.'+use.topic===topic.id&&ids.has('source.atlas.'+use.source));
          if(cited||listed)keys.push('file.'+file.name);
        }
        for(const listing of data.listings){
          if('workflow.'+listing.topic===topic.id&&listing.sources.some(key=>ids.has('source.atlas.'+key)))keys.push('listing.'+listing.topic);
        }
        for(const call of program?.calls??[])if(call.sources.some(key=>ids.has('source.atlas.'+key)))keys.push(call.op);
        if(keys.sort().join()!==topic.uses.map(use=>use.id).sort().join())missing.push(page.url+' '+topic.id);
      }
    }
    expect(missing).toEqual([]);
  });
  it('ranks a title above broad API associations and applies evidence and usage constraints within the same topic',()=>{
    const pages=sourcePages(root.directory);
    const find=(query:string,role='',scope='',kind='')=>findSources(pages,{query,role,scope,kind});
    const first=find('ReadFile function')[0];
    expect(first?.citations.map(x=>x.id)).toContain('source.readfile');
    expect(first?.citations.map(x=>x.id)).toContain('source.atlas.read');
    expect(find(first?.url??'')).toEqual([first]);
    expect(find('hFile lpBuffer','primary-contract','workflow.file-open')[0]).toBe(first);
    expect(find('hFile lpBuffer','primary-contract','workflow.file-open','operation')).toEqual([]);
    expect(find('ReadFile','primary-contract','workflow.windows','operation')[0]).toBe(first);
    expect(find('i/o stack locations','driver-model','workflow.file-open')).toHaveLength(1);
    expect(find('i/o stack locations','architecture-path','workflow.file-open')).toHaveLength(0);
    expect(find('no-such-source-here')).toEqual([]);
  });
  it('prints published study sheets for each saved target and keeps learner notes and answers opt-in',()=>{
    const all=[...root.directory.index.values()].filter(item=>['component','workflow','glossary-term','learning-step','relationship','trace-event'].includes(item.kind));
    const options={examples:true,checks:true,answers:true,notes:false,language:'python' as const};
    for(const target of all){
      if(!guideEntry(root,target.id))throw Error('Missing entry '+target.id);
    }
    for(const plan of data.curriculum){
      const selection={title:plan.title,ids:plan.topics.map(id=>'workflow.'+id)};
      for(const language of labLanguages){
        const book=buildGuide(root,{},selection,{...options,language});
        const links=book.sheets.flatMap(s=>[...s.refs,...s.code?.refs??[]]).concat(book.checks.flatMap(c=>c.solution?.refs??[]));
        if(links.some(number=>!book.sources[number-1])||book.sources.some(s=>!s.url.startsWith('https://learn.microsoft.com/')))throw Error(plan.title);
        expect(book.sheets.map(sheet=>sheet.id)).toEqual(selection.ids);
        expect(book.checks).toHaveLength(plan.topics.length);
        for(const sheet of book.sheets){
          const path=atlasFor(root,sheet.id);
          const id=path.records.languageExamples.find(e=>e.language===language)?.id;
          if(!id||!sheet.code?.text||path.examples[id]?.trimEnd()!==sheet.code.text||!sheet.refs.length||!sheet.steps.length)throw Error('Incomplete '+sheet.id);
        }
      }
    }
    const selection={title:'Favorite items',ids:['component.ntdll','workflow.windows','component.ntdll','workflow.absent']};
    const artifacts={'component.ntdll':{bookmark:true,note:'Private text\nMore text',fallback:null},
      'workflow.memory':{bookmark:false,note:'Excluded item',fallback:null}};
    const preview=buildGuide(root,artifacts,selection,{...options,answers:false});
    expect(preview.sheets).toHaveLength(2);
    expect(preview.checks).toHaveLength(1);
    expect(preview.hasNotes).toBe(false);
    expect(guideText(preview)).not.toMatch(/Private text|Excluded item|ANSWER KEY/);
    const personal=buildGuide(root,artifacts,selection,{...options,notes:true,examples:false});
    expect(guideText(personal)).toContain('| Private text\r\n  | More text');
    expect(guideText(personal)).not.toMatch(/Excluded item|kernel32\.ReadFile/);
    expect(guideText(personal)).toContain('ANSWER KEY');
    expect(buildGuide(root,{},selection,{...options,checks:false}).checks).toEqual([]);
  });
  it('keeps the chosen handoffs and their sources in route guides and removes stale connections',()=>{
    const route=topicNetwork(root.directory).routes('workflow.pipes').get('workflow.failover')??[];
    const ids=['workflow.pipes','workflow.usb','workflow.audio','workflow.failover'];
    expect(route.map(h=>h.to.id)).toEqual(ids.slice(1));
    const connections=new Map(route.map(({from,to,shared})=>[to.id,{from:from.id,component:shared.at(-1)?.id??''}]));
    const selection={title:'Read across topics',ids,connections};
    const options={notes:false,examples:false,checks:false,answers:false,language:'python' as const};
    const book=buildGuide(root,{},selection,options);
    const text=guideText(book);
    expect(book.sheets.map(sheet=>sheet.connection?.title)).toEqual([undefined,'WinUSB API','BthPort','Application']);
    for(const [i,hop] of route.entries()){
      const link=book.sheets[i+1]?.connection;
      const record=hop.shared.at(-1);
      if(!link||!record)throw Error('Missing connection');
      expect(link.from).toBe(hop.from.label);
      expect(link.refs.map(n=>book.sources[n-1]?.id)).toEqual(record.sourceIds);
      expect(text).toContain('Shared with '+link.from+' · '+link.title);
      expect(text).toContain(link.responsibility+' ['+link.refs.join(', ')+']');
    }
    const cut=buildGuide(root,{}, {...selection,ids:ids.slice(1)},options);
    expect(cut.sheets.map(s=>s.connection?.title)).toEqual([undefined,'BthPort','Application']);
    expect(guideText(cut)).not.toContain('Shared with '+route[0]?.from.label);
    connections.set('workflow.usb',{from:'workflow.pipes',component:'component.bluetooth'});
    connections.set('workflow.audio',{from:'workflow.audio',component:'component.bluetooth'});
    connections.set('workflow.failover',{from:'workflow.audio',component:'component.missing'});
    expect(guideText(buildGuide(root,{},selection,options))).not.toContain('Shared with ');
  });
  it('offers exactly four distinct trace choices, repeats missed links and credits only independent recall',()=>{
    for(const path of paths){
      const id=path.workflow.id;
      let exercise=startDrill(path);
      let state=reduce(root,start(root),{type:'topic',id,pane:'trace'});
      for(const [i,event] of path.events.slice(1).entries()){
        const card=traceCard(path,i,0);
        if(!card||card.target.id!==event.componentId||card.choices.length!==4||
          new Set([card.source,...card.choices].map(item=>item.shortTitle)).size!==5)throw Error('Invalid drill '+id);
        if(!card.choices.includes(card.target)||!card.event.sourceIds.length)throw Error('Missing answer or evidence '+id);
        if(i===0){
          const wrong=card.choices.find(choice=>choice!==card.target);
          if(!wrong)throw Error(id);
          exercise=guess(path,exercise,wrong.id);
          expect(advanceDrill(exercise)).toBe(exercise);
          expect(guess(path,exercise,wrong.id)).toBe(exercise);
          expect(guess(path,exercise,card.source.id)).toBe(exercise);
        }
        if(i===1)exercise={...exercise,clue:true};
        exercise=advanceDrill(guess(path,exercise,event.componentId));
      }
      expect(exercise.turn).toBe(path.events.length-1);
      expect(recalled(path,exercise.mastery)).toBe(false);
      expect(reduce(root,state,{type:'trace-goal',id,mastery:exercise.mastery})).toBe(state);
      exercise=retryDrill(exercise);
      expect(exercise.steps).toEqual([0,1]);
      for(const i of exercise.steps){
        const next=traceCard(path,i,1),previous=traceCard(path,i,0);
        if(!next||!previous||previous.choices.indexOf(previous.target)===next.choices.indexOf(next.target))throw Error('Unchanged retry '+id);
        exercise=advanceDrill(guess(path,exercise,next.target.id));
      }
      expect(recalled(path,exercise.mastery)).toBe(true);
      expect(retryDrill(exercise)).toBe(exercise);
      expect(reduce(root,state,{type:'trace-goal',id:'wrong',mastery:exercise.mastery})).toBe(state);
      state=reduce(root,state,{type:'trace-goal',id,mastery:exercise.mastery});
      expect(state.study.traceGoals).toEqual({[id]:true});
      expect(state.study.attempts).toEqual({});
      expect(restore(root,{...baseline,study:state.study})).toMatchObject({ok:true});
    }
    for(const invalid of [{'workflow.unknown':true},{'workflow.windows':'yes'},{'workflow.windows':false}]){
      expect(restore(root,{...baseline,study:{...baseline.study,traceGoals:invalid}})).toMatchObject({ok:false,error:'invalid'});
    }
  });
  it('opens a matching reading or prompt, retaining original case and context in excerpts',()=>{
    for(const [id,article] of Object.entries(data.articles)){
      const answer=search(root,article.question);
      if(answer.status!=='ready')throw Error(id);
      expect(answer.results[0]).toMatchObject({id:'workflow.'+id,kind:'article',category:'Articles',field:'Title'});
    }
    const answer=search(root,'a reader with room for two bytes');
    expect(answer).toMatchObject({results:expect.arrayContaining([expect.objectContaining({id:'workflow.pipe-messages',field:'Reading'})])});
    const result=search(root,'room for three bytes');
    expect(result).toMatchObject({results:expect.arrayContaining([expect.objectContaining({field:'Explanation'})])});
    expect(excerpt('A'.repeat(150)+'A minor version'+'C'.repeat(150),'MINOR VERSION')).toMatchObject({
      before:expect.stringMatching(/^…A+ $/),match:'minor version',after:expect.stringMatching(/^C+…$/),
    });
  });
  it('produces the same complete directory when compilation pauses between batches',async()=>{
    let pauses=0;
    const pause=async()=>{pauses++;};
    const loaded=await prepareAtlas(manifest,data,catalogIdentity.digest,pause);
    expect(pauses).toBeGreaterThan(6);
    expect([...loaded.directory.index.keys()]).toEqual([...root.directory.index.keys()]);
    expect(loaded.directory.searchIndex).toEqual(root.directory.searchIndex);
    expect(loaded.directory.members).toEqual(root.directory.members);
    // The first query can arrive while only a fraction of the table is indexed.
    let batches=0;
    await prepareSearch(loaded,async()=>{
      if(++batches===3)expect(search(loaded,'ＮＴＤＬＬ.DLL')).toEqual(search(root,'ntdll.dll'));
    });
    expect(batches).toBe(3);
    await prepareSearch(loaded,()=>{throw Error('Rebuilt a completed search index');});
    for(const query of ['C++','/', 'win32 API','ReadFile','print data','a0', '90', '64-bit', 'µs']){
      expect(search(loaded,query)).toEqual(search(root,query));
    }
    await expect(prepareAtlas(manifest,{...data,articles:{}},catalogIdentity.digest,pause)).rejects.toThrow();
  });
  it('previews exact one-field edits and repairs only a lone literal in every projection',()=>{
    for(const path of paths)for(const example of path.records.languageExamples){
      const {language}=example;
      const lab=path.chapter?.lab;
      const text=path.examples[example.id]?.replaceAll('\n','\r\n')+'\r\n';
      const {fields}=inputPlan(lab,language,text);
      const calc=lab?.calculation;
      expect(fields.length).toBe(!lab?3:calc&&'factor'in calc?2:1);
      for(const field of fields){
        const {start,end}=field.range;
        const left=text.slice(0,start),right=text.slice(end);
        expect(left+field.original+right).toBe(text);
        for(const {value} of field.choices){
          const result=proposeEdit(lab,language,text,field,value);
          expect(result?.draft).toBe(left+value+right);
          expect(result?.range.start).toBe(start);
          expect(result?.range.end).toBe(start+value.length);
        }
        for(const bad of ['',' ','0\n',field.original+' ',field.original+'()','extra();','\u200b']){
          expect(proposeEdit(lab,language,text,field,bad)).toBeUndefined();
        }
        const typo=left+(field.id==='path'?'"C:/Atlas/NUL.txt"':'invalidInput')+right;
        const plan=inputPlan(lab,language,typo);
        expect(plan.diagnostic).toBeDefined();
        const [fix]=plan.fields;
        if(!fix)throw new Error('No repair for '+example.id+' '+field.id);
        expect(fix.range.start).toBe(start);
        expect(proposeEdit(lab,language,typo,fix,fix.suggested)?.draft).toBe(left+fix.suggested+right);
        expect(inputPlan(lab,language,typo+'extra()').fields).toEqual([]);
        expect(inputPlan(lab,language,left+'another()'+right).fields).toEqual([]);
      }
    }
  });
  it('previews removal of extra horizontal spacing only after checking the complete lesson',()=>{
    for(const path of paths){
      const lab=path.chapter?.lab;
      if(!lab)continue;
      for(const language of labLanguages){
        const original=renderLab(lab,language,lab.options.at(-1)?.value??'').replaceAll('\n','\r\n');
        const {fields}=inputPlan(lab,language,original);
        expect(fields.length).toBeGreaterThan(0);
        for(const field of fields){
          const {start,end}=field.range;
          const left=original.slice(0,start),right=original.slice(end);
          const extra=' \t'+field.original+'  ';
          const draft=left+extra+right;
          expect(readLab(lab,language,draft).ok).toBe(false);
          const plan=inputPlan(lab,language,draft);
          const [fix]=plan.fields;
          if(!fix)throw new Error('No spacing repair for '+path.workflow.id+' '+language+' '+field.id);
          expect(plan.diagnostic).toBeDefined();
          expect(fix.original).toBe(extra);
          expect(fix.suggested).toBe(field.original);
          expect(proposeEdit(lab,language,draft,fix,fix.suggested)?.draft).toBe(original);
        }
      }
    }
    const lab=atlasFor(root,'workflow.windows').chapter?.lab;
    if(!lab)throw new Error('Missing read example');
    for(const value of ['9 7',' 97\n',' 97 ()','\t097 ',' 97 + 1','    513','\u00a097']){
      expect(inputPlan(lab,'python',renderLab(lab,'python',value)).fields).toEqual([]);
    }
  });
  it('rejects ambiguous damage and retains the other value of a two-number edit',()=>{
    const lab=atlasFor(root,'workflow.taskbar').chapter?.lab;
    if(!lab)throw new Error('missing taskbar');
    for(const language of labLanguages){
      for(const value of ['','-2','1.1','012','999999999']){
        const draft=renderLab(lab,language,'11',value);
        const [edit]=inputPlan(lab,language,draft).fields;
        if(!edit)throw new Error('missing edit '+language+' '+value);
        expect(edit.id).toBe('factor');
        expect(proposeEdit(lab,language,draft,edit,'89')?.draft).toBe(renderLab(lab,language,'11','89'));
        expect(inputPlan(lab,language,renderLab(lab,language,'400',value)).fields).toEqual([]);
      }
    }
  });
  it('takes each live tour from component to check without erasing a draft, granting credit or persisting an input',()=>{
    for(const path of paths){
      let state=start(path);
      const session=startTour(path,state);
      const lang=path.example(state.study.context.exampleId).language;
      const lab=path.chapter?.lab;
      for(const stage of stages){
        const tour={...session,stage};
        for(const action of tourView(path,tour))state=reduce(root,state,action);
        expect(tourTask(path,state,tour).done).toBe(false);
        if(stage==='Map')state=reduce(root,state,{type:'select',id:tour.anchor});
        if(stage==='Sources')state=reduce(root,state,{type:'tab',tab:'Sources'});
        if(stage==='Trace')state=reduce(root,state,{type:'step',index:tour.startStep+1});
        if(stage==='Code'){
          const text=lab?withInput(lab,lang,state.draft,tour.target):withSharing(lang,state.draft,tour.target==='none'?'none':'read');
          if(!text || text===state.draft)throw new Error('Unusable target for '+tour.topic);
          state=reduce(root,state,{type:'edit',text});
          expect(tourTask(path,state,tour).control).toBe('Find Simulate');
          state=reduce(root,state,{type:'simulate',validateOnly:false});
          expect(tourTask(path,state,tour).feedback).not.toContain('undefined');
        }
        if(stage==='Check'){
          expect(state.study.attempts).toEqual({});
          expect(state.study.practice).toBeUndefined();
          state=reduce(root,state,{type:'answer',index:path.lesson(tour.lesson).check.answer});
        }
        expect(tourTask(path,state,tour).done).toBe(true);
      }
      const previous=state.draft;
      const end=reduce(root,state,{type:'history',context:session.origin});
      expect(end.draft).toBe(previous);
      expect(end.study.context).toMatchObject(session.origin);
      expect(end.study.attempts[session.lesson]?.demonstrated).toBe(true);
      expect(JSON.stringify(end.study)).not.toContain(JSON.stringify(previous));
      const invalid=reduce(root,end,{type:'edit',text:'Unfinished'});
      expect(tourTask(path,invalid,{...session,stage:'Code'}).control).toBe('Find editor');
    }
  });
  it('indexes each term with the subject of its claim and saves only its stable anchor',()=>{
    const terms=referenceEntries(root,'Terms');
    const ids=paths.flatMap(path=>path.records.glossaryTerms.map(term=>term.id));
    expect(terms.map(entry=>entry.id).sort()).toEqual([...ids].sort());
    for(const term of terms){
      const path=atlasFor(root,term.topics[0]??'');
      const record=path.get(term.id);
      expect(record.kind).toBe('glossary-term');
      expect(path.componentOf(record)).toBe(term.subject);
      expect(path.indexed.get(term.subject??'')?.kind).toBe('component');
      const note=reduce(root,start(path),{type:'artifact',id:term.id,note:'Definition reminder'});
      const item={bookmark:false,note:'Definition reminder',fallback:term.subject};
      expect(note.study.artifacts[term.id]).toEqual(item);
      expect(restore(root,{...baseline,study:note.study})).toMatchObject({ok:true,migrated:false});
    }
    const result=findEntries(terms,'PMDL virtual buffer','','M');
    expect(result.matches.map(row=>row.subject)).toEqual(['component.mdl']);
    expect(result.matches[0].topics).toContain('workflow.io-buffers');
    expect(findEntries(terms,'PMDL virtual buffer','','P').matches).toEqual([]);
    expect(findEntries(terms,'Byte_offset','','').matches.some(row=>row.subject==='component.page-offset')).toBe(true);
    expect(findEntries(terms,'soft fault','','S').matches.some(row=>row.subject==='component.page-fault')).toBe(true);
  });
  it('derives the first maps from the same checked chapters as the entire index',()=>{
    const subset=openingCatalog(data);
    expect(subset).toEqual(opening);
    const expected='sha256:'+createHash('sha256').update(stableSerialize(subset)).digest('hex');
    expect(catalogIdentity.openingDigest).toBe(expected);
    const first=createAtlas(manifest,subset,expected);
    for(const id of ['workflow.windows','workflow.file-open']){
      const left=atlasFor(first,id),right=atlasFor(root,id);
      expect(left.events).toEqual(right.events);
      expect(left.nodes.map(n=>n.id)).toEqual(right.nodes.map(n=>n.id));
      expect(left.records.relationships).toEqual(right.records.relationships);
      for(const node of left.nodes){
        const {order:_,...reference}=right.node(node.id);
        expect(node).toMatchObject(reference);
      }
    }
  });
  it('uses the shortest sequence of published maps through real shared components for every topic pair',()=>{
    const net=topicNetwork(root.directory);
    const keys=paths.map(item=>item.workflow.id);
    const byTopic=paths.map(p=>new Set(p.nodes.map(n=>n.id)));
    const costs=byTopic.map((from,i)=>byTopic.map((to,j)=>
      i===j?0:Array.from(to).some(id=>from.has(id))?1:Infinity));
    // Independent all-pairs shortest paths across the manifest and the catalog.
    for(const via of costs)for(const row of costs){
      const offset=row[costs.indexOf(via)]??Infinity;
      if(!Number.isFinite(offset))continue;
      via.forEach((length,j)=>{row[j]=Math.min(row[j]??Infinity,offset+length);});
    }
    let checked=0;
    for(const [i,from] of keys.entries()){
      const {dots}=topicRing(net.sorted,from);
      expect(dots.map(dot=>dot.id).sort()).toEqual(keys.filter(k=>k!==from).sort());
      const point=(id:string)=>dots.find(dot=>dot.id===id)?.angle;
      const routes=net.routes(from);
      for(const [j,to] of keys.entries()){
        const path=routes.get(to);
        if(!path||path.length!==costs[i]?.[j])throw new Error('Incomplete route from '+from+' to '+to);
        if(path.length>1){
          const markers=stopMarkers(path,point);
          if(markers.length!==path.length)throw new Error('Overlapping stops from '+from+' to '+to);
          for(const [index,marker] of markers.entries()){
            if(marker.targetAngle!==point(marker.id))throw new Error('Detached marker for '+marker.id);
            for(const prior of markers.slice(0,index)){
              const distance=Math.hypot(prior.radius*Math.cos(prior.angle)-marker.radius*Math.cos(marker.angle),
                prior.radius*Math.sin(prior.angle)-marker.radius*Math.sin(marker.angle));
              if(distance<23.9)throw new Error('Overlapping marker pair on '+from+' to '+to);
            }
          }
        }
        let stop=from;
        for(const hop of path){
          const left=byTopic[keys.indexOf(hop.from.id)];
          const right=byTopic[keys.indexOf(hop.to.id)];
          const common=Array.from(left??[]).filter(id=>right?.has(id));
          if(stop!==hop.from.id||!common.length||common.length!==hop.shared.length||
            hop.shared.some(c=>!common.includes(c.id)))throw new Error('Invalid transition from '+stop);
          stop=hop.to.id;
        }
        if(stop!==to)throw new Error('Wrong destination '+stop);
        checked++;
      }
    }
    expect(net.routes('unknown').size).toBe(0);
    expect(checked).toBe(paths.length**2);
  });
  it('compares every published example in its original language and retains recognized edits',()=>{
    let checked=0;
    for(const path of paths)for(const example of path.records.languageExamples){
      const text=path.examples[example.id];
      if(!text)throw new Error('Missing '+example.id);
      const base=trial(path,example,text);
      if(!base)throw new Error('Cannot compare '+example.id);
      const other=comparisonInput(path,base);
      expect(other).not.toBe(base.value);
      for(const {value} of choices(path)){
        const second=trial(path,example,text,value);
        if(!second)throw new Error(example.id+' · '+value);
        const {start,end}=base.reading.input.range;
        expect(second.text).toBe(text.slice(0,start)+second.reading.input.code+text.slice(end));
        expect(path.node(second.focus).id).toBe(second.focus);
        expect(second.value).toBe(value);
        expect(differences(base,second)==='Both inputs match.').toBe(base.value===value);
        const option=path.chapter?.lab.options.find(item=>item.value===value);
        if(option)expect([second.status,second.output]).toEqual([option.status,option.output]);
      }
      expect(trial(path,example,text,'unsupported input')).toBeUndefined();
      expect(trial(path,example,text+'?',other)).toBeUndefined();
      checked++;
    }
    expect(checked).toBe(paths.length*5);
  });
  it('keeps a custom file name, and refuses an edit above the fragment size cap',()=>{
    const ex=file.records.languageExamples.find(x=>x.language==='c');
    if(!ex||!file.examples[ex.id])throw new Error('No example');
    const text=file.examples[ex.id]?.replace(/C:\/Atlas\/[A-Za-z0-9_-]+\.txt/,'C:/Atlas/other.txt')??'';
    const exclusive=trial(file,ex,text,'none');
    if(!exclusive)throw new Error('Expected a valid edit');
    expect(exclusive.text).toContain('C:/Atlas/other.txt');
    expect(exclusive.output).toContain('blocked');
    expect(trial(file,ex,exclusive.text,'read')?.output).toContain('allowed');
    const padded=' '.repeat(16384-exclusive.text.length)+exclusive.text;
    expect(trial(file,ex,padded)?.output).toContain('blocked');
    expect(trial(file,ex,padded,'read')).toBeUndefined();
  });
  it('links every parameter and return value without serializing a draft',()=>{
    const apis=referenceEntries(root,'APIs');
    for(const path of paths){
      const id=path.workflow.id;
      const signature=callGuide(path);
      if(!signature)throw Error('Missing call guide '+id);
      expect(parseHash(root,'#/api/'+id)).toMatchObject({ok:true,value:{selectedId:path.labAnchor}});
      const fromTopic=reduce(root,start(root),{type:'topic',id});
      expect(reduce(root,fromTopic,{type:'navigate',route:'api'}).study.context).toMatchObject({
        selectedId:path.labAnchor,graphId:path.labAnchor,pane:'architecture',route:'api',
      });
      let state=reduce(root,start(root),{type:'topic',route:'api',id,selectedId:path.labAnchor,pane:'architecture'});
      state=reduce(root,state,{type:'edit',text:'private edit'});
      for(let i=0;i<=signature.args.length;i++){
        state=reduce(root,state,{type:'api-part',index:i});
        const param=signature.args[i-1];
        if(param){
          const query=path.call+' '+param.name;
          expect(findEntries(apis,query,'','').matches.map(row=>row.id)).toContain(id);
          expect(matchedPart(root,id,query)).toBe(i);
        }
        const link=hashFor(root,state.study.context);
        expect(link).not.toContain('private');
        const route=parseHash(root,link);
        expect(route).toMatchObject({ok:true,value:{route:'api',selectedId:path.labAnchor}});
        if(!route.ok||!link)throw Error(id);
        expect(route.value.apiPart??0).toBe(i);
        const moved=reduce(root,state,{type:'location',route});
        expect(moved.draft).toBe('private edit');
        expect(moved.study.context.apiPart??0).toBe(i);
      }
      expect(restore(root,{...baseline,study:state.study})).toMatchObject({ok:true});
      const invalid=signature.args.length+1;
      expect(reduce(root,state,{type:'api-part',index:invalid})).toBe(state);
      expect(parseHash(root,'#/api/'+id+'?part='+invalid)).toMatchObject({ok:false});
      expect(restore(root,{...baseline,study:{...state.study,context:{...state.study.context,apiPart:invalid}}})).toMatchObject({ok:false});
      const map=reduce(root,state,{type:'navigate',route:'explore'});
      expect(map.study.context.apiPart).toBeUndefined();
    }
    for(const bad of ['#/explore/workflow.windows?part=1','#/api/workflow.windows?part=1&part=2',
      '#/api/workflow.windows?part=01','#/api/workflow.windows?part=0','#/api/workflow.windows?part=-1']){
      expect(parseHash(root,bad)).toMatchObject({ok:false});
    }
  });
  it('provides one indexed article and one editable example set per topic',()=>{
    const articles=referenceEntries(root,'Articles');
    const apis=referenceEntries(root,'APIs');
    expect(articles).toHaveLength(paths.length);
    expect(apis).toHaveLength(paths.length);
    expect(apis.filter(entry=>entry.helper).map(entry=>entry.id).sort()).toEqual([
      'workflow.containers','workflow.directory','workflow.policy','workflow.security','workflow.virtual-switch',
      'workflow.wsl-mounts','workflow.wsl-settings',
    ]);
    expect(catalogIdentity.articles).toBe(articles.length);
    for (const path of paths){
      const id=path.workflow.id;
      const item=reading(path);
      if(!item)throw new Error('Missing article '+id);
      expect(item.compare).not.toBe(id.slice(9));
      expect(reading(root,'workflow.'+item.compare)).toBeDefined();
      const found=findEntries(articles,item.question,'','').matches;
      expect(found.map(row=>row.id)).toContain(id);
      expect(findEntries(apis,path.call,'','').matches.map(row=>row.id)).toContain(id);
      const result=search(root,item.question);
      expect(result.status==='ready'&&result.results.map(row=>row.id)).toContain(id);
      const ctx={...initialStudy(path).context,route:'article' as const};
      for (const event of path.events) {
        const link=hashFor(root,{...ctx,selectedId:event.componentId,traceId:event.id});
        const route=parseHash(root,link);
        expect(route).toMatchObject({ok:true,value:{route:'article',selectedId:event.componentId,traceId:event.id}});
        expect(reduce(root,start(root),{type:'location',route}).study.context.pane).toBe('architecture');
      }
      let state=reduce(root,start(root),{type:'topic',route:'article',id});
      state=reduce(root,state,{type:'artifact',id,toggle:true,note:item.question});
      const restoreResult=restore(root,{...baseline,study:state.study});
      expect(restoreResult).toMatchObject({ok:true,migrated:false,value:{study:state.study}});
    }
  });
  it('lets every component be found under its name, aliases, layer and first letter',()=>{
    const rows=referenceEntries(root,'Components');
    expect(rows.length).toBe(catalogIdentity.counts.component);
    const initials=findEntries(rows,'','','').initials;
    expect(initials.flatMap(letter=>findEntries(rows,'','',letter).matches)).toHaveLength(rows.length);
    for(const row of rows) {
      expect(row.topics.length).toBeGreaterThan(0);
      expect(new Set(row.topics)).toEqual(new Set(root.directory.members.get(row.id)));
      for(const topic of row.topics){
        const path=atlasFor(root,topic);
        expect(path.indexed.get(row.id)?.kind).toBe('component');
        if(topic===root.workflow.id)expect(row.topics[0]).toBe(topic);
      }
      for(const name of [row.heading,...root.node(row.id).aliases]){
        expect(findEntries(rows,name,row.group,row.initial).matches).toContain(row);
      }
    }
    expect(findEntries(rows,'  nTdLl    api ','','N').matches.map(row=>row.id)).toContain('component.ntdll');
    expect(findEntries(rows,'','hardware','').matches.every(row=>row.category==='hardware')).toBe(true);
    expect(findEntries(rows,'unknown name','','').matches).toHaveLength(0);
  });
  it('rejects absent, self-referential, invalid and duplicate articles',()=>{
    const first=data.articles.windows;
    if(!first)throw new Error('Missing article');
    const others={...data.articles};
    delete others.windows;
    for(const articles of [others,{...others,windows:{...first,compare:'windows'}},
      {...others,windows:{...first,compare:'retired'}},{...data.articles,native:first},{...others,unmapped:first}]){
      expect(()=>createDirectory(manifest,{...data,articles})).toThrow(/article/i);
    }
  });
});

describe('Windows directory',()=>{
  it('matches the independently hashed catalog, publication report and reference coverage',()=>{
    const actual='sha256:'+createHash('sha256').update(stableSerialize(data)).digest('hex');
    expect(catalogIdentity.digest).toBe(actual);
    expect(catalogIdentity.version).toBe(data.version);
    const {index,members,searchIndex}=root.directory;
    expect(paths.length).toBeGreaterThanOrEqual(100);
    expect(catalogIdentity.paths.map(p=>p.id)).toEqual(paths.map(a=>a.workflow.id));
    expect(new Set(searchIndex.map(row=>row.id))).toEqual(new Set(index.keys()));
    expect(searchIndex.length).toBe(index.size);
    // All shared components, including the narrower file-open slice, must
    // support keywords from the merged alias set as well as the main title.
    for(const row of searchIndex){
      const canonical=index.get(row.id);
      if(canonical?.kind!=='component')continue;
      const terms=[canonical.title,...canonical.aliases].join(' ').normalize('NFKC').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
      for(const term of terms)if(!row.tokens.includes(term))throw Error(row.id+' missing '+term);
    }
    const refs=new Set<string>();
    for(const [id,record] of index) {
      expect(members.get(id)?.length).toBeGreaterThan(0);
      if(record.kind==='source') {
        expect(record.url).toMatch(/^https:\/\/learn\.microsoft\.com\//);
        refs.add(id);
      } else {
        expect(record.sourceIds.length).toBeGreaterThan(0);
        for(const source of record.sourceIds)expect(index.get(source)?.kind).toBe('source');
      }
    }
    expect(catalogIdentity.coverage).toEqual({sourced:index.size-refs.size,expected:index.size-refs.size});
  });
  it('round-trips each entity in every local path and preserves a shared component identity',()=>{
    for(const path of paths) {
      const {context}=initialStudy(path);
      for(const item of path.indexed.values()) {
        expect(root.directory.members.get(item.id)).toContain(path.workflow.id);
        const link=hashFor(root,{...context,selectedId:item.id,projection:'matrix',tab:'Sources'});
        expect(parseHash(root,link)).toMatchObject({ok:true,value:{selectedId:item.id,traceId:context.traceId,projection:'matrix',tab:'Sources'}});
        expect(link).not.toMatch(/notes|private-word|answer=|code=|draft=|language=/);
      }
      expect(path.records.languageExamples).toHaveLength(5);
      for(const node of path.nodes) {
        const graph=project(path,{...context,projection:'graph',graphId:node.id,selectedId:node.id});
        expect(graph.hidden).toBe(false);
        expect(graph.nodes.length).toBeLessThanOrEqual(20);
        expect(graph.edges.length).toBeLessThanOrEqual(30);
        expect(graph.nodes.length).toBeGreaterThan(1);
      }
    }
    expect(parseHash(root,'#/explore/trace.windows.application?workflow=workflow.file-open').ok).toBe(false);
    expect(parseHash(root,'#/file-open')).toMatchObject({ok:true,value:{selectedId:file.startNode}});
  });
  it('reserves independent graph targets for every published neighborhood at compact and wide sizes',()=>{
    for(const path of paths){
      const {context}=initialStudy(path);
      for(const node of path.nodes){
        const graph=project(path,{...context,projection:'graph',graphId:node.id,selectedId:node.id});
        for (const [w,h] of [[580,128],[690,220],[957,468],[1250,628]] as const){
          const view=graphLayout(graph.nodes,graph.edges,node.id,w,h);
          const targets=[
            ...[...view.positions].map(([id,p])=>({id,x:p.x,y:p.y,w:view.nodeWidth,h:64})),
            ...[...view.direct,...view.bridges].map(([id,p])=>({id,x:p.x-37,y:p.y-22,w:74,h:44})),
          ];
          expect(targets.length).toBe(graph.nodes.length+graph.edges.length);
          for(const [i,t] of targets.entries()){
            if(t.x<0 || t.y<0 || t.x+t.w>view.width || t.y+t.h>view.height)throw Error('Outside graph '+t.id);
            for(const b of targets.slice(i+1)){
              if(t.x<b.x+b.w && t.x+t.w>b.x && t.y<b.y+b.h && t.y+t.h>b.y)throw Error('Overlap near '+node.id+' · '+t.id+' · '+b.id);
            }
          }
        }
      }
    }
  });
  it('keeps common Windows names near their components even among file and code matches',()=>{
    const names=[
      ['kernel','kernel'],['DCOM','dcom'],['AD DS','adds'],
      ['APC','apc'],['DNS','dns'],['Winsock','winsock'],
      ['Terminal','terminal'],['SID','id-sid'],['ETW','etw'],
      ['WPF','wpf'],['Hyper V','hypervisor'],['RDS','remote-services'],
      ['RPCSS','rpcss'],['Driver','driver-code'],['system32','bc-sys32'],
      ['Registry keys','regkey'],['NTSTATUS','nt-code'],['AppX','appx-package'],
      ['AppData','appdata'],['%SystemRoot%','system-root'],['Process handle','open-viewer'],
      ['PowerShell','powershell'],['File permissions','file-permissions'],['OpenProcess','open-viewer'],
      ['SMB','smb'],['Command Prompt','cmd'],['Task Manager','task-manager'],
      ['Win32','win32'],['MFC','mfc'],['Active Directory','adds'],
      ['Windows SDK','system-sdk'],['Windows App SDK','windows-sdk'],['NTFS','ntfs'],
      ['WinRT','winrt'],['IIS','server-iis'],['Event log','eventlog'],
      ['C++/WinRT','projection'],['ABI','winrt-abi'],['Kernel mode drivers','driver-code'],
      ['FAT','fat-family'],['Windows Services','service-code'],['WinDbg','windbg'],
      ['Winlogon','id-logon'],['TLB','translation-cache'],['ALPC','alpc'],
      ['WMI','wmi-core'],['Windows Server','windows-server'],['Windows Update','orchestrator'],
      ['COM+','com-plus'],
    ] as const;
    for(const [query,key] of names){
      const answer=search(root,query);
      if(answer.status!=='ready')throw Error(query);
      const first=answer.results.find(row=>row.kind==='component');
      expect(first?.id,query).toBe('component.'+key);
      // Three glossary definitions of NTSTATUS have exact title matches.
      expect(answer.results.slice(0,query==='NTSTATUS'?4:3),query).toContain(first);
    }
  });
  it('keeps programming punctuation, word order and language-specific palette destinations',()=>{
    for(const [input,lang,label]of [
      ['C++','c','C/C++'],['C','c','C/C++'],['ＣＰＰ','c','C/C++'],['C#','csharp','C#'],['c sharp','csharp','C#'],
      ['csharp','csharp','C#'],['rust','rust','Rust'],['PowerShell','powershell','PowerShell'],['Python','python','Python'],
    ] as const){
      const standalone=search(root,input);
      if(standalone.status!=='ready')throw Error(input);
      const examples=standalone.results.filter(item=>item.kind==='language-example');
      expect(examples).toHaveLength(paths.length);
      expect(examples.every(row=>row.title===label)).toBe(true);
      if(lang==='c'||lang==='csharp'){
        const key=input.normalize('NFKC').toLowerCase();
        for(const item of standalone.results.filter(x=>x.kind!=='language-example')){
          expect([item.title,item.alias,item.detail].some(part=>part?.toLowerCase().includes(key)),item.id).toBe(true);
        }
      }
      for(const phrase of [input+' ReadFile','ReadFile in '+input,input+' example of ReadFile','ReadFile '+input]){
        const answer=search(root,phrase);
        if(answer.status!=='ready')throw Error(phrase);
        expect(answer.results[0],phrase).toMatchObject({kind:'language-example',id:'example.windows.'+lang});
        expect(answer.results.some(r=>r.kind==='language-example'&&r.title!==label)).toBe(false);
        expect(answer.results).toContainEqual(expect.objectContaining({kind:'program',id:'workflow.windows',
          palette:expect.objectContaining({language:lang,operation:expect.objectContaining({op:'read'})})}));
      }
      const helper=search(root,'GetProcessId in '+input);
      if(helper.status!=='ready')throw Error(input);
      expect(helper.results[0]).toMatchObject({kind:'program',id:'workflow.process-handles',
        palette:{language:lang,operation:{name:'GetProcessId',op:'readViewerPid'}}});
    }
    for(const [query,id]of [['C runtime','ex-crt'],['C++/WinRT','projection'],['PowerShell 7','powershell']] as const){
      const answer=search(root,query);
      if(answer.status!=='ready')throw Error(query);
      expect(answer.results[0]).toMatchObject({kind:'component',id:'component.'+id});
    }
  });
  it('finds every lab by API and by language, including two contracts using the same call',()=>{
    for(const path of paths) {
      const found=search(root,path.call);
      expect(found).toMatchObject({status:'ready'});
      if(found.status!=='ready')throw Error(path.call);
      expect(found.results[0]?.lab).toBe(true);
      expect(found.results.filter(r=>r.lab).map(r=>r.id)).toContain(path.workflow.id);
      for(const entry of path.records.languageExamples) {
        const result=search(root,path.call+' '+entry.title);
        if(result.status!=='ready')throw Error(entry.id);
        expect(result.results.map(r=>r.id)).toContain(entry.id);
      }
    }
    expect(search(root,'getsysteminfo')).toMatchObject({results:expect.arrayContaining([
      expect.objectContaining({id:'workflow.win32',lab:true}),expect.objectContaining({id:'workflow.hyperv',lab:true}),
    ])});
  });
  it('refuses duplicate names, malformed steps, missing references, templates and incorrect map placement',()=>{
    function invalid(edit:(input:WindowsCatalog)=>void, message:RegExp) {
      const input=structuredClone(data);edit(input);
      expect(()=>createDirectory(manifest,input)).toThrow(message);
    }
    function required<T>(item:T|undefined){
      if(item===undefined)throw new Error('The fixture lacks a required record');
      return item;
    }
    const first=(input:WindowsCatalog)=>required(input.chapters[0]);
    const second=(input:WindowsCatalog)=>required(input.chapters[1]);
    invalid(input=>input.entries.push(required(input.entries[0])),/Duplicate component/);
    invalid(input=>{input.sources.duplicate=required(input.sources.mode);},/Duplicate reference/);
    invalid(input=>{second(input).label='File open';},/Duplicate topic/);
    invalid(input=>{required(first(input).steps[0]).to='other';},/Discontinuous/);
    invalid(input=>{required(first(input).steps[0]).sources=['nowhere'];},/Missing source/);
    invalid(input=>{first(input).lab.templates.python='unrecognized example';},/Template needs/);
    invalid(input=>{required(second(input).lab.options[0]).focus='nowhere';},/Unknown result focus/);
    invalid(input=>{required(first(input).lab.options[0]).output='123 bytes read';},/Worked result disagrees/);
    invalid(input=>{required(first(input).lab.options[0]).status='Could not read';},/Worked result disagrees/);
    invalid(input=>{input.overview.reverse();},/Unexpected layer/);
    invalid(input=>{const row=required(input.overview[0]);row[0]=required(row[1]);},/Duplicate overview/);
    invalid(input=>{input.entries.push({...required(input.entries[0]),id:'unused-component'});},/Record has no path/);
  });
});

describe('Chapter maps',()=>{
  it('reveals off-sequence links from search, direct navigation, filters and the selection banner',()=>{
    for(const path of paths){
      if(!path.hasSequence)continue;
      const {context}=initialStudy(path);
      const outside=path.records.relationships.filter(r=>!r.projections.includes('trace'));
      if(!outside.length)continue;
      const filtered=reduce(root,start(path),{type:'filters',filters:{participation:'outside-trace'}});
      const view=project(path,filtered.study.context);
      expect(filtered.study.context.projection).toBe('layer');
      expect(view.edges).toEqual(outside);
      const ids=new Set(outside.flatMap(edge=>[edge.fromId,edge.toId]));
      for(const id of ids)expect(view.nodes.some(n=>n.id===id)).toBe(true);
      for(const id of view.contextOnly)expect(path.events.some(e=>e.componentId===id)).toBe(true);
      for(const edge of outside){
        const direct=parseHash(root,'#/explore/'+edge.id);
        expect(direct).toMatchObject({ok:true,value:{selectedId:edge.id,projection:'layer'}});
        const topic=reduce(root,start(root),{type:'topic',id:path.workflow.id,selectedId:edge.id});
        expect(project(path,topic.study.context).hidden).toBe(false);
        const inspected=reduce(root,start(path),{type:'select',id:edge.id});
        expect(inspected.study.context.projection).toBe('layer');
        const hidden=reduce(root,inspected,{type:'view',projection:'sequence'});
        expect(project(path,hidden.study.context).hidden).toBe(true);
        const revealed=reduce(root,hidden,{type:'reveal',id:edge.fromId});
        expect(project(path,revealed.study.context).hidden).toBe(false);
      }
      const teaching=project(path,{...context,projection:'layer',filters:{trust:'pedagogical'}});
      expect(teaching.edges).toEqual(path.records.relationships);
      expect(teaching.nodes).toHaveLength(path.nodes.length);
      expect(teaching.contextOnly.size).toBe(teaching.nodes.length);
      const contracts=project(path,{...context,projection:'layer',filters:{trust:'documented'}});
      expect(contracts.nodes).toHaveLength(path.nodes.length);
      expect(contracts.edges).toHaveLength(0);
      expect(contracts.contextOnly.size).toBe(0);
    }
  });
  it('keeps every sequence arrow on its wire with a separate 44 px target across row breakpoints',()=>{
    for(const path of paths){
      if(!path.hasSequence)continue;
      for(const [width,tall] of [[294,480],[465,330],[466,246],[605,375],[606,120],[627,208],[730,245],[900,322],[1420,690],[2800,1440]] as const){
        const figure=sequenceFigure(path,width,tall);
        const targets=[...figure.boxes.values()];
        for(const [id,wire] of figure.links){
          const edge=path.edge(id);
          const a=figure.boxes.get(edge.fromId),b=figure.boxes.get(edge.toId);
          if(!a||!b)throw Error('Missing end of '+id);
          const x=(a.x+a.width/2+b.x+b.width/2)/2,y=(a.y+a.height/2+b.y+b.height/2)/2;
          if(targets.some(t=>x+22>t.x&&x-22<t.x+t.width&&y+22>t.y&&y-22<t.y+t.height)){
            throw Error('Overlapping target for '+id+' at '+width);
          }
          targets.push({x:x-22,y:y-22,width:44,height:44});
          const points=wire.slice(1).split(' L').map(p=>p.split(',').map(Number) as [number,number]);
          const first=points[0],last=points.at(-1);
          const straight=points.every(([u])=>Math.abs(x-u)<.5)||points.every(([,v])=>Math.abs(y-v)<.5);
          if(!first||!last||!straight||Math.abs((first[0]+last[0])/2-x)>.5||Math.abs((first[1]+last[1])/2-y)>.5){
            throw Error('Arrow off wire '+id+' at '+width);
          }
        }
      }
    }
  });
  it('can hide links on any layer map without losing nodes or bypassing a filter',()=>{
    let inspected=0;
    for(const atlas of paths){
      const context={projection:'layer',graphId:atlas.startNode,expanded:false,filters:{},
        traceId:atlas.events[0]?.id??'',selectedId:atlas.startNode} as const;
      const all=project(atlas,context);
      const original=[...all.edges];
      const expected=all.edges.filter(edge=>atlas.events.some(event=>event.relationshipId===edge.id));
      const trace=layerLinks(atlas,all,'path',context.selectedId,context.traceId);
      expect(trace.nodes).toBe(all.nodes);
      expect(trace.edges).toEqual(expected);
      expect(layerLinks(atlas,all,'all',context.selectedId,context.traceId)).toBe(all);
      for(const [i,event] of atlas.events.entries()){
        const adjacent=layerLinks(atlas,all,'step',context.selectedId,event.id);
        expect(adjacent.edges).toEqual(all.edges.filter(edge=>edge.id===event.relationshipId||edge.id===atlas.events[i-1]?.relationshipId));
      }
      for(const node of all.nodes){
        const links=layerLinks(atlas,all,'selection',node.id,context.traceId);
        expect(links.edges).toEqual(all.edges.filter(e=>e.fromId===node.id||e.toId===node.id));
        expect(links.nodes).toBe(all.nodes);
      }
      const filtered=project(atlas,{...context,filters:{participation:'outside-trace'}});
      for(const edge of all.edges){
        const only=layerLinks(atlas,all,'selection',edge.id,context.traceId);
        expect(only.edges).toEqual([edge]);
        const subset=layerLinks(atlas,filtered,'selection',edge.id,context.traceId);
        expect(subset.edges).toEqual(filtered.edges.filter(e=>e.id===edge.id));
        if(edge.projections.includes('trace'))expect(subset.hidden).toBe(true);
        inspected++;
      }
      expect(all.edges).toEqual(original);
    }
    expect(inspected).toBe(3641);
  });
  it('keeps every overview path outside component interiors with the same endpoints after rounding',()=>{
    for(const width of [600,625,684,780,875,970,971,990,1199,1200,1360,1481,1990]){
      for(const height of [312,320,354,410,412,455,565,630,740,960,1410]){
        const figure=overviewFigure(root,width,height);
        expect(figure.links.size).toBe(root.records.relationships.length);
        const ports=new Set<string>();
        for(const path of figure.links.values()){
          const points=path.slice(1).split(' L');
          for(const port of [points[0],points.at(-1)]){
            if(!port||ports.has(port))throw Error('Shared arrow port at '+port+' for '+width+' × '+height);
            ports.add(port);
          }
        }
        for(const [id,line] of figure.links){
          const wire=roundedWire(line);
          const ends=line.split(' L');
          if(!wire.startsWith(ends[0]+' ')||!wire.endsWith(' L'+ends.at(-1))||/NaN|undefined/.test(wire))
            throw Error('Bend changed an endpoint '+id+' at '+width+'×'+height);
          const coords=line.slice(1).split(' L').map(pair=>pair.split(',').map(Number) as [number,number]);
          for(const [i,[x,y]] of coords.entries()){
            if(!(x>=0&&x<=width&&y>=0&&y<=height))throw Error('Outside canvas '+id);
            const prior=coords[i-1];
            if(!prior)continue;
            const [u,v]=prior;
            if(x!==u&&y!==v)throw Error('Angled route '+id);
            for(const [name,b] of figure.boxes){
              const clip=Math.min(b.x+b.width-Math.min(x,u),Math.max(x,u)-b.x,b.y+b.height-Math.min(y,v),Math.max(y,v)-b.y);
              if(clip>.5)throw Error(id+' intersects '+name+' at '+width+'×'+height);
            }
          }
        }
      }
    }
  });
  it('separates arrow heads, clears unrelated cells and keeps every drawing within its canvas',()=>{
    for (const path of paths){
      if (!path.chapter || path===root)continue;
      for(const width of [598,625,710,760,815,950,1078,1150,1440]) {
        const drawing=groupedFigure(path,width,315);
        const ordered=sequenceFigure(path,width,315);
        if(drawing.boxes.size!==path.nodes.length || drawing.links.size!==path.records.relationships.length ||
           ordered.boxes.size!==path.events.length || ordered.links.size!==path.events.length-1)throw Error('Incomplete '+path.workflow.id);
        for (const figure of [drawing,ordered]) {
          const ends=new Set<string>();
          for(const [id,d] of figure.links){
            const points=d.slice(1).split(' L').map(s=>s.split(',').map(Number) as [number,number]);
            const [first,last]=[points[0],points.at(-1)];
            if(!first||!last||ends.has(last.join(',')))throw Error('Colliding arrow heads '+id+' at '+width);
            ends.add(last.join(','));
            for (const [i,[x,y]] of points.entries()) {
              if(!(x>=0&&x<=figure.width&&y>=0&&y<=figure.height))throw Error('Wire outside canvas '+id);
              const prior=points[i-1];
              if(!prior)continue;
              const [a,b]=prior;
              if(a!==x&&b!==y)throw Error('Angled wire '+id);
              for(const [key,box] of figure.boxes) {
                // Paths are rounded to half-pixel coordinates. Outlines can touch an endpoint.
                if(Math.max(a,x)>box.x+.51 && Math.min(a,x)<box.x+box.width-.51 &&
                  Math.max(b,y)>box.y+.51 && Math.min(b,y)<box.y+box.height-.51){
                  throw Error(id+' crosses '+key+' at '+width);
                }
              }
            }
          }
        }
      }
    }
  });
});

describe('Cross-topic navigation',()=>{
  const {directory}=root;
  const graph=connections(directory,root.workflow.id);
  // Spread the exhaustive O(V × (V + E)) check across runs. Each origin
  // still visits every destination and validates all intervening hops.
  it.each([0,1,2,3,4,5,6,7])('connects every component by shortest paths without reversing stored links · batch %i',batch=>{
    const n=graph.sorted.length;
    expect(n).toBeGreaterThan(200);
    for(const [index,component] of graph.sorted.entries()){
      if(index%8!==batch)continue;
      const paths=graph.from(component.id);
      if(paths.size!==n||paths.get(component.id)?.length!==0)throw Error('Disconnected '+component.title);
      for(const edge of directory.allEdges){
        const a=paths.get(edge.fromId);
        const b=paths.get(edge.toId);
        // Unit edge costs imply that no reachable neighbor can be more than one step further away.
        if(!a||!b||Math.abs(a.length-b.length)>1) throw Error('Shorter route via '+edge.id);
      }
      for(const [key,route] of paths){
        let cursor=component;
        for(const hop of route){
          const {edge,topicId,origin,destination,reverse}=hop;
          if(!directory.members.get(edge.id)?.includes(topicId) || cursor!==origin ||
            (reverse?edge.toId:edge.fromId)!==origin.id || (reverse?edge.fromId:edge.toId)!==destination.id) {
            throw Error('Lost canonical orientation '+edge.id);
          }
          cursor=destination;
        }
        if(cursor.id!==key) throw Error('Wrong destination '+key);
      }
    }
  });
  it('supports direction restrictions, prefers local ties and recognizes component aliases',()=>{
    const routes=graph.from('component.application',true);
    // Identical one-hop transitions in two lessons form a true tie.
    // A shorter path elsewhere in the growing catalog should still win.
    for(const preferred of [root.workflow.id,'workflow.storage']) {
      const local=connections(directory,preferred).from('component.storage-driver',true);
      expect(local.get('component.disk')?.map(hop=>hop.topicId)).toEqual([preferred]);
    }
    expect(routes.has('component.disk')).toBe(true);
    expect(graph.from('component.disk',true).has('component.application')).toBe(false);
    for (const hops of routes.values())expect(hops.every(h=>!h.reverse)).toBe(true);
    expect(graph.from('source.unknown').size).toBe(0);
    expect(matchComponents(graph.sorted,'  IAudioRenderClient ')[0]?.id).toBe('component.render-client');
    expect(matchComponents(graph.sorted,'NTDLL.DLL')[0]?.id).toBe('component.ntdll');
    expect(matchComponents(graph.sorted,'No Such Example')).toEqual([]);
  });
});

describe('Learner-built routes',()=>{
  const directory=root.directory;
  const graph=connections(directory,'workflow.windows');
  const draft=beginRoute('component.ntdll','workflow.windows');
  it('retains distinct published edges for a repeated pair of endpoints',()=>{
    const links=matchingBranches(directory,routeState(graph,draft).branches,'system boundary');
    const parallel=links.filter(h=>h.destination.id==='component.system-service-boundary');
    expect(parallel.length).toBeGreaterThanOrEqual(2);
    for(const hop of parallel){
      const next=routeState(graph,extendRoute(graph,draft,hop.edge.id));
      expect(next.topic).toBe(hop.topicId);
      expect(next.hops).toEqual([hop]);
      expect(next.branches.some(item=>item.destination.id===draft.from)).toBe(false);
    }
  });
  it('undoes a pair, restores the exact steps and removes the old future when branching',()=>{
    const start=routeState(graph,draft);
    const a=start.first?.edge.id??'';
    const b=start.following[0]?.edge.id??'';
    const added=extendRoute(graph,draft,a,b);
    expect(added.steps).toEqual([a,b]);
    const one=moveAlong(graph,added,1);
    expect(one.next).toBe(b);
    expect(routeState(graph,one).hops).toHaveLength(1);
    expect(moveAlong(graph,one,2)).toEqual(added);
    const back=moveAlong(graph,one,0);
    expect(back.second).toBe(b);
    const other=start.branches.find(item=>item.reverse);
    if(!other)throw Error('Missing candidate');
    const changed=extendRoute(graph,back,other.edge.id);
    expect(changed.steps).toEqual([other.edge.id]);
    expect(moveAlong(graph,changed,2)).toBe(changed);
    expect(routeState(graph,changed).hops[0]?.reverse).toBe(true);
    expect(extendRoute(graph,back,'missing')).toBe(back);
    expect(extendRoute(graph,back,a,a)).toBe(back);
  });
  it('checks direction and map for both links, prevents cycles and enforces a bounded route',()=>{
    for(const node of graph.sorted){
      const topic=directory.members.get(node.id)?.[0]??'';
      const base={...beginRoute(node.id,topic),topicOnly:true,forward:true};
      const {branches,following}=routeState(graph,base);
      expect([...branches,...following].every(h=>h.topicId===topic&&!h.reverse&&h.destination.id!==node.id)).toBe(true);
    }
    const items=graph.sorted.slice(0,maxRoute+2);
    const sample=graph.around(draft.from)[0];
    if(!items[0]||!sample)throw Error('Missing fixture');
    const line={...graph,around:(id:string)=>{
      const index=items.findIndex(item=>item.id===id),origin=items[index],destination=items[index+1];
      if(!origin||!destination)return [];
      return [{...sample,origin,destination,edge:{...sample.edge,id:'edge'+index,fromId:origin.id,toId:destination.id}}];
    }};
    let plan=beginRoute(items[0].id,'workflow.windows');
    for(let i=0;i<maxRoute;i++){
      if(i===maxRoute-1)expect(extendRoute(line,plan,'edge'+i,'edge'+(i+1))).toBe(plan);
      plan=extendRoute(line,plan,'edge'+i);
    }
    expect(plan.cursor).toBe(maxRoute);
    expect(extendRoute(line,plan,'edge'+maxRoute)).toBe(plan);
  });
});

describe('All connections',()=>{
  it('keeps every directed neighbor and teaching link in both directions',()=>{
    const graph=connections(root.directory,root.workflow.id);
    const linked=new Map<string,number>();
    for(const node of graph.sorted){
      const hops=graph.around(node.id);
      const {inputs,outputs,maps,count}=branches(root.directory,hops,'','');
      expect(count).toBe(hops.length);
      expect(count).toBeGreaterThan(0);
      expect(maps.map(([key])=>key).sort()).toEqual([...(root.directory.members.get(node.id)??[])].sort());
      for(const group of [...inputs,...outputs]){
        for(const hop of group.links){
          expect(hop.reverse).toBe(group.incoming);
          expect(hop.edge[group.incoming?'toId':'fromId']).toBe(node.id);
          expect(hop.destination.id).toBe(group.component.id);
          const slice=root.directory.slices.get(hop.topicId);
          expect(slice?.records.relationships).toContain(hop.edge);
          linked.set(hop.edge.id,(linked.get(hop.edge.id)??0)+1);
        }
      }
    }
    expect(linked.size).toBe(root.directory.allEdges.length);
    expect([...linked.values()].every(n=>n===2)).toBe(true);
    const group=graph.around('component.ntdll');
    const native=branches(root.directory,group,'export','workflow.native');
    expect(native.count).toBe(1);
    expect(native.outputs[0]?.component.id).toBe('component.ntclock');
    expect(branches(root.directory,group,'no matching link','').count).toBe(0);
    expect(graph.around('missing')).toEqual([]);
  });
});

describe('Code guide and practice ledger',()=>{
  it('links syntax explanations to the visible lines and skips words inside string literals',()=>{
    for(const path of paths){
      for(const ex of path.records.languageExamples){
        const {draft}=reduce(root,start(path),{type:'language',id:ex.id,replace:true});
        const text=draft.replaceAll('\n','\r\n');
        const guide=readGuide(path,ex,text);
        if(!guide)throw Error(ex.id);
        const cues=syntaxCues(guide.fragment);
        if(!cues.length)throw Error('No syntax for '+ex.id);
        expect(new Set(cues.map(item=>item.code)).size).toBe(cues.length);
        for(const item of cues){
          const {line,column}=item.range;
          const row=guideLines(syntaxFragment(guide.fragment,item),item).rows.find(r=>r.current);
          expect(row?.line).toBe(line);
          expect(row?.fragment.text.slice(column-1,column-1+item.code.length)).toBe(item.code);
          expect(row?.fragment.marks.some(m=>m.role==='syntax')).toBe(true);
        }
        const fake=syntaxCues({example:ex,marks:[],text:'"-> &val out DllImport ref let ct.byref unsafe $x sizeof [ref] ::"'});
        expect(fake).toEqual([]);
      }
    }
  });
  it('unambiguously pairs and checks every practice task in all five languages',()=>{
    expect(catalogIdentity.exercises).toBe(paths.length);
    const ledger:Record<string,true>={};
    for(const path of paths){
      const id=path.workflow.id;
      const task=data.practice[id.slice(9)];
      if(!task)throw Error(id);
      for(const ex of path.records.languageExamples){
        const change=(draft:string,value:string)=>path.chapter?withInput(path.chapter.lab,ex.language,draft,value)
          :withSharing(ex.language,draft,value==='none'?'none':'read');
        const prep=reduce(root,start(path),{type:'language',id:ex.id,replace:true});
        const before=reduce(root,prep,{type:'practice'});
        expect(before.study).toBe(prep.study);
        expect(before.diagnostic).toBeNull();
        const altered=change(before.draft,task.answer);
        if(!altered)throw Error(ex.id);
        const draft=altered.replaceAll('\n','\r\n');
        const guide=readGuide(path,ex,draft);
        if(!guide)throw Error(ex.id);
        const name=id.slice('workflow.'.length);
        const signature=data.bindings[name];
        if(!guide.signature||!signature)throw Error('Missing signature '+ex.id);
        const projected=ex.language==='c'?undefined:signature.shortened?.[ex.language];
        const count=Array.isArray(projected)?projected.length:projected;
        const args=guide.signature.args;
        expect(args.length).toBe(signature.args.length);
        expect(args.filter(a=>a.range).length).toBe(count??signature.args.length);
        if(name==='image-stride'&&ex.language==='rust'){
          expect(args.map(a=>a.code)).toEqual(['std::ptr::null()','16',undefined,'&mut pixels']);
        }
        let offset=guide.call.range.end;
        for(const [index,arg] of args.entries()){
          const {field,fragment}=highlightArgument(guide,index);
          if(!arg.range){
            expect(field).toBe(guide.call);
            expect(fragment).toBe(guide.fragment);
            continue;
          }
          expect(arg.range.start).toBeGreaterThan(offset);
          expect(arg.code).toBe(draft.slice(arg.range.start,arg.range.end));
          expect(field.code).toBe(arg.code);
          const row=guideLines(fragment,field).rows.find(r=>r.current);
          expect(row?.fragment.marks.some(m=>m.role==='argument')).toBe(true);
          expect(row?.line).toBe(draft.slice(0,arg.range.start).split('\r\n').length);
          offset=arg.range.end;
        }
        expect(guide.argument).toBe(task.answer);
        expect(path.events[guide.anchor]?.componentId).toBe(path.labAnchor);
        for(const field of [guide.input,guide.call,guide.secondary]){
          if(!field)continue;
          const list=guideLines(guide.fragment,field);
          const row=list.rows.find(r=>r.current);
          if(!row)throw Error(ex.id);
          expect(row.line).toBe(field.range.line);
          expect(row.fragment.marks.map(m=>row.fragment.text.slice(m.start,m.end))).toContain(field.code);
        }
        const edited=reduce(root,before,{type:'edit',text:draft});
        const validate=reduce(root,edited,{type:'simulate',validateOnly:true});
        expect(validate.study.practice).toBeUndefined();
        const plain=reduce(root,edited,{type:'simulate',validateOnly:false});
        expect(plain.study.practice).toBeUndefined();
        const checked=reduce(root,edited,{type:'practice'});
        expect(checked.study.practice).toEqual({[id]:true});
        expect(checked.study.attempts).toEqual({});
        expect(checked.study.context).toBe(edited.study.context);
        expect(checked.labResult??checked.simulation).toEqual(plain.labResult??plain.simulation);
        expect(reduce(root,checked,{type:'practice'}).study).toBe(checked.study);
        const again=reduce(root,reduce(root,checked,{type:'edit',text:before.draft}),{type:'practice'});
        expect(again.study).toBe(checked.study);
        const miss=reduce(root,edited,{type:'edit',text:'invalid'});
        expect(readGuide(path,ex,miss.draft)).toBeUndefined();
        const denied=reduce(root,miss,{type:'practice'});
        expect(denied.diagnostic).toBeTruthy();
        expect(denied.study.practice).toBeUndefined();
        Object.assign(ledger,checked.study.practice);
      }
    }
    const saved={...baseline,study:{...baseline.study,practice:ledger}};
    expect(Object.keys(ledger)).toHaveLength(paths.length);
    expect(readImport(root,JSON.stringify(saved))).toMatchObject({ok:true,value:saved});
    for(const practice of [{'workflow.windows':false},{'workflow.unknown':true},{'component.ntdll':true},{'workflow.windows':'97'}]){
      expect(restore(root,{...saved,study:{...saved.study,practice}})).toEqual({ok:false,error:'invalid'});
    }
  });

  it('limits excerpts and keeps accurate offsets when a draft has a long prefix',()=>{
    const ex=file.records.languageExamples.find(x=>x.language==='c');
    if(!ex)throw Error();
    const text='\n'.repeat(9000)+file.examples[ex.id];
    const guide=readGuide(file,ex,text);
    if(!guide)throw Error();
    const list=guideLines(guide.fragment,guide.call);
    expect(list.before).toBeGreaterThan(8950);
    expect(list.rows).toHaveLength(16);
    expect(list.rows.find(r=>r.current)?.line).toBeGreaterThan(9000);
  });

  it('rejects missing, mismatched and duplicate argument descriptions',()=>{
    const {windows,...others}=data.bindings;
    if(!windows?.args[0])throw Error();
    for(const bindings of [others,{...others,windows:{...windows,args:windows.args.slice(1)}},
      {...others,windows:{...windows,args:[...windows.args,windows.args[0]]}},
      {...others,windows:{...windows,shortened:{rust:4}}}]){
      expect(()=>createDirectory(manifest,{...data,bindings})).toThrow(/call guide|argument/i);
    }
  });
  it('rejects missing, unmodified and unsolvable tasks in the catalog',()=>{
    const first=data.practice.windows;
    if(!first)throw Error();
    const rest={...data.practice};
    delete rest.windows;
    for(const practice of [rest,{...rest,windows:{...first,answer:'32'}},{...rest,windows:{...first,answer:'00'}},
      {...rest,windows:{...first,answer:'1024'}},{...rest,removed:first}]){
      expect(()=>createDirectory(manifest,{...data,practice})).toThrow(/practice/i);
    }
  });
});

describe('Side-by-side code reader',()=>{
  it('locates the operation itself in all five versions, including declarations, qualifiers and cleanup',()=>{
    for(const path of paths){
      for(const entry of path.records.languageExamples){
        const lab=path.chapter?.lab;
        const text=path.examples[entry.id]?.replaceAll('\n','\r\n')??'';
        const reading=lab?readLab(lab,entry.language,text):recognize(entry.language,text);
        if(!reading.ok)throw Error(entry.id);
        const call='ranges' in reading?reading.ranges.call:reading.call;
        const before=text.slice(0,call.start);
        const after=text.slice(call.end);
        const name=text.slice(call.start,call.end);
        expect(before.at(-1)).not.toMatch(/[A-Za-z0-9_]/);
        expect(after.slice(0,1)).not.toMatch(/[A-Za-z0-9_]/);
        expect(call.line).toBe(before.split('\r\n').length);
        expect(call.column).toBe((before.split('\r\n').at(-1)?.length??0)+1);
        if(!lab&&entry.language==='python') expect(name).toBe('open_file');
        else if(path.chapter?.id==='updates'&&entry.language==='c')expect(name).toBe('get_IsInstalled');
        else if(path.chapter?.id==='directory-names'&&entry.language==='c')expect(name).toBe('get_GUID');
        else expect(name).toBe(path.call);
        if(path.chapter?.id==='network')expect(after.startsWith('(')).toBe(true);
        if(path.chapter?.id==='managed'&&entry.language==='csharp')expect(before).toContain('static extern');
      }
    }
  });

  it.each(labLanguages)('compares %s to every other language without mutating the editor or reporting a false translation',language=>{
    for(const path of paths){
      const source=path.records.languageExamples.find(entry=>entry.language===language);
      if(!source)throw Error('Missing '+language+' in '+path.workflow.id);
      const initial=reduce(root,start(path),{type:'language',id:source.id,replace:true});
      const lab=path.chapter?.lab;
      const drafts=lab?lab.options.map(option=>renderLab(lab,source.language,option.value)):
        [initial.draft,initial.draft.replace('notes.txt','study.txt')];
      for(const draft of drafts){
        const state=reduce(root,initial,{type:'edit',text:draft});
        const value=lab?readLab(lab,source.language,draft):undefined;
        if(value&&!value.ok)throw Error(source.id);
        for(const target of path.records.languageExamples){
          if(target===source)continue;
          const pair=compareExamples(path,state,target.id);
          if(!pair)throw Error(`No comparison ${source.id} to ${target.id}`);
          expect(pair.original.text).toBe(draft);
          expect(pair.other.text).toBe(reduce(root,state,{type:'language',id:target.id,replace:false}).draft);
          for(const fragment of [pair.original,pair.other]){
            expect(fragment.marks.filter(mark=>mark.role==='call')).toHaveLength(1);
            const inputs=fragment.marks.filter(mark=>mark.role==='input');
            const calc=path.chapter?.lab.calculation;
            expect(inputs).toHaveLength(!path.chapter||calc&&'factor'in calc?2:1);
            if(value) {
              expect(inputs.map(m=>fragment.text.slice(m.start,m.end))).toEqual(
                value.ir.schemaVersion===2?[value.ir.argument,value.ir.factor]:[value.ir.argument]);
            } else expect(fragment.text).toContain(draft.includes('study.txt')?'study.txt':'notes.txt');
          }
        }
        expect(state.draft).toBe(draft);
      }
      const invalid=reduce(root,initial,{type:'edit',text:'unsupported draft'});
      expect(compareExamples(path,invalid,source.id)).toBeUndefined();
    }
  });
});

describe('Reviewed models',()=>{
  it('carries both inputs through all five editors, the player, diagnostics and independent practice checks',()=>{
    const scenarios=[
      ['heaps','171','48','8208 bytes for 171 records'],
      ['timers','500','250','−5000000 units · 500 ms · every 250 ms'],
      ['taskbar','30','67','30 of 67 · 44.78%'],
      ['io-buffers','4113','0','4113 bytes · 2 pages'],
    ] as const;
    for(const [id,argument,factor,output] of scenarios){
      const path=atlasFor(root,'workflow.'+id);
      const lab=path.chapter?.lab;
      const calc=lab?.calculation;
      if(!lab||!calc||!('factor'in calc))throw Error(id);
      const {min,max,initial}=calc.factor;
      const changed=reduce(root,reduce(root,start(path),{type:'argument',value:argument}),{type:'factor',value:factor});
      const keys=new Set<string>();
      for(const ex of path.records.languageExamples){
        const state=reduce(root,changed,{type:'language',id:ex.id});
        const source=renderLab(lab,ex.language,argument,factor);
        expect(state.draft).toBe(source);
        const base=trial(path,ex,source);
        const original=trial(path,ex,source,argument,String(initial));
        if(!base||!original)throw Error(ex.id);
        expect(base.output).toBe(output);
        expect(differences(base,original)).not.toBe('Both inputs match.');
        expect(original.output).not.toBe(output);
        expect(original.text).toBe(renderLab(lab,ex.language,argument));
        const tested=reduce(root,state,{type:'practice'});
        expect(tested.study.practice?.[path.workflow.id]).toBeUndefined();
        expect(tested.labResult?.outcome?.output).toBe(output);
        expect(tested.labResult?.ir).toEqual({schemaVersion:2,operation:lab.call,argument,factor});
        keys.add(tested.labResult?.outcome?.key??'');
        const restored=reduce(root,tested,{type:'factor',value:String(initial)});
        expect(restored.stale).toBe(true);
        expect(restored.draft).toBe(original.text);
        expect(reduce(root,restored,{type:'practice'}).study.practice?.[path.workflow.id]).toBe(true);
        const crlf=source.replaceAll('\n','\r\n');
        const reading=readGuide(path,ex,crlf);
        if(!reading?.secondary)throw Error('Missing second input');
        expect(reading.input.code).toBe(argument);
        expect(reading.secondary.code).toBe(factor);
        expect(withInput(lab,ex.language,crlf,String(initial),'factor')).toBe(original.text.replaceAll('\n','\r\n'));
        for(const bad of [String(min-1),String(max+1),'00','+1','1/2','1.2','1e1','',factor+';','@value','0x2']){
          const result=simulateLab(lab,ex.language,renderLab(lab,ex.language,argument,bad),path.model);
          if(result.ok)throw Error('Unexpected second argument '+bad);
          expect(result.error.line).toBe(reading.secondary.range.line);
          expect(withInput(lab,ex.language,source,bad,'factor')).toBeUndefined();
          expect(reduce(root,state,{type:'factor',value:bad})).toBe(state);
        }
      }
      expect(keys.size).toBe(1);
    }
  });
  it('reports each unavailable file condition without presenting a substitute sequence',()=>{
    const limits=file.workflow.exclusions;
    expect(fileLimits([],limits)).toEqual([]);
    expect(fileLimits([0,0,0],limits)).toEqual([]);
    for (const [index,field] of fileConditions.entries()) {
      for (const [position,option] of field.choices.entries()) {
        if(!position)continue;
        const selections:number[]=[];
        selections[index]=position;
        const failures=fileLimits(selections,limits);
        expect(failures).toEqual([{label:field.label,reason:option.reason??limits.find(x=>x.id===option.exclusion)?.rationale}]);
        expect(failures[0]?.reason.length).toBeGreaterThan(30);
      }
    }
    expect(fileLimits([2,1,1],limits).length).toBe(3);
    for (const [id,path] of Object.entries(relatedTopics)) {
      expect(limits.some(x=>x.id===id)).toBe(true);
      expect(root.directory.slices.has(path)).toBe(true);
    }
  });
  it('keeps other edits and refuses to rewrite malformed fragments when applying a preview',()=>{
    for(const {id,language} of file.records.languageExamples){
      const original=file.examples[id];
      if(!original)throw new Error(id);
      const draft=original.replace(/C:\/Atlas\/[^"]+/, 'C:/Atlas/other.txt').replaceAll('\n','\r\n')+'  ';
      const changed=withSharing(language,draft,'none');
      expect(changed).toContain('C:/Atlas/other.txt');
      expect(changed?.endsWith('  ')).toBe(true);
      const reading=recognize(language,changed??'');
      expect(reading.ok&&reading.value.share).toBe('none');
      expect(withSharing(language,draft+'?', 'read')).toBeUndefined();
      expect(withSharing(language,draft, 'read')).toBe(draft);
    }
    for(const topic of paths){
      const lab=topic.chapter?.lab;
      if(!lab)continue;
      for(const language of labLanguages){
        const original=renderLab(lab,language,0).replaceAll('\n','\r\n')+'\r\n';
        const updated=renderLab(lab,language,1).replaceAll('\n','\r\n')+'\r\n';
        const value=lab.options[1]?.value??'';
        expect(withInput(lab,language,original,value)).toBe(updated);
        expect(withInput(lab,language,original+'?',value)).toBeUndefined();
        expect(withInput(lab,language,original,value+'?')).toBeUndefined();
      }
    }
  });
  it('accepts custom decimal inputs with identical output and diagnostics across adapters',()=>{
    const checks=[
      ['windows','73','73 bytes read · 23 remain'],['windows','512','96 of 512 bytes read · 0 remain'],
      ['ipc','3','PLA · 3 copied · 6 available'],['native','20','25000 units · 0 ticks left'],
      ['win32','5','20,480 bytes · 20 KiB'],['events','29','Timeout at 29 ms'],
      ['events','30','Signaled at 30 ms'],['registry','3','Required size = 4 bytes'],
      ['power','57','35% is below 57%'],['hyperv','12','Guest sees 4 · false'],
      ['audio','359','359 granted · 1 spare'],['audio','361','1 frame over capacity'],
      ['semaphores','2','1 → 3 available'],['semaphores','8','1 unchanged · limit 4'],
      ['packaging','31','33 needed · retry'],['packaging','34','33 used · 1 spare'],
      ['mapping','64','64 KiB view · 0 KiB left'],['mapping','65','1 KiB beyond the mapping'],
      ['completion-ports','11','11 ms · read still pending'],['completion-ports','12','512 bytes · key 7 · 12 ms'],
      ['quotas','5','5 GiB fits · 1 GiB left'],['quotas','39','33 GiB above the allowance'],
      ['heaps','7','168 bytes for 7 records'],['heaps','512','12288 bytes for 512 records'],
      ['regions','1','2 pages · 8192 bytes'],['regions','4','1 page · 4096 bytes'],
      ['regions','5','3 pages · 12288 bytes'],
      ['text','4','WIND · 36 × 18 px'],['presentation','3','3 intervals · 50 ms'],
      ['time','59','1 Jan 2025 · 00:00:59 UTC'],['time','86399','1 Jan 2025 · 23:59:59 UTC'],
      ['time','86400','2 Jan 2025 · 00:00:00 UTC'],
    ] as const;
    for(const [key,value,output] of checks) {
      const path=atlasFor(root,'workflow.'+key);
      const lab=path.chapter?.lab;
      if(!lab?.calculation)throw Error('Missing calculation');
      const {min,max}=lab.calculation;
      let state=reduce(root,start(path),{type:'argument',value});
      const keys=new Set<string>();
      for(const example of path.records.languageExamples) {
        state=reduce(root,state,{type:'language',id:example.id});
        state=reduce(root,state,{type:'simulate',validateOnly:false});
        expect(state.labResult?.outcome?.output).toBe(output);
        expect(state.labResult?.ir.argument).toBe(value);
        expect(state.draft).toBe(renderLab(lab,example.language,value));
        keys.add(state.labResult?.outcome?.key??'');
        for(const invalid of ['0'+value,'+5','-1','2+2','3.5','1;','1e2','0x2','1 /*a*/',String(min-1),String(max+1)]) {
          const text=renderLab(lab,example.language,invalid);
          expect(readLab(lab,example.language,text).ok).toBe(false);
          expect(reduce(root,state,{type:'argument',value:invalid})).toBe(state);
        }
      }
      expect(keys.size).toBe(1);
      state=reduce(root,state,{type:'edit',text:'keep this invalid draft'});
      expect(reduce(root,state,{type:'argument',value})).toBe(state);
      expect(reduce(root,state,{type:'option',index:1})).toBe(state);
    }
  });
  for(const path of paths) {
    const chapter=path.chapter;
    if(!chapter) continue;
    it(chapter.label+' recognizes every choice in all five languages and rejects unrelated edits',()=>{
      const {lab}=chapter;
      for(const [index,option] of lab.options.entries()) {
        const keys=new Set<string>();
        for(const language of labLanguages) {
          const text=renderLab(lab,language,index);
          const result=simulateLab(lab,language,text,path.model);
          if(!result.ok || !result.value.outcome)throw Error(chapter.id+' '+language);
          const {outcome,range,ir}=result.value;
          keys.add(outcome.key);
          expect(outcome).toMatchObject({focus:option.focus,output:option.output,status:option.status,eventIds:path.workflow.eventIds});
          expect(text.slice(range.start,range.end)).toBe(option.value);
          const calc=lab.calculation;
          expect(ir).toEqual(calc&&'factor'in calc?
            {schemaVersion:2,operation:lab.call,argument:option.value,factor:String(calc.factor.initial)}:
            {schemaVersion:1,operation:lab.call,argument:option.value});
          expect(simulateLab(lab,language,text,path.model)).toEqual(result);
          expect(simulateLab(lab,language,text,path.model,true)).toMatchObject({ok:true,value:{ir,outcome:null}});
          const crlf=text.replaceAll('\n','\r\n')+'\r\n';
          const parsed=readLab(lab,language,crlf);
          expect(parsed.ok && crlf.slice(parsed.range.start,parsed.range.end)).toBe(option.value);
          for(const bad of [text+'\nextra()',text.slice(0,range.start)+'99999999'+text.slice(range.end),'other\n'+text,'a'.repeat(16385)]){
            expect(simulateLab(lab,language,bad,path.model)).toMatchObject({ok:false,error:{message:expect.any(String),action:expect.any(String)}});
          }
        }
        expect(keys.size).toBe(1);
      }
    });
  }
  it('preserves valid edits through language, topic, history and return without serializing them',()=>{
    let state=reduce(root,start(root),{type:'option',index:2});
    const changed=state.draft;
    for(const item of root.records.languageExamples) {
      state=reduce(root,state,{type:'language',id:item.id});
      state=reduce(root,state,{type:'simulate',validateOnly:false});
      expect(state.labResult?.ir.argument).toBe('256');
    }
    const previous=state;
    state=reduce(root,state,{type:'topic',id:file.workflow.id});
    expect(hasDraft(root,state)).toBe(true);
    state=reduce(root,state,{type:'edit',text:'private-word'});
    state=reduce(root,state,{type:'history',context:previous.study.context});
    expect(state.draft).toBe(previous.draft);
    expect(state.labResult).toEqual(previous.labResult);
    state=reduce(root,state,{type:'topic',id:file.workflow.id});
    expect(state.draft).toBe('private-word');
    expect(JSON.stringify(state.study)).not.toContain(changed);
    expect(JSON.stringify(state.study)).not.toContain('private-word');
    expect(hashFor(root,state.study.context)).not.toContain('private-word');
    state=reduce(root,state,{type:'return',index:state.study.context.trail.length-1});
    expect(state.draft).toBe(previous.draft);
    const cleared=reduce(root,state,{type:'restore',study:initialStudy(root)});
    expect(cleared.buffers).toEqual({});
    expect(hasDraft(root,cleared)).toBe(false);
  });
});

describe('Study compatibility',()=>{
  it('orders all topics exactly once and returns to unfinished checks after a skipped topic',()=>{
    const startTopic=atlasFor(root,'workflow.win32');
    let state=start(startTopic);
    const covered=new Set<string>();
    for(let i=0;i<root.directory.slices.size;i++){
      const {recommendation}=curriculum(startTopic,state.study);
      if(!recommendation)throw new Error('Incomplete path coverage');
      if(i===0)expect(recommendation.id).toBe('workflow.win32');
      if(i===1)expect(recommendation.id).toBe('workflow.native');
      if(i===4)expect(recommendation.id).toBe('workflow.windows');
      expect(covered.has(recommendation.id)).toBe(false);
      covered.add(recommendation.id);
      const topic=atlasFor(root,recommendation.id);
      for(const lesson of topic.records.learningSteps){
        expect(curriculum(topic,state.study).recommendation?.next?.id).toBe(lesson.id);
        state=reduce(root,state,{type:'lesson',id:lesson.id});
        state=reduce(root,state,{type:'answer',index:lesson.check.answer});
      }
    }
    expect(covered).toEqual(new Set(root.directory.slices.keys()));
    const result=curriculum(root,state.study);
    expect(result.paths.every(path=>path.done===path.total)).toBe(true);
    expect(result.recommendation).toBeUndefined();
  });
  it('rejects ambiguous, incomplete and foreign learning paths',()=>{
    const first=data.curriculum[0];
    if(!first)throw new Error('Missing path');
    for(const topics of [first.topics.slice(1),[...first.topics,'bogus'],[...first.topics,'windows']]){
      const curriculum=[{...first,topics},...data.curriculum.slice(1)];
      expect(()=>createDirectory(manifest,{...data,curriculum})).toThrow(/learning path/);
    }
  });
  it('migrates v0 and v1 with the original anchors, and protects future content',()=>{
    const old={packId:baseline.packId,packVersion:baseline.packVersion,digest:manifest.digest,
      updatedAt:baseline.updatedAt,study:initialStudy(file)};
    old.study.artifacts[file.startNode]={bookmark:true,note:'Retain this note',fallback:file.startNode};
    for(const fields of [{schemaVersion:0},{schemaVersion:1,revision:2}]) {
      expect(restore(root,{...old,...fields})).toMatchObject({ok:true,migrated:true,value:{study:old.study}});
    }
    expect(restore(root,baseline)).toMatchObject({ok:true,migrated:false});
    expect(restore(root,{...baseline,packDigest:undefined})).toMatchObject({ok:false,error:'invalid'});
    expect(restore(root,{...baseline,packDigest:'sha256:'+'a'.repeat(64)})).toMatchObject({ok:true,migrated:true});
    for(const newer of [{schemaVersion:3},{catalogVersion:'2.0.0'},{packVersion:'30.0.0'}]){
      expect(restore(root,{...baseline,...newer,study:null})).toEqual({ok:false,error:'newer'});
    }
    expect(restore(root,{...baseline,study:{...baseline.study,context:{...baseline.study.context,traceId:file.workflow.rootEventId}}})).toEqual({ok:false,error:'invalid'});
  });
  it('upgrades the preview skill labels only for the original catalog and retains credit',()=>{
    const first=atlasFor(root,'workflow.native').entry;
    const study=initialStudy(root);
    study.attempts[first.id]={count:1,demonstrated:true,latest:first.check.answer,outcome:'responsibility'};
    expect(restore(root,{...baseline,study})).toMatchObject({ok:false,error:'invalid'});
    const older={...baseline,study,digest:'sha256:9123430e978c9a0a0c95c0d88ce1ec096f3540609e1988de4f02c2ad6bee2fe9'};
    expect(restore(root,older)).toMatchObject({ok:true,migrated:true,value:{study:{attempts:{
      [first.id]:{count:1,demonstrated:true,outcome:'boundary'},
    }}}});
    expect(study.attempts[first.id]?.outcome).toBe('responsibility');
  });
  it('tracks progress across the complete curriculum, preserves credit after retries and restores it',()=>{
    let state=start(root);
    for(const path of paths) {
      state=reduce(root,state,{type:'topic',id:path.workflow.id});
      for(const lesson of path.records.learningSteps){
        state=reduce(root,state,{type:'lesson',id:lesson.id});
        state=reduce(root,state,{type:'answer',index:lesson.check.answer});
        state=reduce(root,state,{type:'answer',index:(lesson.check.answer+1)%3});
      }
    }
    const summary=overall(root,state.study);
    expect(summary.percent).toBe(100);
    expect(summary.done).toBe(catalogIdentity.counts['learning-step']);
    expect(summary.mastered).toBe(paths.length);
    const earned=byOutcome(root,state.study);
    expect(earned.map(o=>o.outcome)).toEqual(['sequence','boundary','responsibility','trust']);
    expect(earned.every(o=>o.total===o.done && o.review.length===o.total && o.total>1)).toBe(true);
    expect(earned.reduce((n,o)=>n+o.done,0)).toBe(summary.done);
    const serialized=JSON.stringify({...baseline,study:state.study});
    const result=readImport(root,serialized);
    expect(result).toMatchObject({ok:true,migrated:false});
    if(result.ok)expect(result.value.study).toEqual(state.study);
  });
});
