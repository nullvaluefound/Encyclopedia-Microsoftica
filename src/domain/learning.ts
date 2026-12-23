import { z } from './validation.ts';
import type { Atlas, Lesson } from './atlas.ts';
import { anchorable, atlasFor, atTrace } from './atlas.ts';
import { CanonicalIdSchema as id, FilterValueSchema, OutcomeSchema, sha256Pattern, VersionSchema } from './content/schemas.ts';
import { byteLimit } from './simulation/recognizer.ts';
import { validPart } from './reference.ts';
import { type Walk, walkSchema, walkKey } from './saved-walk.ts';
import { savedScene } from './stories.ts';
import { validEntry } from './component-entry.ts';

const value = FilterValueSchema.optional();
const contextSchema = z.strictObject({
  route: z.enum(['explore','learn','article','api','component']), projection: z.enum(['layer','sequence','graph','matrix']),
  entryId:id.optional(),compareId:id.optional(),
  apiPart:z.number().int().min(0).max(12).optional(),
  selectedId: id, traceId: id, lessonId: id, exampleId: id, graphId: id,
  trail: z.array(z.strictObject({ selectedId: id, traceId: id, lessonId: id })).max(24),
  expanded: z.boolean(), tab: z.enum(['Overview', 'Links', 'Sources', 'Code']),
  pane: z.enum(['architecture','context','trace','simulation']),
  lower: z.enum(['trace','simulation','model']),
  filters: z.strictObject({ layer: value, type: value, trust: value, applicability: value, participation: value, condition: value }),
}).refine((context) => context.pane !== 'trace' && context.pane !== 'simulation' || context.lower === context.pane
  || context.pane==='simulation' && context.lower==='model');
// Allow space for every topic, component and term, plus personal highlights.
// The encoded byte budget below independently bounds notes and exports.
export const maxArtifacts = (atlas:Atlas) => atlas.directory.catalog ? 4096 : 100;
export function fitsNote(note: string) {
  if (note.length > 2000) return false;
  const quoted = JSON.stringify(note);
  return byteLimit(quoted, 9000) === quoted.length;
}
const artifactSchema = z.strictObject({ walk:walkSchema.optional(), bookmark: z.boolean(), note: z.string().refine(fitsNote), fallback: id.nullable() })
  .refine((item) => item.bookmark || !!item.note);
const attemptSchema = z.strictObject({
  latest: z.number().int().min(0).max(2), count: z.number().int().positive().max(1_000_000),
  demonstrated: z.boolean(), outcome: OutcomeSchema,
});
const preferenceSchema = z.strictObject({
  theme: z.enum(['dark','light','contrast']), largerText:z.boolean(), reduceMotion:z.boolean(),
  dock:z.boolean(), labels:z.boolean(), plainEditor:z.boolean().optional(), inspectorWidth:z.number().int().min(260).max(520).optional(),
  playgroundHeight:z.number().int().min(180).max(600).optional(),
});
export type Preferences = z.infer<typeof preferenceSchema>;
export const defaults: Preferences = {theme:'dark',largerText:false,reduceMotion:false,dock:true,labels:true,plainEditor:false};
export const studySchema = z.strictObject({
  preferences:preferenceSchema.optional(),
  // The optional practice ledger stores a completed workflow ID only.
  // Drafts, selected inputs and simulated results stay in memory.
  practice:z.record(id,z.literal(true)).optional(),
  programGoals:z.record(id,z.literal(true)).optional(),
  traceGoals:z.record(id,z.literal(true)).optional(),
  context: contextSchema, attempts: z.record(id, attemptSchema), artifacts: z.record(id, artifactSchema),
});
export const maxRevision = Number.MAX_SAFE_INTEGER;
export const envelopeSchema = z.strictObject({
  schemaVersion: z.union([z.literal(1),z.literal(2)]), catalogVersion: VersionSchema.optional(), revision: z.number().int().nonnegative().max(maxRevision),
  packId: id, packVersion: VersionSchema, packDigest:z.string().regex(sha256Pattern).optional(),
  digest: z.string().regex(sha256Pattern), updatedAt: z.iso.datetime(), study: studySchema,
});
export type Envelope = z.infer<typeof envelopeSchema>;
export type Study = Envelope['study'];
export type Context = Study['context'];
export type Artifact = z.infer<typeof artifactSchema>;
export type Attempt = z.infer<typeof attemptSchema>;
export const maxImportBytes = 1024 * 1024;

// A full library still has room for all attempts, lab goals and a 24-entry
// trail. Identifiers are ASCII and the longest outcome is "responsibility".
// Navigation, preferences and envelope fields fit within the fixed reserve
// even with escaped filter values and the longest valid IDs.
const budgets=new WeakMap<Atlas['directory'],number>();
export function libraryBudget(atlas:Atlas){
  const cached=budgets.get(atlas.directory);
  if(cached!==undefined)return cached;
  let bytes=maxImportBytes-24*1024;
  for(const lab of atlas.directory.catalog?.programs??[])bytes-=lab.id.length+17;
  for(const {id,records} of atlas.directory.slices.values()){
    bytes-=2*(id.length+8);
    for(const lesson of records.learningSteps)bytes-=lesson.id.length+92;
  }
  budgets.set(atlas.directory,bytes);
  return bytes;
}
function artifactCost(id:string,fallback:string|null,note:string,walk?:Walk){
  // Count the exact key, escaping, delimiters and maximum Boolean length.
  const json=JSON.stringify(note);
  let bytes=json.length;
  for(let i=0;i<json.length;i++){
    const c=json.charCodeAt(i);
    if(c>=0xd800&&c<=0xdbff){bytes+=2;i++;}
    else if(c>127)bytes+=c<2048?1:2;
  }
  // A walk always has bookmark:true, one byte shorter than false.
  if(walk)bytes+=',"walk":'.length+JSON.stringify(walk).length-1;
  return bytes+id.length+JSON.stringify(fallback).length+'"":{"bookmark":false,"note":,"fallback":},'.length;
}
export function libraryBytes(items:Study['artifacts']){
  let bytes=2;
  for(const [id,item] of Object.entries(items))bytes+=artifactCost(id,item.fallback,item.note,item.walk);
  return bytes;
}
export function fitsLibrary(atlas:Atlas,items:Study['artifacts']){
  const size=Object.keys(items).length;
  const budget=libraryBudget(atlas);
  // Walks add as many as 64 validated triples. Only use the small
  // item shortcut when every item is an ordinary note or bookmark.
  return size<=maxArtifacts(atlas)&&(size*9300+2<=budget&&!Object.values(items).some(item=>item.walk)||libraryBytes(items)<=budget);
}
export function canWrite(atlas:Atlas,items:Study['artifacts'],id:string,note:string){
  if(!fitsNote(note))return false;
  const entity=savedScene(atlas.directory,id)?.event??atlas.get(id);
  if(!items[id]&&!anchorable(entity))return false;
  const fallback=items[id]?items[id].fallback:atlas.componentOf(entity)??null;
  return fitsLibrary(atlas,{...items,[id]:{...items[id],bookmark:true,note,fallback}});
}
export function exportStudy(envelope:Envelope){
  const pretty=JSON.stringify(envelope,null,2);
  return byteLimit(pretty,maxImportBytes)===pretty.length?pretty:JSON.stringify(envelope);
}

export function initialStudy(atlas: Atlas): Study {
  return {
    context: {
      route: 'explore', projection: atlas.hasSequence ? 'sequence' : 'layer', selectedId: atlas.startNode, graphId: atlas.startNode,
      traceId: atlas.workflow.rootEventId, lessonId: atlas.entry.id,
      exampleId: (atlas.chapter && atlas.records.languageExamples.find(item=>item.language==='python')?.id)
        || (atlas.records.languageExamples[0] as { id: string }).id,
      trail: [], expanded: true, tab: 'Overview', pane: 'architecture', lower: atlas.chapter ? 'simulation' : 'trace', filters: {},
    }, artifacts: {}, attempts: {},
  };
}

export function progress(atlas: Atlas, study: Study) {
  const { learningSteps } = atlas.records;
  const complete = (id: string) => !!study.attempts[id]?.demonstrated;
  const prerequisite = (step: Lesson) => learningSteps.find((s) => s.nextStepIds.includes(step.id));
  const available = (step: Lesson) => {
    const previous = prerequisite(step);
    return previous ? complete(previous.id) : step.id === atlas.entry.id;
  };
  const total = learningSteps.length;
  const done = learningSteps.filter((s) => complete(s.id)).length;
  const next = learningSteps.find((s) => available(s) && !complete(s.id));
  return { complete, prerequisite, available, total, done, percent: Math.floor(100 * done / total), next };
}

export function overall(atlas:Atlas, study:Study) {
  const topics = [...atlas.directory.slices.values()].map(slice=>{
    const path = atlasFor(atlas,slice.id);
    return { id:slice.id, title:path.workflow.title, label:path.label, group:slice.group, ...progress(path,study) };
  });
  const total = topics.reduce((n,p)=>n+p.total,0);
  const done = topics.reduce((n,p)=>n+p.done,0);
  const mastered = topics.filter(p=>p.done===p.total).length;
  return {topics,total,done,mastered,percent:Math.floor(100*done/total),ratio:100*done/total};
}

export const progressLabel=({done,percent}:{done:number;percent:number})=>done>0&&percent===0?'<1%':percent+'%';

// Break down earned credit and latest mistakes without changing the
// learner's stored record or counting a retry as a new lesson.
export function byOutcome(atlas:Atlas, study:Study) {
  const lessons=[...atlas.directory.slices.values()].flatMap(s=>s.records.learningSteps);
  return OutcomeSchema.options.map(outcome=>{
    const rows=lessons.filter(l=>l.check.outcome===outcome);
    const done=rows.filter(l=>study.attempts[l.id]?.demonstrated).length;
    const review=rows.filter(l=>study.attempts[l.id] && study.attempts[l.id]?.latest!==l.check.answer);
    return {outcome,done,total:rows.length,review,rows};
  });
}

// A path suggests an order between topics. Only lessons within one topic
// can be prerequisites. Return to skipped topics after reaching the end.
export function curriculum(atlas: Atlas, study: Study) {
  const { topics } = overall(atlas, study);
  const index = new Map(topics.map(topic => [topic.id, topic]));
  const planned = atlas.directory.catalog?.curriculum ?? [{
    title: atlas.workflow.title, summary: atlas.entry.goal, topics: [atlas.workflow.id.slice(9)],transitions:[],
  }];
  const paths = planned.map(plan => {
    const members = plan.topics.map(key => {
      const topic = index.get(`workflow.${key}`);
      if (!topic) throw new Error(`Missing learning path topic ${key}`);
      return topic;
    });
    const position = members.findIndex(topic => topic.id === atlas.workflow.id);
    const order = position > 0 ? [...members.slice(position), ...members.slice(0, position)] : members;
    const total = members.reduce((sum, topic) => sum + topic.total, 0);
    const done = members.reduce((sum, topic) => sum + topic.done, 0);
    return { ...plan, members, position, total, done, next: order.find(topic => topic.next) };
  });
  const active = paths.find(path => path.position >= 0);
  const start = active ? paths.indexOf(active) : 0;
  const nextPath = [...paths.slice(start), ...paths.slice(0, start)].find(path => path.next);
  return { paths, active, nextPath, recommendation: nextPath?.next };
}

export function mark(study: Study, lesson: Lesson, answer: number): Study {
  const prior = study.attempts[lesson.id];
  const attempt: Attempt = {
    latest: answer, outcome: lesson.check.outcome, count: Math.min((prior?.count ?? 0) + 1, 1_000_000),
    demonstrated: !!prior?.demonstrated || answer === lesson.check.answer,
  };
  return { ...study, attempts: { ...study.attempts, [lesson.id]: attempt } };
}

export type Restore =
  | { ok: true; value: Envelope; migrated: boolean }
  | { ok: false; error: 'newer' | 'invalid' | 'incompatible' | 'oversize' };

function compareVersions(stored: string, current: string) {
  const active = current.split('.');
  for (const [index, part] of stored.split('.').entries()) {
    const other = active[index] ?? '';
    if (part !== other) return part.length - other.length || (part > other ? 1 : -1);
  }
  return 0;
}

export function restore(root: Atlas, raw: unknown): Restore {
  if (!raw || typeof raw !== 'object' || !('schemaVersion' in raw)) return { ok: false, error: 'invalid' };
  const atlas = 'study' in raw && raw.study && typeof raw.study==='object' && 'context' in raw.study
    && raw.study.context && typeof raw.study.context==='object' && 'traceId' in raw.study.context
    && typeof raw.study.context.traceId==='string' ? atTrace(root,raw.study.context.traceId) : root;
  const catalog = atlas.directory.catalog;
  const onDiskVersion = catalog ? 2 : 1;
  if (typeof raw.schemaVersion === 'number' && raw.schemaVersion > onDiskVersion) return { ok: false, error: 'newer' };
  // Protect future data before applying the current study grammar, which may
  // be stricter than the version that wrote it.
  if ('packId' in raw && raw.packId === atlas.pack.packId && 'packVersion' in raw) {
    const version = VersionSchema.safeParse(raw.packVersion);
    if (version.success && compareVersions(version.data, atlas.pack.version) > 0) return { ok: false, error: 'newer' };
  }
  if (catalog && 'catalogVersion' in raw) {
    const version = VersionSchema.safeParse(raw.catalogVersion);
    if (version.success && compareVersions(version.data,catalog.version)>0) return {ok:false,error:'newer'};
  }
  // The preview v0 envelope had the same fields except for the revision.
  const legacy = raw.schemaVersion === 0 && !('revision' in raw);
  const result = envelopeSchema.safeParse(legacy ? { ...raw, schemaVersion: 1, revision: 0 } : raw);
  if (!result.success) return { ok: false, error: 'invalid' };
  const envelope = result.data;
  if ((envelope.schemaVersion===2) !== !!envelope.catalogVersion || (envelope.schemaVersion===2) !== !!envelope.packDigest) return {ok:false,error:'invalid'};
  const changed = envelope.digest !== atlas.directory.digest || envelope.schemaVersion !== onDiskVersion
    || envelope.schemaVersion===2 && envelope.packDigest !== atlas.manifest.digest;
  if (catalog && envelope.catalogVersion && (catalog.version.split('.')[0]!==envelope.catalogVersion.split('.')[0]
      || !changed && catalog.version!==envelope.catalogVersion)) return {ok:false,error:'incompatible'};
  if (envelope.packId !== atlas.pack.packId || envelope.packVersion.split('.')[0] !== atlas.pack.version.split('.')[0]
    || !changed && envelope.packVersion !== atlas.pack.version) return { ok: false, error: 'incompatible' };
  const { study } = envelope;
  if(study.traceGoals && (envelope.schemaVersion!==2 || !catalog || Object.keys(study.traceGoals)
    .some(key=>!atlas.directory.slices.has(key))))return {ok:false,error:'invalid'};
  if(study.programGoals && (envelope.schemaVersion!==2 || !catalog || Object.keys(study.programGoals)
    .some(key=>!catalog.programs.some(item=>'workflow.'+item.id===key))))return {ok:false,error:'invalid'};
  if(study.practice && (envelope.schemaVersion!==2 || !catalog || Object.keys(study.practice)
    .some(key=>!atlas.directory.slices.has(key)||!catalog.practice[key.slice('workflow.'.length)]))) {
    return {ok:false,error:'invalid'};
  }
  const context = study.context;
  if(context.route==='article'&&!catalog)return {ok:false,error:'invalid'};
  if(context.route==='component'){
    if(envelope.schemaVersion!==2||!context.entryId)return {ok:false,error:'invalid'};
    if(!validEntry(atlas,context.entryId,context.compareId)){
      if(!changed)return {ok:false,error:'invalid'};
      delete context.compareId;
      if(!validEntry(atlas,context.entryId)){
        context.route='explore';
        delete context.entryId;
      }
    }
  }else if(context.entryId!==undefined||context.compareId!==undefined)return {ok:false,error:'invalid'};
  if(context.route==='api'?!validPart(atlas,context.apiPart??0):context.apiPart!==undefined)return {ok:false,error:'invalid'};
  const original = initialStudy(atlas).context;
  if(context.lower==='model'&&!atlas.chapter) {
    if(!changed)return {ok:false,error:'invalid'};
    context.lower='simulation';
  }
  if(context.projection==='sequence' && !atlas.hasSequence) {
    if(!changed)return {ok:false,error:'invalid'};
    context.projection=original.projection;
  }
  const valid = (key: string, type?: string) => atlas.indexed.has(key) && (!type || atlas.get(key).kind === type);
  const required = {
    selectedId: undefined, traceId: 'trace-event', graphId: 'component', lessonId: 'learning-step', exampleId: 'language-example',
  };
  for (const key of Object.keys(required) as (keyof typeof required)[]) {
    if (!valid(context[key], required[key])) {
      if (!changed) return { ok: false, error: 'invalid' };
      context[key] = original[key];
    }
  }
  const trail = context.trail.filter((entry) => {
    const path = atTrace(atlas,entry.traceId);
    return path.indexed.has(entry.selectedId) && path.indexed.get(entry.traceId)?.kind==='trace-event'
      && path.indexed.get(entry.lessonId)?.kind==='learning-step';
  });
  if (!changed && trail.length !== context.trail.length) return { ok: false, error: 'invalid' };
  context.trail = trail;
  for (const key of Object.keys(context.filters) as (keyof Context['filters'])[]) {
    if (!new Set<string>(atlas.filterOptions[key]).has(context.filters[key] ?? '')) {
      if (!changed) return { ok: false, error: 'invalid' };
      delete context.filters[key];
    }
  }
  for (const [key, attempt] of Object.entries(study.attempts)) {
    // One pre-release catalog used ordinal categories. Its questions,
    // identifiers and answers are unchanged. Preserve credit for that exact build.
    if (changed && envelope.digest==='sha256:9123430e978c9a0a0c95c0d88ce1ec096f3540609e1988de4f02c2ad6bee2fe9'
      && atlas.directory.index.get(key)?.kind==='learning-step' && !key.startsWith('learning.file-open.')
      && attempt.outcome===(key.endsWith('.1')?'responsibility':'boundary')) {
      attempt.outcome=atlas.lesson(key).check.outcome;
    }
    if (atlas.directory.index.get(key)?.kind!=='learning-step' || atlas.lesson(key).check.outcome !== attempt.outcome
      || attempt.latest === atlas.lesson(key).check.answer && !attempt.demonstrated
      || attempt.count === 1 && attempt.demonstrated && attempt.latest !== atlas.lesson(key).check.answer) {
      return { ok: false, error: 'invalid' };
    }
  }
  for (const slice of atlas.directory.slices.values()) {
    const path = atlasFor(atlas,slice.id);
    const lessons = progress(path, study);
    if (path.records.learningSteps.some((s) => study.attempts[s.id] && !lessons.available(s))) return { ok: false, error: 'invalid' };
  }
  if (!fitsLibrary(atlas,study.artifacts)) return { ok: false, error: 'oversize' };
  for (const [key, artifact] of Object.entries(study.artifacts)) {
    if(artifact.walk){
      if(!walkKey.test(key)||!catalog||envelope.schemaVersion!==2||artifact.fallback!==artifact.walk.origin||!artifact.bookmark)
        return {ok:false,error:'invalid'};
      // A retired link can leave an orphan. Do not invent a replacement
      // or erase the learner's own note. Preserve the complete record.
      // Resolution is checked against the current catalog when reading
      // the library, including on the second reload after migration.
      continue;
    }
    // When a story is retired, keep its annotations as former items.
    const scene=catalog&&envelope.schemaVersion===2&&/^story\.[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*\.(?:[0-9]{2}b?-)?[a-z][a-z0-9-]*$/.test(key);
    if (!scene&&!/^(component|relationship|trace|learning|workflow|glossary)\./.test(key)
      || atlas.directory.index.has(key) && !anchorable(atlas.get(key))
      || artifact.fallback && !artifact.fallback.startsWith('component.')) return { ok: false, error: 'invalid' };
  }
  return { ok: true, value: envelope, migrated: changed || legacy };
}

export function readImport(atlas: Atlas, text: string): Restore {
  if (byteLimit(text, maxImportBytes) !== text.length) return { ok: false, error: 'oversize' };
  try {
    return restore(atlas, JSON.parse(text));
  } catch {
    return { ok: false, error: 'invalid' };
  }
}
