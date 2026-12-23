import { describe, expect, it } from 'vitest';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { hashFor, parseHash } from '../../src/application/navigation.ts';
import { reduce, start } from '../../src/application/workbench.ts';
import { createAtlas, project, search } from '../../src/domain/atlas.ts';
import { restore, initialStudy, readImport, progress, type Envelope } from '../../src/domain/learning.ts';
import { recognize, mappedText } from '../../src/domain/simulation/recognizer.ts';
import { simulate } from '../../src/domain/simulation/engine.ts';
import { validateContentPack } from '../../src/domain/content/validators.ts';

if (staticContentManifest.status !== 'ready') throw new Error('Missing reviewed pack');
const manifest = staticContentManifest.manifest;
const atlas = createAtlas(manifest);
const baseline: Envelope = {
  schemaVersion: 1, revision: 3, packId: atlas.pack.packId, packVersion: atlas.pack.version, digest: manifest.digest,
  updatedAt: '2026-12-15T12:00:00.000Z', study: initialStudy(atlas),
};

describe('shared context', () => {
  it('keeps a single return point for pause and resume, and stops playback behind another pane', () => {
    const played = reduce(atlas,start(atlas),{type:'play'});
    const resumed = reduce(atlas,reduce(atlas,played,{type:'pause'}),{type:'play'});
    expect(resumed.study.context.trail).toEqual(played.study.context.trail);
    for (const pane of ['simulation','architecture','context'] as const) {
      const switched = reduce(atlas, resumed, {type:'pane',pane});
      expect(switched.playing).toBe(false);
      expect(reduce(atlas,switched,{type:'step',timerKey:resumed.timerKey,index:1})).toBe(switched);
    }
  });

  it('rejects contradictory attempts before replacing a study, even across pack versions', () => {
    const lesson = atlas.entry;
    for (const correct of [true,false]) {
      const attempt = {
        outcome:lesson.check.outcome,count:1,demonstrated:!correct,
        latest:correct ? lesson.check.answer : (lesson.check.answer + 1) % 3,
      };
      const study = { ...baseline.study,attempts:{[lesson.id]:attempt} };
      for (const digest of [manifest.digest,`sha256:${'a'.repeat(64)}`]) {
        expect(restore(atlas, {...baseline,study,digest})).toEqual({ok:false,error:'invalid'});
      }
    }
  });

  it('keeps full imports re-exportable without dropping former anchors or accepting oversized edits', () => {
    const note = '\u0000'.repeat(1499);
    const artifacts = Object.fromEntries(Array.from({length:100},(_,index) =>
      [`trace.retired-${index}`,{bookmark:true,note,fallback:atlas.startNode}]));
    const json = JSON.stringify({...baseline,study:{...baseline.study,artifacts}},null,2);
    const data = readImport(atlas,json);
    if(!data.ok) throw Error(data.error);
    const original = start(atlas,data.value.study);
    expect(reduce(atlas,original,{type:'artifact',id:atlas.startNode,toggle:true})).toBe(original);
    const linked = reduce(atlas,original,{type:'relink',id:'trace.retired-0',destination:atlas.startNode});
    expect(reduce(atlas,linked,{type:'artifact',id:atlas.startNode,note:`${note}\u0000`})).toBe(linked);
    const edited = reduce(atlas,linked,{type:'artifact',id:atlas.startNode,note:'話'.repeat(2000)});
    expect(edited.study.artifacts[atlas.startNode]?.note).toHaveLength(2000);
    expect(readImport(atlas,JSON.stringify({...baseline,study:edited.study},null,2)).ok).toBe(true);
  });

  it('distinguishes repeated visits and prevents stale timer advancement', () => {
    const played = reduce(atlas, start(atlas), { type: 'play' });
    const first = reduce(atlas, played, { type: 'step', index: 6 });
    const second = reduce(atlas, first, { type: 'step', index: 9 });
    expect(first.study.context.selectedId).toBe(second.study.context.selectedId);
    expect(first.study.context.traceId).not.toBe(second.study.context.traceId);
    expect(reduce(atlas, second, { type: 'step', index: 10, timerKey: played.timerKey })).toBe(second);
    expect(reduce(atlas, second, { type: 'step', index: -1 })).toBe(second);
    expect(reduce(atlas, second, { type: 'step', index: atlas.events.length })).toBe(second);
    const end = reduce(atlas, played, { type: 'step', index: atlas.events.length-1, timerKey: played.timerKey });
    expect(end.playing).toBe(false);
    expect(reduce(atlas, end, { type: 'play' }).study.context.traceId).toBe(atlas.workflow.rootEventId);
    expect(reduce(atlas, start(atlas, undefined, true), { type: 'play' }).playing).toBe(false);
  });

  it('follows a file-open handoff in an expanded graph and waits for explicit reveal after collapse', () => {
    const graph = reduce(atlas, start(atlas), { type: 'view', projection: 'graph' });
    const collapsed = reduce(atlas, graph, { type: 'expand' });
    expect(project(atlas, graph.study.context).nodes).toHaveLength(3);
    expect(project(atlas, collapsed.study.context).nodes).toHaveLength(1);
    const expanded = reduce(atlas, collapsed, { type: 'expand' });
    const initial = project(atlas, expanded.study.context);
    expect(initial.nodes).toHaveLength(3);
    const next = reduce(atlas, expanded, { type: 'step', index: 10 });
    const target=atlas.events[10]?.componentId;
    expect(next.study.context.graphId).toBe(target);
    const followed=project(atlas,next.study.context);
    expect(followed.outside).toBe(false);
    expect(followed.nodes.some(node=>node.id===target)).toBe(true);
    expect(followed.nodes.length).toBeLessThanOrEqual(20);
    expect(followed.edges.length).toBeLessThanOrEqual(30);

    const held=reduce(atlas,collapsed,{type:'step',index:10});
    const bounded=project(atlas,held.study.context);
    expect(bounded.outside).toBe(true);
    expect(bounded.nodes).toEqual(project(atlas,collapsed.study.context).nodes);
    expect(bounded.edges).toEqual([]);
    expect(held.study.context.selectedId).toBe(target);
    const revealed=reduce(atlas,held,{type:'reveal',id:held.study.context.selectedId});
    expect(project(atlas,revealed.study.context)).toEqual(followed);
  });

  it('keeps all canonical links resolvable while rejecting arbitrary address data', () => {
    for (const item of atlas.indexed.values()) {
      const ctx = { ...baseline.study.context, selectedId: item.id };
      const hash = hashFor(atlas, ctx);
      expect(parseHash(atlas, hash)).toMatchObject({ ok: true, value: { selectedId: item.id } });
      expect(parseHash(atlas, `${hash}&private=x`).ok).toBe(false);
      expect(parseHash(atlas, `${hash}&step=1`).ok).toBe(false);
    }
    expect(hashFor(atlas, { ...baseline.study.context, selectedId: 'user.private' })).toBe('');
    expect(search(atlas, '　ＮＴＤＬＬ．ＤＬＬ　')).toMatchObject({ status: 'ready', results: expect.arrayContaining([expect.objectContaining({id:'component.ntdll'})]) });
    expect(search(atlas, 'x'.repeat(101)).status).toBe('limit');
    expect(search(atlas, '  ').status).toBe('empty');
    expect(search(atlas,'unmatchable')).toEqual({status:'ready',results:[]});
  });

  it('scores ordered checks only on committed answers, retaining earlier success', () => {
    let state = start(atlas);
    for (const lesson of atlas.records.learningSteps) {
      const browse = reduce(atlas, state, { type: 'lesson', id: lesson.id });
      expect(progress(atlas,browse.study).done).toEqual(progress(atlas,state.study).done);
      state = reduce(atlas,browse,{ type:'answer',index:lesson.check.answer });
      state = reduce(atlas,state,{ type:'answer',index:(lesson.check.answer+1)%3 });
      expect(state.study.attempts[lesson.id]).toMatchObject({ count:2,demonstrated:true });
    }
    expect(progress(atlas,state.study)).toMatchObject({done:4,percent:100,next:undefined});
    expect(restore(atlas,{...baseline,study:state.study}).ok).toBe(true);
  });
});

describe('inert simulation', () => {
  it('normalizes edited values across every example and never includes source spelling in the key', () => {
    const outcomes = new Set<string>();
    for (const entry of atlas.records.languageExamples) {
      const original = manifest.examples[entry.id] ?? '';
      const parsed = recognize(entry.language,original);
      if (!parsed.ok) throw new Error(entry.id);
      const text = mappedText(entry.language, original, {...parsed.value, path:'C:/Atlas/lesson.txt',share:'none'});
      const result = simulate(entry.language,text ?? '',atlas.model);
      if (!result.ok) throw new Error(entry.id);
      outcomes.add(JSON.stringify(result.value.outcome));
      expect(result.value.ir.share).toBe('none');
      expect(result.value.outcome?.compatibleReader).toBe('blocked');
      expect(simulate(entry.language,original,atlas.model)).toMatchObject({ok:true,value:{outcome:{compatibleReader:'permitted'}}});
      expect(result.value.outcome?.eventIds).toEqual(atlas.workflow.eventIds);
      expect(result.value.outcome?.key).toContain(manifest.digest);
      expect(result.value.outcome?.key).toContain('lesson.txt');
      expect(simulate(entry.language,`${original} bad`,atlas.model)).not.toHaveProperty('value');
    }
    expect(outcomes.size).toBe(1);
  });
  it.each([
    ['', 'EMPTY'], ['('.repeat(17),'DEPTH'], ['é', 'CHARACTER'], ['x '.repeat(501),'TOKENS'],
    ['x'.repeat(129),'LITERAL'], ['"broken','STRING'],[' '.repeat(16_385),'SIZE'],
  ])('rejects invalid form %#', (text,code) => {
    expect(recognize('c',text)).toMatchObject({ok:false,error:{code}});
  });
  it('keeps significant whitespace, call ranges, and named arguments language-aware', () => {
    const c = manifest.examples['example.file-open.c'];
    expect(recognize('c', c.replace('L"','L "'))).toMatchObject({ ok: false, error: {code:'LAYOUT'} });
    const python = manifest.examples['example.file-open.python'];
    const parsed = recognize('python',python);
    if (!parsed.ok) throw new Error('Rejected reviewed Python.');
    expect(python.slice(parsed.ranges.call.start,parsed.ranges.call.end)).toBe('open_file');
    expect(recognize('python', ` ${python}`)).toMatchObject({ ok:false,error:{code:'LAYOUT'} });
    const cs = manifest.examples['example.file-open.csharp'];
    expect(recognize('csharp',cs.replace('share:', 'access:'))).toMatchObject({ok:false,error:{code:'DUPLICATE'}});
  });
  it('clears prior results on edit and preserves the draft before an incompatible switch', () => {
    const valid = reduce(atlas,start(atlas),{type:'simulate',validateOnly:false});
    const edited = reduce(atlas, valid,{type:'edit',text:'arbitrary'});
    const next = reduce(atlas,edited,{type:'language',id:'example.file-open.rust'});
    expect(next).toBe(edited);
    expect(next).toMatchObject({draft:'arbitrary',stale:true,simulation:null});
    expect(JSON.stringify(next.study)).not.toContain('arbitrary');
  });
});

describe('publication and private data checks', () => {
  it('rejects mismatched assessments and uncited links', () => {
    const candidate = structuredClone({ pack: manifest.pack, ...manifest.records });
    candidate.learningSteps[0].check.claimId = 'claim.unknown';
    candidate.relationships[0].claimIds = ['claim.access-checks'];
    const errors = validateContentPack(candidate).diagnostics;
    expect(errors.some((item) => item.path.endsWith('.check.claimId'))).toBe(true);
    expect(errors.some((item) => item.path === candidate.relationships[0].id)).toBe(true);
  });
  it('migrates compatible v0 data and preserves a removed anchor with its component fallback', () => {
    const { revision: _, ...raw } = structuredClone(baseline);
    raw.study.artifacts['trace.retired'] = { bookmark:true, note:'stay local', fallback:'component.createfilew' };
    raw.study.context.selectedId='component.removed';
    expect(restore(atlas,{...raw,schemaVersion:0,digest:`sha256:${'a'.repeat(64)}`})).toMatchObject({
      ok:true,migrated:true,value:{revision:0,study:{context:{selectedId:atlas.startNode},artifacts:raw.study.artifacts}},
    });
  });
  it('fails closed on future, oversized, malformed, spoofed and prototype-bearing imports', () => {
    expect(restore(atlas,{...baseline,schemaVersion:2})).toEqual({ok:false,error:'newer'});
    expect(readImport(atlas,'a'.repeat(1024*1024+1))).toEqual({ok:false,error:'oversize'});
    expect(readImport(atlas,'{')).toEqual({ok:false,error:'invalid'});
    expect(restore(atlas,{...baseline,study:{...baseline.study,context:{...baseline.study.context,selectedId:'user.private'}}}).ok).toBe(false);
    expect(readImport(atlas,JSON.stringify(baseline).replace('{','{"__proto__":{"n":1},')).ok).toBe(false);
    expect(restore(atlas,{...baseline,draft:'ignored'}).ok).toBe(false);
  });
});
