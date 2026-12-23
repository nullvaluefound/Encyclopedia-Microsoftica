import { createDirectory, compileDirectory, type Directory } from './content/catalog.ts';
import type { CanonicalRecord, ContentManifest } from './content/schemas.ts';
import { compareCanonical } from './content/ordering.ts';
import { coversFamilies, inputLinks, teachingLinks, type TeachingLink } from './content/file-open.ts';

export type Entity = CanonicalRecord;
export type Component = Extract<Entity, { kind: 'component' }>;
export type Edge = Extract<Entity, { kind: 'relationship' }>;
export type TraceEvent = Extract<Entity, { kind: 'trace-event' }>;
export type Lesson = Extract<Entity, { kind: 'learning-step' }>;
export type Example = Extract<Entity, { kind: 'language-example' }>;
export type Evidence = Exclude<Entity, { kind: 'source' }>;
export type Source = Extract<Entity, { kind: 'source' }>;
export type Filters = Partial<Record<'layer' | 'type' | 'trust' | 'applicability' | 'participation' | 'condition', string | undefined>>;
export const layers: Component['layer'][] = ['user-mode', 'native-api', 'trust-boundary', 'kernel-services', 'io-stack', 'completion', 'platform', 'services', 'infrastructure', 'hardware'];

export function title(entity: Entity) {
  switch (entity.kind) {
    case 'claim': return entity.statement;
    case 'glossary-term': return entity.term;
    case 'relationship': return entity.label;
    default: return entity.title;
  }
}
export function anchorable(entity: Entity | undefined) {
  return entity && ['component', 'relationship', 'trace-event', 'learning-step','workflow','glossary-term'].includes(entity.kind);
}

function buildAtlas(manifest: ContentManifest, directory: Directory, id: string) {
  const slice = directory.slices.get(id);
  if (!slice) throw new Error('Unknown topic');
  const { records, examples, label, chapter } = slice;
  const { pack } = manifest;
  const indexed = new Map<string, Entity>();
  for (const collection of Object.values(records)) for (const item of collection) indexed.set(item.id, item);
  // The composition root verifies all references and entry points before construction.
  const get = (id: string) => (indexed.get(id) ?? directory.index.get(id)) as Entity;
  const node = (id: string) => get(id) as Component;
  const edge = (id: string) => get(id) as Edge;
  const event = (id: string) => get(id) as TraceEvent;
  const lesson = (id: string) => get(id) as Lesson;
  const example = (id: string) => get(id) as Example;
  const workflow = get(slice.id) as Extract<Entity, { kind: 'workflow' }>;
  const events = workflow.eventIds.map(event);
  const explain = (key: TeachingLink) => {
    const [claimId, componentId] = teachingLinks[key];
    return { claimId, componentId, traceId: events.find((item) => item.componentId === componentId)?.id };
  };
  function mappedInput(traceId: string, selectedId: string) {
    const component = event(traceId).componentId;
    const inputs = inputLinks.filter((key) => teachingLinks[key][1] === component);
    return inputs.find((key) => teachingLinks[key][0] === selectedId) ?? inputs[0];
  }
  const entry = lesson(chapter ? records.learningSteps[0]?.id ?? '' : pack.entryLearningStepId);
  const startNode = chapter ? 'component.'+chapter.focus : entry.componentIds[0] as string;
  const nodes = [...records.components].sort((a,b) => layers.indexOf(a.layer) - layers.indexOf(b.layer) || compareCanonical(a,b));
  const related = (id: string) => records.relationships.filter((link) => link.fromId === id || link.toId === id);
  const componentOf = (entity: Entity): string | undefined => {
    switch (entity.kind) {
      case 'component': return entity.id;
      case 'relationship': return entity.fromId;
      case 'claim': return entity.subjectId;
      case 'trace-event': return entity.componentId;
      case 'learning-step': return entity.componentIds[0];
      case 'language-example': return chapter ? 'component.'+chapter.lab.at : startNode;
      case 'glossary-term': {
        const claim = get(entity.claimId);
        return claim?.kind==='claim' ? claim.subjectId : undefined;
      }
      default: return;
    }
  };
  const claimsFor = (entity: Entity) => {
    if (entity.kind === 'claim') return [entity];
    if ('claimIds' in entity) return records.claims.filter((c) => entity.claimIds.includes(c.id));
    if (entity.kind === 'learning-step') return records.claims.filter((c) => entity.check.claimId === c.id);
    if (entity.kind === 'glossary-term') return records.claims.filter((c) => entity.claimId === c.id);
    if (entity.kind === 'workflow') return records.claims;
    return records.claims.filter((c) => c.subjectId === componentOf(entity));
  };
  const filterOptions = {
    layer: [...new Set(nodes.map((n) => n.layer))],
    type: [...new Set(nodes.map((n) => n.componentType))],
    trust: [...new Set([...nodes, ...records.relationships].map((n) => n.epistemicLabel))],
    applicability: [...new Set([...nodes, ...records.relationships].flatMap((n) => n.applicability.windowsFamilies))],
    participation: ['in-trace', 'outside-trace'],
    condition: [...new Set(records.relationships.map((link) => link.condition))],
  };
  return {
    directory, label, chapter, hasSequence:!!chapter && chapter.id!=='windows', call:slice.call, labAnchor:slice.anchor,
    manifest, records, pack, examples, workflow, events, entry, startNode, nodes, indexed,
    get, node, edge, event, lesson, example, componentOf, related, claimsFor, filterOptions, explain, mappedInput,
    model: { version: chapter && directory.catalog ? directory.catalog.version : pack.version,
      digest: chapter ? directory.digest : manifest.digest, eventIds: workflow.eventIds },
  };
}
export type Atlas = ReturnType<typeof buildAtlas>;
const books = new WeakMap<Directory, Map<string,Atlas>>();

export function createAtlas(manifest: ContentManifest, input?: unknown, digest = manifest.digest) {
  const directory = createDirectory(manifest, input, digest);
  return openAtlas(manifest,directory);
}

export async function prepareAtlas(manifest:ContentManifest,input:unknown,digest:string,pause:()=>Promise<void>|undefined) {
  const build=compileDirectory(manifest,input,digest);
  for(;;){
    const part=build.next();
    if(part.done)return openAtlas(manifest,part.value);
    const pending=pause();
    if(pending)await pending;
  }
}

function openAtlas(manifest:ContentManifest,directory:Directory){
  const atlas = buildAtlas(manifest,directory,directory.catalog ? 'workflow.windows' : manifest.pack.entryWorkflowId);
  books.set(directory,new Map([[atlas.workflow.id,atlas]]));
  return atlas;
}
export function atlasFor(root:Atlas, id:string):Atlas {
  const cache = books.get(root.directory);
  const found = cache?.get(id);
  if (found) return found;
  const slice = buildAtlas(root.manifest, root.directory,id);
  cache?.set(id,slice);
  return slice;
}
export function atTrace(root:Atlas, traceId:string) {
  const id = root.directory.members.get(traceId)?.[0];
  return id && id!==root.workflow.id ? atlasFor(root,id) : root;
}
export function topicOf(atlas:Atlas, id:string) {
  return atlas.indexed.has(id) ? atlas.workflow.id : atlas.directory.members.get(id)?.[0];
}
export function homeAtlas(root:Atlas) {
  return atlasFor(root,root.directory.catalog ? 'workflow.windows' : root.pack.entryWorkflowId);
}

export interface Projection {
  nodes: Component[];
  edges: Edge[];
  contextOnly: ReadonlySet<string>;
  hidden: boolean;
  outside: boolean;
}

export function selectedComponent(atlas: Atlas, id: string) {
  const entity = atlas.get(id);
  return entity.kind === 'relationship' ? undefined : atlas.componentOf(entity);
}

// A chapter’s sequence contains the ordered trace only. Static links and
// their context are still navigable through Layers, Graph and Matrix.
export function inSequence(atlas:Atlas,id:string) {
  const entity=atlas.indexed.get(id);
  if(!entity)return false;
  if(entity.kind==='relationship')return entity.projections.includes('trace');
  const subject=atlas.componentOf(entity);
  return !subject || atlas.events.some(event=>event.componentId===subject);
}

export function filteredView(atlas:Atlas,view:'layer'|'graph'|'matrix'|'sequence',filters:Filters) {
  if(view!=='sequence')return view;
  const onlyContext=filters.participation==='outside-trace'
    || filters.condition && !atlas.records.relationships.some(r=>r.condition===filters.condition && r.projections.includes('trace'))
    || (filters.type||filters.layer) && !atlas.events.some(e=>{
      const node=atlas.node(e.componentId);
      return (!filters.type||filters.type===node.componentType)&&(!filters.layer||filters.layer===node.layer);
    });
  return onlyContext?'layer':view;
}

export function project(atlas: Atlas, context: {
  projection: 'layer' | 'sequence' | 'graph' | 'matrix'; graphId: string; expanded: boolean; filters: Filters;
  selectedId: string; traceId: string;
}): Projection {
  const { filters, graphId, expanded } = context;
  const projection = context.projection==='graph' ? 'graph' : 'layer';
  const traced = new Set(atlas.events.map(e=>e.componentId));
  const allowed = new Set([graphId]);
  if (expanded) for (const link of atlas.related(graphId)) {
    if (link.projections.includes('graph')) { allowed.add(link.fromId); allowed.add(link.toId); }
  }
  const matches = (item: Component | Edge) =>
    (!filters.trust || item.epistemicLabel === filters.trust)
    && (!filters.applicability || coversFamilies(item.applicability.windowsFamilies, [filters.applicability]))
    && (!filters.participation || ((item.kind==='component' && atlas.chapter ? traced.has(item.id) : item.projections.includes('trace')) === (filters.participation === 'in-trace')));
  const candidates = atlas.nodes.filter((item) => item.projections.includes(projection)
    && (projection === 'layer' || allowed.has(item.id)) && (context.projection!=='sequence' || traced.has(item.id))
    && (!filters.layer || filters.layer === item.layer) && (!filters.type || filters.type === item.componentType));
  const ids = new Set(candidates.map((node) => node.id));
  const edges = atlas.records.relationships.filter((edge) => edge.projections.includes(projection)
    && (context.projection!=='sequence' || edge.projections.includes('trace'))
    && ids.has(edge.fromId) && ids.has(edge.toId) && matches(edge) && (!filters.condition || filters.condition === edge.condition));
  // Evidence, participation and scope are attached to each record separately.
  // Keep both ends of a matching relationship visible even when the endpoints
  // have different labels. Never treat them as independent filter matches.
  const endpoints=new Set(edges.flatMap(edge=>[edge.fromId,edge.toId]));
  const contextOnly=new Set<string>();
  const nodes=candidates.filter(node=>{
    if(matches(node) && (!filters.condition || endpoints.has(node.id)))return true;
    if(!endpoints.has(node.id))return false;
    contextOnly.add(node.id);
    return true;
  });
  const visible=new Set(nodes.map(n=>n.id));
  const selected = atlas.get(context.selectedId);
  const linked = atlas.componentOf(selected);
  const hidden = selected.kind === 'relationship'
    ? !edges.some((e) => e.id === selected.id) : !!linked && !visible.has(linked);
  const active = atlas.event(context.traceId);
  return { nodes, edges, contextOnly, hidden, outside: !visible.has(active.componentId) };
}

export type LinkScope='all'|'selection'|'path'|'step';

// A reading aid for Layers, applied *after* the ordinary filters. Never
// change the node set, rearrange the map or invent a shortcut between steps.
export function layerLinks(atlas:Atlas,view:Projection,scope:LinkScope,selectedId:string,traceId:string):Projection {
  if(scope==='all')return view;
  const index=atlas.events.findIndex(event=>event.id===traceId);
  const current=atlas.events[index];
  const selected=atlas.get(selectedId);
  const subject=atlas.componentOf(selected);
  const edges=view.edges.filter(edge=>{
    if(scope==='path')return edge.projections.includes('trace');
    if(scope==='step')return !!current && (edge.id===current.relationshipId || edge.id===atlas.events[index-1]?.relationshipId);
    if(selected.kind==='relationship')return edge.id===selected.id;
    return !!subject && (edge.fromId===subject || edge.toId===subject);
  });
  return {...view,edges,hidden:view.hidden||selected.kind==='relationship'&&!edges.some(edge=>edge.id===selected.id)};
}

export { search } from './lookup.ts';
