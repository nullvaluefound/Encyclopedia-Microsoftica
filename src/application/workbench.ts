import { anchorable, atlasFor, atTrace, topicOf, inSequence, filteredView, type Atlas, type Filters } from '../domain/atlas.ts';
import { findWalk, nextWalkKey, resolveWalk, walkSchema, type Walk } from '../domain/saved-walk.ts';
import { savedScene } from '../domain/stories.ts';
import { recalled, type Recall } from '../domain/trace-drill.ts';
import { defaults, fitsNote, fitsLibrary, initialStudy, type Preferences, mark, progress, type Artifact, type Context, type Study } from '../domain/learning.ts';
import { simulate, simulateLab, type LabResult, type Simulation } from '../domain/simulation/engine.ts';
import { outcomes } from '../domain/results.ts';
import { withSharing, mappedText, recognize, readLab, renderLab, withInput, type Diagnostic } from '../domain/simulation/recognizer.ts';
import type { RouteResult } from './navigation.ts';
import type { TeachingLink } from '../domain/content/file-open.ts';
import { validPart } from '../domain/reference.ts';
import { validEntry } from '../domain/component-entry.ts';
import { remember, replay, type History } from './run-history.ts';
import { byteLimit, type Language } from '../domain/simulation/recognizer.ts';
import { labLanguages, type Program } from '../domain/content/catalog-schema.ts';
import { listing, runProgram } from '../domain/simulation/program.ts';
import { rememberRun, type LabRuns } from './program-runs.ts';
import { changeProgram, moveProgram, type ProgramDraft, type Direction } from './program-history.ts';

type Scratch = {
  exampleId:string; draft:string; simulation:Simulation|null; labResult:LabResult|null; diagnostic:Diagnostic|null; stale:boolean;
};
export type State = {
  labRuns:LabRuns;
  programDrafts: Partial<Record<Program['id'],ProgramDraft>>;
  runs: History;
  study: Study; traceMovement: boolean; playing: boolean; reduced: boolean; discrete: boolean; speed: number;
  announcement: string; invalid: string; deepLink: boolean; timerKey: number; generation: number;
  buffers: Record<string,Scratch>; labResult:LabResult|null; draft: string; simulation: Simulation | null; diagnostic: Diagnostic | null; revision: number; stale: boolean;
};
export type ExperimentValues={argument:string;factor?:string};
export type Intent =
  | { type: 'topic'; id:string; selectedId?:string; route?:Context['route']; pane?:Context['pane']; tab?:Context['tab']; lessonId?:string; apiPart?:number }
  | { type: 'api-part'; index:number }
  | { type: 'compare-entry'; topic:string|undefined }
  | { type: 'preferences'; changes:Partial<Preferences> }
  | { type: 'option'; index:number }
  | { type: 'model' }
  | { type: 'lab-preset'; id:string; label:string; replace?:boolean; language?:Language; values?:ExperimentValues|undefined }
  | { type: 'argument'; value:string }
  | { type: 'factor'; value:string }
  | { type: 'location'; route: RouteResult; fromSearch?:boolean }
  | { type: 'history'; context: Context }
  | { type: 'navigate'; route: Context['route'] }
  | { type: 'select'; id: string; sources?: boolean; preservePane?: boolean }
  | { type: 'return'; index: number }
  | { type: 'pane'; pane: Context['pane'] }
  | { type: 'reflow'; pane: Context['pane'] }
  | { type: 'tab'; tab: Context['tab'] }
  | { type: 'view'; projection: Context['projection'] }
  | { type: 'expand' }
  | { type: 'reveal'; id: string }
  | { type: 'filters'; filters: Filters; moveTo?: string }
  | { type: 'motion'; reduced: boolean }
  | { type: 'discrete' } | { type: 'play' } | { type: 'pause' }
  | { type: 'speed'; speed: number }
  | { type: 'step'; index: number; timerKey?: number; reveal?: boolean }
  | { type: 'edit'; text: string }
  | { type: 'language'; id: string; replace?: boolean }
  | { type: 'simulate'; validateOnly: boolean }
  | { type: 'replay'; index:number }
  | { type: 'forget-runs' }
  | { type: 'program-edit'; id: Program['id']; language: Language; text: string; initialLanguage?: Language }
  | { type: 'program-history'; id: Program['id']; direction: Direction }
  | { type: 'program-check'; id: Program['id']; language?:Language }
  | { type: 'clear-lab-runs'; id: Program['id'] }
  | { type: 'practice' }
  | { type:'trace-goal'; id:string; mastery:Recall }
  | { type: 'explain'; point: TeachingLink }
  | { type: 'lesson'; id: string }
  | { type: 'answer'; index: number }
  | { type: 'review'; id: string; index: number }
  | { type:'save-route'; walk:Walk }
  | { type:'route-note'; id:string; note:string }
  | { type:'remove-route'; id:string }
  | { type: 'artifact'; id: string; note?: string; toggle?: boolean }
  | { type: 'remove-orphan'; id: string }
  | { type: 'relink'; id: string; destination: string }
  | { type: 'restore'; study: Study };

export function start(atlas: Atlas, study = initialStudy(atlas), reduced = false): State {
  const path = atTrace(atlas,study.context.traceId);
  return {
    buffers:{},runs:{},labRuns:{},programDrafts:{},labResult:null, study, traceMovement: false, playing: false, reduced, discrete: false, speed: 1, announcement: '', invalid: '', deepLink: false,
    timerKey: 0, generation: 0, draft: path.examples[study.context.exampleId] ?? '', simulation: null, diagnostic: null, revision: 0, stale: false,
  };
}

export function switchText(atlas: Atlas, state: State, id: string) {
  const prior = atlas.example(state.study.context.exampleId);
  if(atlas.chapter) {
    const {lab} = atlas.chapter;
    const input = readLab(lab,prior.language,state.draft);
    return input.ok ? {ok:true as const,value:renderLab(lab,atlas.example(id).language,input.ir.argument,input.ir.factor)} : input;
  }
  const parsed = recognize(prior.language, state.draft);
  if (!parsed.ok) return parsed;
  const next = atlas.example(id);
  const value = mappedText(next.language, atlas.examples[id] ?? '', parsed.value);
  return { ok: true, value } as const;
}

export function replacementReason(atlas: Atlas, state: State, id: string) {
  const next = switchText(atlas, state, id);
  if (next.ok) return next.value ? '' : 'This mapping is unavailable. Keep this draft or restore the destination example.';
  const issue = next.error;
  if(atlas.chapter) return `Line ${issue.line}, column ${issue.column} · ${issue.message} Switching now will replace your draft with the starter example.`;
  return `Line ${issue.line}, column ${issue.column} · ${issue.message} The file name, read and sharing arguments will reset to the starter example. Your current draft will be lost.`;
}

function trail(c: Context) {
  const { selectedId, traceId, lessonId } = c;
  return [...c.trail.slice(-23), { selectedId, traceId, lessonId }];
}

export function hasDraft(atlas:Atlas,state:State) {
  if(atlas.directory.catalog?.programs.some(program=>{
    const draft=state.programDrafts[program.id];
    return draft&&draft.text!==listing(program,draft.language,program.starter);
  }))return true;
  const active = atTrace(atlas,state.study.context.traceId);
  return active.examples[state.study.context.exampleId]!==state.draft || Object.entries(state.buffers).some(([id,b])=>
    atlasFor(atlas,id).examples[b.exampleId]!==b.draft);
}
// Resolve the active or parked draft in the requested language, defaulting to the editor.
// Merely visiting the story, map, article or sources never applies a preset.
export function labPreset(path:Atlas,state:State,label:string,requested?:Language,values?:ExperimentValues) {
  const slice=path.directory.slices.get(path.workflow.id);
  if(!slice)return;
  const option=values?undefined:outcomes(slice).find(o=>o.label===label);
  if(!option&&!values)return;
  const active=atTrace(path,state.study.context.traceId);
  const same=active.workflow.id===path.workflow.id;
  const prior=same?state:state.buffers[path.workflow.id];
  const exampleId=same?state.study.context.exampleId:state.buffers[path.workflow.id]?.exampleId;
  const language=requested??(exampleId?path.example(exampleId).language:active.example(state.study.context.exampleId).language);
  const target=path.records.languageExamples.find(row=>row.language===language);
  if(!target)return;
  let text:string|undefined;
  if(values){
    // Only accept an exact round trip through a bounded numeric model.
    const lab=path.chapter?.lab;
    if(!lab?.calculation)return;
    text=renderLab(lab,language,values.argument,values.factor);
    const parsed=readLab(lab,language,text);
    if(!parsed.ok||parsed.ir.argument!==values.argument||parsed.ir.factor!==values.factor)return;
  }else if(option){
    text='share' in option?withSharing(language,path.examples[target.id]??'',option.share):
      path.chapter&&renderLab(path.chapter.lab,language,option.value);
  }
  if(!text)return;
  const conflict=!!prior&&(prior.draft!==text||exampleId!==target.id)&&(
    !exampleId||path.examples[exampleId]!==prior.draft||!!prior.labResult||!!prior.simulation||!!prior.diagnostic||prior.stale
  );
  return {label:option?.label??label,text,conflict,language,exampleId:target.id,previous:exampleId&&path.example(exampleId).title};
}

export function reduce(root: Atlas, state: State, action: Intent): State {
  const { study } = state;
  const c = study.context;
  const atlas = atTrace(root,c.traceId);
  const current = atlas.workflow.eventIds.indexOf(c.traceId);
  const paused = { ...state, playing: false, timerKey: state.timerKey + 1 };
  const update = (changes: Partial<Context>, base = paused): State => {
    const context={...c,...changes};
    if(context.route!=='component'){
      delete context.entryId;
      delete context.compareId;
    }else if(!context.compareId)delete context.compareId;
    if(context.route!=='api'||!context.apiPart)delete context.apiPart;
    return {...base,traceMovement:false,invalid:'',study:{...base.study,context}};
  };
  const visit = (id: string, changes: Partial<Context> = {}, base = paused) =>
    update({ selectedId: id, trail: id === c.selectedId ? c.trail : trail(c), tab: 'Overview', ...changes }, base);
  // Keep one private in-memory buffer per path. Nothing from this cache is
  // carried across a restore, written to storage or placed into a route.
  const travel = (dest:Atlas, changes:Partial<Context>, deepLink=false):State => {
    const same = dest.workflow.id===atlas.workflow.id;
    const base = same ? c : initialStudy(dest).context;
    const load = state.buffers[dest.workflow.id];
    const language = atlas.example(c.exampleId).language;
    const exampleId = same ? c.exampleId : load?.exampleId ??
      dest.records.languageExamples.find(x=>x.language===language)?.id ?? base.exampleId;
    const next = update({...base,...changes,apiPart:changes.apiPart,exampleId,
      ...(changes.route==='component'?{entryId:changes.entryId,compareId:changes.compareId}:{})},{...paused,deepLink,announcement:''});
    if (same) return next;
    const buffers = {...state.buffers,[atlas.workflow.id]:{exampleId:c.exampleId,draft:state.draft,
      simulation:state.simulation,labResult:state.labResult,diagnostic:state.diagnostic,stale:state.stale}};
    delete buffers[dest.workflow.id];
    return {...next,buffers,revision:state.revision+1,draft:load?.draft ?? dest.examples[exampleId] ?? '',
      simulation:load?.simulation ?? null,labResult:load?.labResult ?? null,diagnostic:load?.diagnostic ?? null,
      stale:load?.stale ?? false};
  };
  const activate = (index: number, automatic: boolean, reveal: boolean) => {
    const event = atlas.events[index];
    if (!event) return state;
    const atBoundary = atlas.node(event.componentId).componentType === 'boundary';
    const announcement = automatic && !atBoundary ? '' : `Step ${index+1} of ${atlas.events.length}. ${event.summary}`;
    return { ...visit(event.componentId, {
      traceId: event.id, trail: automatic || (event.id === c.traceId && event.componentId === c.selectedId) ? c.trail : trail(c),
      ...(c.projection==='graph' && c.expanded && !Object.values(c.filters).some(Boolean) ? {graphId:event.componentId} : {}),
      ...(reveal ? { pane: 'trace', lower: 'trace' } : {}),
    }, { ...paused, announcement, playing: automatic && index < atlas.events.length - 1 }), traceMovement: true };
  };
  switch (action.type) {
    case 'compare-entry':
      return c.route==='component' && validEntry(atlas,c.entryId,action.topic)?update({compareId:action.topic}):state;
    case 'api-part':
      return c.route==='api'&&validPart(atlas,action.index)?update({apiPart:action.index}):state;
    case 'preferences': {
      const preferences = {...defaults,...study.preferences,...action.changes};
      return {...paused,study:{...study,preferences}};
    }
    case 'lab-preset': {
      if(!atlas.directory.slices.has(action.id))return state;
      const dest=atlasFor(root,action.id);
      const target=labPreset(dest,state,action.label,action.language,action.values);
      if(!target||target.conflict&&!action.replace)return state;
      const opened=reduce(root,state,{type:'topic',id:action.id,selectedId:dest.labAnchor,pane:'simulation'});
      const next=opened.study.context.exampleId===target.exampleId?opened:
        reduce(root,opened,{type:'language',id:target.exampleId,replace:true});
      return target.text===next.draft?next:reduce(root,next,{type:'edit',text:target.text});
    }
    case 'topic': {
      if(!atlas.directory.slices.has(action.id)) return state;
      const dest = atlasFor(root,action.id);
      if(action.route==='api'&&!validPart(dest,action.apiPart??0))return state;
      const selectedId = action.selectedId ?? dest.startNode;
      const item = dest.indexed.get(selectedId);
      if(action.route==='component'&&!validEntry(dest,selectedId))return state;
      if(!item || action.lessonId && dest.indexed.get(action.lessonId)?.kind!=='learning-step') return state;
      const graphId = dest.componentOf(item) ?? dest.startNode;
      const pane = action.pane ?? (action.selectedId ? 'context' : 'architecture');
      const selectedStep = item.kind==='learning-step' ? item : undefined;
      const traceId = item.kind==='trace-event' ? item.id : selectedStep?.eventId ??
        (action.selectedId && dest.events.find(e=>e.componentId===graphId)?.id || dest.workflow.rootEventId);
      return travel(dest,{
        ...initialStudy(dest).context,route:action.route ?? 'explore',selectedId,graphId,traceId,pane,apiPart:action.apiPart,
        ...(action.route==='component'?{entryId:selectedId}:{}),
        ...(!inSequence(dest,selectedId)?{projection:'layer'}:{}),
        lessonId:action.lessonId ?? selectedStep?.id ?? dest.entry.id,tab:action.tab ?? 'Overview',
        ...(pane==='trace' || pane==='simulation' ? {lower:pane} : {}),
        trail:dest.workflow.id===atlas.workflow.id && selectedId===c.selectedId ? c.trail : trail(c),
      });
    }
    case 'history':
      // Restore the view from this tab, leaving the current editor and study
      // achievements intact. History never carries text or simulation output.
      return travel(atTrace(root,action.context.traceId),action.context);
    case 'restore': return { ...start(atlas, action.study, state.reduced), timerKey: paused.timerKey,
      revision: state.revision + 1, generation: state.generation + 1 };
    case 'location': {
      if (!action.route.ok) return { ...paused, invalid: action.route.error, deepLink: false };
      const link = action.route.value;
      const dest = atTrace(root,link.traceId);
      const entity = dest.get(link.selectedId);
      const graphId = dest.componentOf(entity) ?? dest.startNode;
      const ancestor = entity.kind === 'relationship' ? entity.fromId : dest.workflow.id;
      return travel(dest,{
        ...link, graphId, expanded: true, filters: {},
        pane: action.route.visit?.type==='timeline'?'trace':link.route === 'explore' ? 'context' : 'architecture',
        ...(action.route.visit?.type==='timeline'?{lower:'trace'}:{}),
        trail: action.fromSearch?trail(c):link.selectedId === ancestor ? [] : [{ selectedId: ancestor, lessonId: link.lessonId, traceId: link.traceId }],
      }, true);
    }
    case 'navigate': {
      if(action.route==='component')return validEntry(atlas,c.selectedId)
        ?update({route:'component',entryId:c.selectedId,compareId:undefined,pane:'architecture'}, {...paused,deepLink:false}):state;
      if(action.route!=='api')return update({ route: action.route, pane: 'architecture' }, { ...paused, deepLink: false });
      if(!validPart(atlas,0))return state;
      const id=atlas.labAnchor;
      return visit(id,{route:'api',pane:'architecture',graphId:id,apiPart:undefined,
        traceId:atlas.events.find(e=>e.componentId===id)?.id??c.traceId,
        ...(c.projection==='sequence'&&!inSequence(atlas,id)?{projection:'layer'}:{}),
      },{...paused,deepLink:false});
    }
    case 'select': {
      const item = atlas.indexed.get(action.id);
      if (!item) {
        const id = topicOf(atlas,action.id);
        if (!id) return { ...paused, invalid:'Unknown or retired atlas item' };
        return reduce(root,state,{type:'topic',id,selectedId:action.id,tab:action.sources?'Sources':'Overview'});
      }
      const sourceId = atlas.componentOf(item);
      return visit(item.id, {
        tab: action.sources ? 'Sources' : 'Overview',
        ...(c.projection==='sequence'&&!inSequence(atlas,item.id)?{projection:'layer'}:{}),
        ...(item.kind === 'trace-event' ? { traceId: item.id } : {}),
        ...(sourceId && c.projection === 'graph' && !action.preservePane
          ? { graphId: sourceId, expanded: true } : {}),
        ...(action.preservePane ? {} : { pane: 'context' }),
      });
    }
    case 'return': {
      const prior = c.trail[action.index];
      if (!prior) return state;
      const dest = atTrace(root,prior.traceId);
      return travel(dest,{ ...prior, tab: 'Overview', pane: 'context',
        ...((atlas!==dest||c.projection==='sequence')&&!inSequence(dest,prior.selectedId)?{projection:'layer'}:{}),
        graphId: dest.componentOf(dest.get(prior.selectedId)) ?? dest.startNode,
        trail: c.trail.slice(0, action.index) });
    }
    case 'reflow': {
      // The full-map trace has its own controls while the workpad can
      // still hold an editor. Stack it onto the ordinary trace on resize.
      if(action.pane==='trace'&&c.lower!=='trace')return update({pane:'trace',lower:'trace'},paused);
      return action.pane===c.pane?state:update({pane:action.pane},state);
    }
    case 'pane': return update({ pane: action.pane,
      ...(action.pane === 'simulation' || action.pane === 'trace' ? { lower: action.pane } : {}),
    }, action.pane === 'trace' ? state : paused);
    case 'tab': return update({ tab: action.tab });
    case 'view': {
      if(action.projection==='sequence' && !atlas.hasSequence)return state;
      const selected = atlas.get(c.selectedId);
      return update({ route: 'explore', pane: 'architecture', projection: action.projection,
        graphId: atlas.componentOf(selected) ?? c.graphId, expanded: c.expanded || selected.kind === 'relationship' });
    }
    case 'expand': return update({ expanded: !c.expanded });
    case 'reveal': return update({ graphId: action.id, filters: {}, expanded: true, route: 'explore', pane: 'architecture',
      ...(c.projection==='sequence'&&(!inSequence(atlas,c.selectedId)||!inSequence(atlas,action.id))?{projection:'layer'}:{}) });
    case 'filters': {
      const changes={filters:action.filters,projection:filteredView(atlas,c.projection,action.filters)};
      return action.moveTo ? visit(action.moveTo,changes) : update(changes);
    }
    case 'motion': return { ...paused, reduced: action.reduced };
    case 'discrete': return { ...paused, discrete: !state.discrete };
    case 'pause': return paused;
    case 'play': {
      if (state.playing || state.reduced || state.discrete || study.preferences?.reduceMotion) return state;
      return { ...activate(current === atlas.events.length - 1 ? 0 : current, false, false), playing: true };
    }
    case 'step': {
      if (action.timerKey !== undefined && (!state.playing || action.timerKey !== state.timerKey)) return state;
      return activate(action.index, action.timerKey !== undefined, !!action.reveal);
    }
    case 'speed': return [0.5,1,2].includes(action.speed) ? { ...state, speed: action.speed, timerKey: paused.timerKey } : state;
    case 'model': return atlas.chapter ? update({lower:'model',pane:'simulation'}) : state;
    case 'argument':
    case 'factor':
    case 'option': {
      const lab = atlas.chapter?.lab;
      if(!lab || (action.type!=='option' && (!lab.calculation || action.value.length>8))) return state;
      const value=action.type==='option'?lab.options[action.index]?.value:action.value;
      if(value===undefined)return state;
      const text=withInput(lab,atlas.example(c.exampleId).language,state.draft,value,action.type==='factor'?'factor':'argument');
      if(!text || text===state.draft)return state;
      return reduce(root,state,{type:'edit',text});
    }
    case 'edit': return { ...paused, draft: action.text, revision: state.revision + 1, diagnostic: null,
      stale: state.stale || !!state.simulation?.outcome || !!state.labResult?.outcome, simulation: null, labResult:null };
    case 'language': {
      if (atlas.indexed.get(action.id)?.kind !== 'language-example') return state;
      const mapped = action.replace ? { ok: true, value: atlas.examples[action.id] } : switchText(atlas, state, action.id);
      if (!mapped.ok || !mapped.value) return state;
      return update({ exampleId: action.id,
        ...(atlas.get(c.selectedId).kind==='language-example'?{selectedId:action.id}:{}),
      }, {
        ...paused, draft: mapped.value, simulation: null, labResult:null, stale: false, diagnostic: null, revision: state.revision + 1,
      });
    }
    case 'explain': {
      if (!state.simulation || (action.point === 'result' && !state.simulation.outcome)) return state;
      const {componentId,claimId,traceId} = atlas.explain(action.point);
      if (!traceId) return state;
      return visit(action.point === 'call' ? componentId : claimId, {
        traceId, trail: trail(c), ...(c.projection === 'graph' ? {graphId:componentId,expanded:true} : {}),
        ...(action.point === 'result' ? {pane:'context'} : {}),
      });
    }
    case 'program-edit': {
      const program=atlas.directory.catalog?.programs.find(lab=>lab.id===action.id);
      if(!program||!labLanguages.includes(action.language)||
        byteLimit(action.text)!==action.text.length)return state;
      const prior=state.programDrafts[program.id];
      // The starter can be opened from a language-specific search result.
      // Undo should return to what the editor displayed before its first edit.
      const language=action.initialLanguage&&labLanguages.includes(action.initialLanguage)
        ?action.initialLanguage:atlas.example(c.exampleId).language;
      const starter=prior??{language,text:listing(program,language,program.starter)};
      const next=changeProgram(prior,starter,{text:action.text,language:action.language});
      return {...paused,programDrafts:{...state.programDrafts,[program.id]:next}};
    }
    case 'program-history': {
      if(!atlas.directory.catalog?.programs.some(lab=>lab.id===action.id))return state;
      const next=moveProgram(state.programDrafts[action.id],action.direction);
      return next?{...paused,programDrafts:{...state.programDrafts,[action.id]:next}}:state;
    }
    case 'trace-goal': {
      if(action.id!==atlas.workflow.id||!atlas.directory.catalog||study.traceGoals?.[action.id]||!recalled(atlas,action.mastery))return state;
      return {...paused,study:{...study,traceGoals:{...study.traceGoals,[action.id]:true}}};
    }
    case 'clear-lab-runs': {
      if(!state.labRuns[action.id])return state;
      const labRuns={...state.labRuns};
      delete labRuns[action.id];
      return {...paused,labRuns};
    }
    case 'program-check': {
      const program=atlas.directory.catalog?.programs.find(lab=>lab.id===action.id);
      const draft=state.programDrafts[action.id];
      const key='workflow.'+action.id;
      const language=draft?.language??action.language;
      if(!program||!language||!labLanguages.includes(language))return state;
      const source=draft?.text??listing(program,language,program.starter);
      const run=runProgram(program,language,source,atlas.directory.digest);
      if(!run.ok)return state;
      const before=state.labRuns[action.id];
      const samples=rememberRun(before,run,language);
      const credit=run.won&&draft&&!study.programGoals?.[key];
      if(!credit&&before===samples)return state;
      return {...paused,labRuns:{...state.labRuns,[action.id]:samples},
        study:credit?{...study,programGoals:{...study.programGoals,[key]:true}}:study};
    }
    case 'forget-runs': {
      const runs={...state.runs};
      delete runs[atlas.workflow.id];
      return {...paused,runs};
    }
    case 'replay': {
      const row=state.runs[atlas.workflow.id]?.[action.index];
      if(!row)return state;
      const run=replay(atlas,c.exampleId,state.draft,row);
      if(!run)return state;
      const next=run.text===state.draft?state:reduce(root,state,{type:'edit',text:run.text});
      return reduce(root,next,{type:'simulate',validateOnly:false});
    }
    case 'practice':
    case 'simulate': {
      const practice=action.type==='practice';
      const task=atlas.directory.catalog?.practice[atlas.workflow.id.slice('workflow.'.length)];
      if(practice&&!task)return state;
      const validateOnly=!practice&&action.validateOnly;
      const record=(next:State,input:string):State=>{
        if(!task||task.answer!==input||next.study.practice?.[atlas.workflow.id])return next;
        return {...next,study:{...next.study,practice:{...next.study.practice,[atlas.workflow.id]:true}}};
      };
      if (atlas.chapter) {
        const result = simulateLab(atlas.chapter.lab,atlas.example(c.exampleId).language,state.draft,atlas.model,validateOnly);
        if (!result.ok) return {...paused,labResult:null,diagnostic:result.error};
        const next = {...paused,labResult:result.value,diagnostic:null,stale:false,
          runs:remember(state.runs,atlas.workflow.id,c.exampleId,result.value)};
        if (validateOnly || !result.value.outcome) return next;
        if (practice) {
          const calc=atlas.chapter.lab.calculation;
          if(calc&&'factor'in calc&&result.value.ir.factor!==String(calc.factor.initial))return next;
          return record(next,result.value.ir.argument);
        }
        const id = 'component.'+result.value.outcome.focus;
        const event = atlas.events.find(e=>e.componentId===id);
        return visit(id,{traceId:event?.id ?? atlas.workflow.rootEventId,lower:c.lower==='model'?'model':'simulation',
          ...(c.projection==='graph'?{graphId:id,expanded:true}:{}),
          ...(c.pane==='trace'?{pane:'simulation'}:{})},next);
      }
      const result = simulate(atlas.example(c.exampleId).language, state.draft, atlas.model, validateOnly);
      if (!result.ok) return { ...paused, simulation: null, diagnostic: result.error };
      const next = { ...paused, simulation: result.value, diagnostic: null, stale: false,
        runs:remember(state.runs,atlas.workflow.id,c.exampleId,result.value) };
      if(practice&&result.value.outcome)return record(next,result.value.ir.share);
      return validateOnly ? next : visit(atlas.startNode, { traceId: atlas.workflow.rootEventId, lower: 'simulation', ...(c.pane === 'trace' ? { pane: 'simulation' } : {}) }, next);
    }
    case 'lesson': {
      const id = topicOf(atlas,action.id);
      if (!id || atlas.get(action.id)?.kind!=='learning-step') return state;
      const lesson=atlas.lesson(action.id);
      if(id!==atlas.workflow.id) return reduce(root,state,{type:'topic',id,lessonId:lesson.id,selectedId:lesson.id,route:'learn',pane:'architecture'});
      return update({ lessonId: action.id, route: 'learn', pane: 'architecture',
        ...(atlas.chapter ? {traceId:lesson.eventId,selectedId:lesson.componentIds[0] ?? atlas.startNode,tab:'Overview',trail:trail(c)} : {}) });
    }
    case 'review':
    case 'answer': {
      const id=action.type==='review'?action.id:c.lessonId;
      const topic=topicOf(atlas,id);
      const step=atlas.directory.index.get(id);
      if (!topic||step?.kind!=='learning-step'||!Number.isInteger(action.index)||!step.check.choices[action.index]
        ||!progress(atlasFor(atlas,topic),study).available(step))return state;
      return { ...paused, study: mark(study, step, action.index) };
    }
    case 'save-route': {
      const check=walkSchema.safeParse(action.walk);
      if(!check.success||!atlas.directory.catalog)return state;
      const walk=check.data;
      if(!resolveWalk(atlas.directory,walk)||findWalk(study.artifacts,walk))return state;
      const id=nextWalkKey(study.artifacts);
      const artifacts={...study.artifacts,[id]:{bookmark:true,note:'',fallback:walk.origin,walk}};
      if(!fitsLibrary(atlas,artifacts))return state;
      return {...paused,study:{...study,artifacts}};
    }
    case 'route-note':
    case 'remove-route': {
      const item=study.artifacts[action.id];
      if(!item?.walk)return state;
      const artifacts={...study.artifacts};
      if(action.type==='remove-route')delete artifacts[action.id];
      else{
        if(!fitsNote(action.note))return state;
        artifacts[action.id]={...item,note:action.note};
        if(!fitsLibrary(atlas,artifacts))return state;
      }
      return {...paused,study:{...study,artifacts}};
    }
    case 'artifact': {
      const {id}=action;
      const item = savedScene(atlas.directory,id)?.event??atlas.directory.index.get(id);
      if (!item || !anchorable(item)) return state;
      const artifacts = { ...study.artifacts };
      const old = artifacts[id];
      if (action.note !== undefined && !fitsNote(action.note)) return state;
      const value: Artifact = {
        bookmark: action.toggle ? !old?.bookmark : old?.bookmark ?? false, note: action.note ?? old?.note ?? '',
        fallback: old ? old.fallback : atlas.componentOf(item) ?? null,
      };
      if (!value.bookmark && !value.note) delete artifacts[id];
      else artifacts[id] = value;
      if (!fitsLibrary(atlas,artifacts)) return state;
      return { ...paused, study: { ...study, artifacts } };
    }
    case 'remove-orphan': {
      if (atlas.directory.index.has(action.id) || savedScene(atlas.directory,action.id) || study.artifacts[action.id]?.walk || !study.artifacts[action.id]) return state;
      const artifacts = { ...study.artifacts };
      delete artifacts[action.id];
      return { ...paused, study: { ...study, artifacts } };
    }
    case 'relink': {
      if(savedScene(atlas.directory,action.id))return state;
      const artifacts = { ...study.artifacts };
      const previous = artifacts[action.id];
      const item = atlas.directory.index.get(action.destination);
      if (!previous || !item || !anchorable(item) || artifacts[item.id]) return state;
      if(previous.walk&&resolveWalk(atlas.directory,previous.walk))return state;
      delete artifacts[action.id];
      artifacts[item.id] = { bookmark:previous.bookmark,note:previous.note, fallback: atlas.componentOf(item) ?? null };
      if(!fitsLibrary(atlas,artifacts))return state;
      return { ...paused, study: { ...study, artifacts } };
    }
    default: {
      const exhaustive: never = action;
      return exhaustive;
    }
  }
}
