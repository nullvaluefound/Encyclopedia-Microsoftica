import type { ActivityVisit } from '../../application/activity-link.ts';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useReducer, useRef, useState, type ComponentType, type Dispatch } from 'react';
import type { EditorProps, Environment, GraphProps, Snapshot } from '../../application/ports.ts';
import { hashFor, navigationMode, parseHash, type RouteResult } from '../../application/navigation.ts';
import { hasDraft, reduce, start, type Intent, type State } from '../../application/workbench.ts';
import { atlasFor, atTrace, type Atlas } from '../../domain/atlas.ts';
import { initialStudy, type Study } from '../../domain/learning.ts';

type EditorModule = {default:ComponentType<EditorProps>};
export interface EditorSource {
  current():EditorModule|undefined|null;
  load():Promise<EditorModule|null>;
}

export interface ShellProps {
  atlas: Atlas; env: Environment; initial: Snapshot;
  editor: EditorSource; Graph: ComponentType<GraphProps>;
  opening?: State['study']['context'];
  openingFocus?: string;
}
type Session = ShellProps & {
  launch:{serial:number;visit:ActivityVisit|undefined};
  openLink(route:Extract<RouteResult,{ok:true}>):void;
  landing:boolean;
  needsBackup:boolean; exported():void;
  state: State; dispatch: Dispatch<Intent>; current: State['study']['context']; active: number;
  locationFailed: boolean; saved: Snapshot; saving: boolean; dirty: boolean; replace(study: Study | null | 'reload'): Promise<boolean>;
};
const context = createContext<Session | null>(null);
export const SessionProvider = context.Provider;

export function useBench() {
  const session = useContext(context);
  if (!session) throw new Error('Workbench provider is missing.');
  return session;
}

function initialState({ atlas, initial, env, opening }: ShellProps) {
  const hash = env.readHash();
  const chosen = hash==='#/file-open' ? atlasFor(atlas,atlas.pack.entryWorkflowId) : atlas;
  const base = start(chosen, initial.data?.study, env.reduced());
  if(opening){
    const dest=atTrace(atlas,opening.traceId);
    const language=atTrace(atlas,base.study.context.traceId).example(base.study.context.exampleId).language;
    const exampleId=dest.records.languageExamples.find(e=>e.language===language)?.id??opening.exampleId;
    return start(dest,{...base.study,context:{...opening,exampleId}},env.reduced());
  }
  if (hash==='#/file-open' && !initial.data) return base;
  if (!hash || (initial.data && hash === hashFor(atlas, base.study.context))) return base;
  return reduce(atlas, base, { type: 'location', route: parseHash(atlas, hash) });
}

export function useSession(props: ShellProps): Session {
  const { atlas, env, initial } = props;
  const [state, send] = useReducer((s: State, action: Intent) => reduce(atlas, s, action), props, initialState);
  const [entry]=useState(()=>!props.opening&&!initial.data&&!env.readHash()?state.study.context:undefined);
  // Each address is consumed once. A new visit to the same dialog must
  // construct the requested view even if its topic and hash are identical.
  const [launch,arrive]=useState(()=>{
    const parsed=props.opening?null:parseHash(atlas,env.readHash());
    const visit=parsed?.ok?parsed.visit:undefined;
    return {serial:visit?1:0,visit};
  });
  const replacing = useRef(false);
  const reflow=useRef(false);
  const interrupted = useRef(false);
  const dispatch = useCallback((action: Intent) => {
    if (!replacing.current || action.type === 'motion' || action.type === 'pause') {
      if(action.type==='reflow')reflow.current=true;
      send(action);
    }
  }, []);
  const [locationFailed, warn] = useState(false);
  const writeLocation = useCallback((...args: Parameters<Environment['changeHash']>) => {
    warn(!env.changeHash(...args));
  }, [env]);
  const [saved, setSaved] = useState(initial);
  const [backedUp,backup]=useState(state.study);
  // A successful local commit is a backup too. Do not warn about a tab
  // conflict or a lost connection until there is new personal work at risk.
  const unprotected=(
    state.study.attempts!==backedUp.attempts||state.study.artifacts!==backedUp.artifacts||
    state.study.preferences!==backedUp.preferences||state.study.practice!==backedUp.practice||
    state.study.programGoals!==backedUp.programGoals||state.study.traceGoals!==backedUp.traceGoals
  );
  const needsBackup=unprotected&&saved.mode!=='durable'&&saved.mode!=='migrated';
  useLayoutEffect(()=>{
    if(!unprotected)return;
    const caution=(event:BeforeUnloadEvent)=>{
      event.preventDefault();
      if(typeof event.returnValue==='string')event.returnValue='Export your learning state before leaving.';
    };
    window.addEventListener('beforeunload',caution);
    return ()=>window.removeEventListener('beforeunload',caution);
  },[unprotected]);
  const [saving, setSaving] = useState(false);
  const last = useRef(state.study);
  const fromOpening=useRef(!!props.opening);
  const version = useRef(0);
  const current = state.study.context;
  const path = atTrace(atlas,current.traceId);
  const active = path.workflow.eventIds.indexOf(current.traceId);
  const dirty = hasDraft(path,state);
  useEffect(() => env.onReduced((reduced) => dispatch({ type: 'motion', reduced })), [env, dispatch]);
  const historyVisit = useRef(false);
  const searchVisit=useRef(false);
  function openLink(route:Extract<RouteResult,{ok:true}>){
    if(replacing.current)return;
    searchVisit.current=true;
    arrive(old=>({serial:old.serial+1,visit:route.visit}));
    dispatch({type:'location',route,fromSearch:true});
  }
  useLayoutEffect(() => {
    const initialView = last.current.context;
    const hash = env.readHash();
    if (!hash || parseHash(atlas, hash).ok) {
      writeLocation(hash || fromOpening.current ? hashFor(atlas, initialView) : '', initialView, 'replace');
    }
    return env.onHash((address, context) => {
      if (replacing.current) { interrupted.current = true; return; }
      const route = parseHash(atlas, address);
      arrive(old=>({serial:old.serial+1,visit:!context&&route.ok?route.visit:undefined}));
      historyVisit.current = !!context || route.ok;
      dispatch(context ? { type: 'history', context } : { type: 'location', route });
    });
  }, [env, atlas, dispatch, writeLocation]);
  useEffect(() => env.repository.subscribe(() => {
    setSaved((old) => ({ ...old, mode: 'conflict', message: 'Another tab changed the saved version. Export this session before reloading.' }));
    dispatch({ type: 'pause' });
  }), [env, dispatch]);
  useEffect(() => {
    if (!state.playing || state.reduced || state.discrete) return;
    function hidden(){if(document.hidden)dispatch({type:'pause'});}
    if(document.hidden){hidden();return;}
    document.addEventListener('visibilitychange',hidden);
    const cancel=env.later(() => dispatch({ type: 'step', index: active + 1, timerKey: state.timerKey }), 2300 / state.speed);
    return ()=>{cancel();document.removeEventListener('visibilitychange',hidden);};
  }, [active, env, dispatch, state.playing, state.timerKey, state.speed, state.reduced, state.discrete]);
  useLayoutEffect(() => {
    if (state.study === last.current && !fromOpening.current) return;
    fromOpening.current=false;
    const prior = last.current;
    last.current = state.study;
    if (current !== prior.context && !state.invalid) {
      const mode = searchVisit.current?'push':historyVisit.current || reflow.current ? 'replace' : navigationMode(prior.context, current, state.traceMovement);
      writeLocation(hashFor(atlas, current), current, mode);
      historyVisit.current = false;
      reflow.current=false;
      searchVisit.current=false;
    }
    const write = ++version.current;
    setSaving(true);
    env.repository.save(state.study).then((result) => {
      if(result.ok&&result.snapshot.data&&(result.snapshot.mode==='durable'||result.snapshot.mode==='migrated')){
        backup(result.snapshot.data.study);
      }
      if (write === version.current) {
        const { snapshot } = result;
        setSaved(!result.ok && (snapshot.mode === 'durable' || snapshot.mode === 'migrated')
          ? { ...snapshot, mode: 'unsaved', message: snapshot.message || 'Save failed. Export your current work before leaving.' }
          : snapshot);
        setSaving(false);
      }
    }).catch(() => {
      if (write === version.current) {
        setSaved((old) => ({ ...old, mode: 'unsaved', message: 'Saving failed. Export your current work before leaving.' }));
        setSaving(false);
      }
    });
  }, [atlas, state.study, state.invalid, state.traceMovement, env, current, writeLocation]);

  async function replace(study: Study | null | 'reload') {
    if (replacing.current) return false;
    replacing.current = true;
    interrupted.current = false;
    version.current++;
    setSaving(true);
    try {
      const operation = study === 'reload' ? { ok: true, snapshot: await env.repository.load() }
        : await (study ? env.repository.replace(study) : env.repository.reset());
      const { snapshot } = operation;
      setSaved(snapshot);
      if (!operation.ok || study === 'reload' && snapshot.mode !== 'durable' && snapshot.mode !== 'migrated') return false;
      const restored = snapshot.data?.study ?? initialStudy(atlas);
      backup(restored);
      last.current = restored;
      historyVisit.current = false;
      interrupted.current = false;
      writeLocation(snapshot.data ? hashFor(atlas, restored.context) : '', restored.context, 'reset');
      arrive(old=>({serial:old.serial+1,visit:undefined}));
      send({ type: 'restore', study: restored });
      return true;
    } catch {
      setSaved((old) => ({ ...old, mode: 'unsaved', message: 'Replacement failed. Export your current work before leaving.' }));
      return false;
    } finally {
      if (interrupted.current) writeLocation(hashFor(atlas, current), current, 'replace');
      replacing.current = false;
      setSaving(false);
    }
  }

  return { ...props, launch, openLink, atlas:path, locationFailed, state, current, dispatch, active, saved, saving, dirty, replace,
    landing:entry===current, needsBackup, exported:()=>backup(state.study) };
}
