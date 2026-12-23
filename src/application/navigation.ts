import { readActivity, type ActivityVisit } from './activity-link.ts';
import { atTrace, atlasFor, homeAtlas, inSequence, type Atlas } from '../domain/atlas.ts';
import type { Context } from '../domain/learning.ts';
import { validPart } from '../domain/reference.ts';
import { firstUse, validEntry } from '../domain/component-entry.ts';

export type Route = Pick<Context, 'route' | 'selectedId' | 'lessonId' | 'projection' | 'traceId' | 'tab' | 'apiPart' | 'entryId' | 'compareId'>;
export type RouteResult = { ok: true; value: Route; visit?:ActivityVisit } | { ok: false; error: string };
const tabs: Context['tab'][] = ['Overview', 'Links', 'Sources', 'Code'];

export function hashFor(root: Atlas, route: Route): string {
  const atlas=atTrace(root,route.traceId);
  const step = atlas.workflow.eventIds.indexOf(route.traceId) + 1;
  if (!atlas.indexed.has(route.selectedId) || atlas.indexed.get(route.lessonId)?.kind !== 'learning-step' ||
    !step || !['explore','learn','article','api','component'].includes(route.route) || !['layer','graph','matrix','sequence'].includes(route.projection) ||
    route.route==='component' && !validEntry(atlas,route.entryId,route.compareId) ||
    route.route==='api' && !validPart(atlas,route.apiPart??0) ||
    route.route==='article' && !atlas.directory.catalog ||
    route.projection==='sequence' && !atlas.hasSequence ||
    !tabs.includes(route.tab)) return '';
  const entry=route.route==='component'?route.entryId:undefined;
  return '#/' + route.route + '/' + (entry??route.selectedId) + '?workflow=' + atlas.workflow.id +
    '&view=' + route.projection + '.' + route.tab.toLowerCase() + '&step=' + step + '&lesson=' + route.lessonId +
    (route.route==='api'&&route.apiPart?'&part='+route.apiPart:'')+
    (entry&&route.selectedId!==entry?'&inspect='+route.selectedId:'')+
    (entry&&route.compareId?'&compare='+route.compareId:'');
}

export function parseHash(root: Atlas, hash: string): RouteResult {
  const invalid = { ok: false, error: 'Unknown location' } as const;
  if (['#/file-open','#learning-preview','#architecture-workspace','#top',''].includes(hash)) {
    const atlas = hash==='#top' || !hash ? homeAtlas(root) : atlasFor(root,root.pack.entryWorkflowId);
    return { ok: true, value: {
      route: hash === '#learning-preview' ? 'learn' : 'explore',
      selectedId: atlas.startNode, lessonId: atlas.entry.id, traceId: atlas.workflow.rootEventId,
      projection: 'layer', tab: 'Overview',
    } };
  }
  if (hash.length > 700) return invalid;
  const destination=readActivity(root.directory,hash);
  if(destination){
    const {topic,component,trace,visit}=destination;
    const target=atlasFor(root,topic);
    const traceId=trace??target.events.find(event=>event.componentId===component)?.id??target.workflow.rootEventId;
    if(!target.indexed.has(component)||!target.workflow.eventIds.includes(traceId))return invalid;
    // Persist only the regular workbench context under the dialog.
    return {ok:true,visit,value:{
      selectedId:component,traceId,lessonId:target.entry.id,route:'explore',projection:'layer',tab:'Overview',
    }};
  }
  const parts = /^#\/(explore|learn|article|api|component)\/([a-z0-9.-]{1,120})(?:\?([a-z0-9.=&-]+))?$/.exec(hash);
  if(parts?.[1]==='article'&&!root.directory.catalog) return invalid;
  const requestedId = parts?.[2];
  if (!requestedId) return invalid;
  const entryId=parts?.[1]==='component'?requestedId:undefined;
  const params = new URLSearchParams(parts[3]);
  const inspected=params.get('inspect')??requestedId;
  const compareId=params.get('compare')??undefined;
  const entity = root.directory.index.get(inspected);
  if (!entity) return { ok: false, error: 'Unknown or retired atlas item' };
  const seen = new Set<string>();
  for (const [key, value] of params) {
    if ((!['workflow','view','step','lesson'].includes(key) && !(key==='part'&&parts?.[1]==='api')
        && !(entryId&&(key==='inspect'||key==='compare'))) || seen.has(key) || !value) return invalid;
    seen.add(key);
  }
  const workflow = params.get('workflow') ?? (entryId?firstUse(root.directory,entryId):root.directory.members.get(requestedId)?.[0]);
  if (!workflow || !root.directory.slices.has(workflow)) return { ok: false, error: 'Unknown workflow' };
  const atlas = atlasFor(root,workflow);
  const part=params.get('part');
  if(parts?.[1]==='api'&&(!validPart(atlas,Number(part)) || part!==null&&!/^[1-9][0-9]?$/.test(part)))return invalid;
  if (!atlas.indexed.has(inspected) || entryId&&!validEntry(atlas,entryId,compareId)) return invalid;
  // A short API link names only the topic. Align its context with the call.
  // A saved full location can deliberately inspect another item or the topic itself.
  const selectedId = parts?.[1]==='api' && requestedId===workflow && !params.has('view')
    ? atlas.labAnchor : inspected;
  const [projection, panel = 'overview', ...extra] = (params.get('view') ?? (atlas.hasSequence && inSequence(atlas,selectedId)?'sequence':'layer')).split('.');
  const tab = tabs.find((name) => name.toLowerCase() === panel);
  if (extra.length || !tab || projection !== 'layer' && projection !== 'graph' && !(projection==='sequence' && atlas.hasSequence)
      && !(projection==='matrix' && params.get('view')?.includes('.'))) return invalid;
  const lessonId = params.get('lesson') ?? (entity.kind === 'learning-step' ? entity.id : atlas.entry.id);
  if (atlas.indexed.get(lessonId)?.kind !== 'learning-step') return { ok: false, error: 'Unknown lesson' };
  const step = params.get('step');
  if (step && !/^[1-9][0-9]{0,2}$/.test(step)) return invalid;
  const traceId = step ? atlas.workflow.eventIds[Number(step)-1] : entity.kind === 'trace-event' ? entity.id
    : atlas.events.find((e) => e.componentId === selectedId || e.relationshipId === selectedId)?.id ?? atlas.workflow.rootEventId;
  if (!traceId) return { ok: false, error: 'Unknown trace step' };
  return { ok: true, value: {
    route: entryId?'component':parts?.[1] === 'learn' ? 'learn' : parts?.[1] === 'article' ? 'article' : parts?.[1] === 'api' ? 'api' : 'explore',
    ...(entryId?{entryId}:{}),...(compareId?{compareId}:{}),
    ...(part?{apiPart:Number(part)}:{}),
    selectedId, projection, lessonId, traceId, tab,
  } };
}

// A trace tick or adjustment updates the current entry. Opening another
// destination should be reversible even when the two panes share a hash.
export function navigationMode(before: Context, after: Context, traceMovement = false) {
  if (before.route !== after.route || before.pane !== after.pane || before.projection !== after.projection
    || before.entryId!==after.entryId || before.compareId!==after.compareId
    || before.lessonId !== after.lessonId || before.lower !== after.lower) return 'push';
  if (traceMovement) return 'replace';
  return before.selectedId !== after.selectedId || before.tab !== after.tab ? 'push' : 'replace';
}
