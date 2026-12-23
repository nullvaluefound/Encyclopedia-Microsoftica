import { CatalogSchema, labLanguages, type Chapter, type WindowsCatalog, type Handoff } from './catalog-schema.ts';
import { checkPrograms } from './programs.ts';
import { sceneId,storyEventId } from '../stories.ts';
import { CanonicalIdSchema, ClaimSchema, ComponentSchema, GlossaryTermSchema, LanguageExampleSchema, LearningStepSchema, RelationshipSchema,
  SourceSchema, TraceEventSchema, WorkflowSchema, type CanonicalRecord, type ContentManifest } from './schemas.ts';
import { buildSearchIndex } from './search-index.ts';
import { teachingLinks } from './file-open.ts';
import type { Component, Edge, Entity, Source } from '../atlas.ts';
import { renderLab, readLab, recognize, withSharing } from '../simulation/recognizer.ts';
import { mapParameters } from '../call-guide.ts';
import { simulate, simulateLab } from '../simulation/engine.ts';
import { illustrationIssue } from '../illustration.ts';

type Records = ContentManifest['records'];
export type Slice = {
  id: string; label: string; group: string; chapter?: Chapter;
  call: string; anchor: string;
  records: Records; examples: ContentManifest['examples'];
};
export type Directory = {
  catalog?: WindowsCatalog; digest: string;
  slices: Map<string, Slice>; index: Map<string, CanonicalRecord>; members: Map<string,string[]>;
  searchIndex: ContentManifest['searchIndex']; allEdges: Edge[];
};
const names = { c:'C/C++', csharp:'C#', python:'Python', powershell:'PowerShell', rust:'Rust' };
const display = (value: string) => value.replaceAll('-', ' ');
const component = (key: string) => 'component.'+key;
const sourceId = (key: string) => 'source.atlas.'+key;
const views = ['layer','graph','trace'] as const;
const available = (scope: string, scenario: string, conditions: string[] = [], exclusions: string[] = []) =>
  ({ windowsFamilies: [scope], scenario, conditions, exclusions });
function cited(ids: string[], scope: string, description: string, synthesis = false) {
  return {
    reviewState: 'source-linked' as const,
    sourceIds: [...new Set(ids.map(sourceId))],
    epistemicLabel: synthesis ? 'pedagogical' as const : 'documented' as const,
    confidence: synthesis
      ? { level:'medium' as const, rationale:'This is a teaching sequence assembled from the linked contracts. Internal ordering can differ.' }
      : { level:'high' as const, rationale:'The linked Microsoft reference describes this role within the stated scope.' },
    applicability: available(scope,description),
  };
}
const base = (id:string, order:number) => ({ id, order, aliases:[] as string[], reviewState:'source-linked' as const });
function demand(ok: unknown, where: string): asserts ok {
  if (!ok) throw new Error('Windows catalog · '+ where);
}
function distinct(values: string[], where:string) {
  demand(new Set(values.map(v=>v.toLowerCase())).size === values.length, 'Duplicate '+where);
}
function recordsOf(records: Records) {
  return Object.values(records).flat() as Entity[];
}
const linkId = (topic:string, handoff:Handoff) => 'relationship.'+topic+'.'+handoff.from+'.'+handoff.to;
const eventKey = (topic:string, node:string) => 'trace.'+topic+'.'+node;
const lessonKey = (topic:string, i:number) => 'learning.'+topic+'.'+(i+1);
const claimKey = (key:string) => 'claim.atlas.'+key;
const limit = (body: string) => body.length <= 118 ? body : body.slice(0,115).trimEnd()+'…';

function buildSlice(chapter: Chapter, order: number, index: Map<string,Entity>, additionalSources:string[]): Slice {
  const { id,scope,steps,extra,lab } = chapter;
  const timeline = [...steps.map(s=>s.from),steps.at(-1)?.to ?? ''];
  const screen = [...new Set([...timeline,...extra.flatMap(e=>[e.from,e.to])])];
  const check = (test:unknown, message:string) => demand(test, id+' · '+message);
  distinct(timeline,id+' event anchor');
  distinct([...steps,...extra].map(h=>linkId(id,h)), id+' relationship');
  check(screen.length <= (id === 'windows' ? 30 : 20) && steps.length+extra.length <= 30,'Density budget exceeded');
  check(screen.includes(chapter.focus) && timeline.includes(lab.at),'Unknown focus or lab anchor');
  for (const [i,step] of steps.entries()) check(timeline[i+1]===step.to, 'Discontinuous step '+i);
  const seen = new Set(timeline);
  for (let pass=0;pass<extra.length;pass++) for (const link of extra) {
    if (seen.has(link.from) || seen.has(link.to)) { seen.add(link.from); seen.add(link.to); }
  }
  check(screen.every(n=>seen.has(n)), 'Disconnected component');
  const node = (k:string) => {
    const item = index.get(component(k));
    demand(item?.kind==='component', id+' · Missing component '+k);
    return item;
  };
  const components = screen.map(node);
  const claims = screen.map(k=>{
    const item = index.get(claimKey(k));
    demand(item?.kind==='claim',id+' · Missing claim '+k);
    return item;
  });
  const relationships = [...steps,...extra].map((h,i) => {
    check(h.from!==h.to,'A transition must have distinct endpoints');
    const fields = cited(h.sources,scope,chapter.title,true);
    fields.applicability.conditions = [h.condition ?? chapter.model];
    return RelationshipSchema.parse({
      ...base(linkId(id,h),i+1), ...fields, kind:'relationship',
      fromId:component(h.from), toId:component(h.to), relationshipType:h.kind, label:h.label,
      condition:h.condition ?? 'Illustrated path', projections: i<steps.length ? [...views] : ['layer','graph'],
      claimIds:[claimKey(h.from),claimKey(h.to)],
    });
  });
  const eventIds = timeline.map(k=>eventKey(id,k));
  const traceEvents = timeline.map((k,i) => {
    const h = steps[i];
    const fields = cited((h ?? steps[steps.length-1])?.sources ?? [], scope,chapter.title,true);
    fields.applicability.conditions = [h?.condition ?? chapter.model];
    return TraceEventSchema.parse({
      ...base(eventIds[i] ?? '',i+1),...fields,kind:'trace-event',componentId:component(k),
      title:h?.label ?? 'Review the outcome',summary:h?.explanation ?? chapter.end,
      ...(h ? { relationshipId:linkId(id,h) } : {}),nextEventIds:eventIds.slice(i+1,i+2),
    });
  });
  const allSources = [...new Set([...steps,...extra].flatMap(h=>h.sources))];
  const fields = cited(allSources,scope,chapter.title,true);
  fields.applicability.conditions=[chapter.model];
  fields.applicability.exclusions=[chapter.limit];
  const workflows = [WorkflowSchema.parse({
    ...base('workflow.'+id,order),...fields,kind:'workflow',title:chapter.title,rootEventId:eventIds[0],eventIds,
    exclusions:[{id:'exclusion.'+id,label:'Scope',rationale:chapter.limit}],
    aliases:[chapter.label,lab.call,lab.title],
  })];
  const glossaryTerms = chapter.terms.map((term,i)=>{
    check(screen.includes(term.at),'Unknown term anchor');
    return GlossaryTermSchema.parse({
      ...base('glossary.'+id+'.'+(i+1),i+1),...cited([],scope,chapter.title,true),
      sourceIds:node(term.at).sourceIds,kind:'glossary-term',term:term.name,definition:term.definition,
      claimId:claimKey(term.at),
    });
  });
  const learningSteps = chapter.checks.map((item,i) => {
    check(timeline.includes(item.at),'Knowledge check must refer to a trace participant');
    distinct(item.answers,id+' answer');
    const at = timeline.indexOf(item.at);
    const explanation = steps[at]?.explanation ?? chapter.end;
    return LearningStepSchema.parse({
      ...base(lessonKey(id,i),i+1),...fields,kind:'learning-step',title:item.title,
      goal:i===0 ? chapter.description : lab.task,
      instruction:explanation,termId:glossaryTerms.find(term=>term.claimId===claimKey(item.at))?.id ?? glossaryTerms[i%glossaryTerms.length]?.id,
      eventId:eventKey(id,item.at),componentIds:[...new Set([item.at, timeline[at+1] ?? timeline[at-1] ?? item.at, lab.at].map(component))],
      nextStepIds:i===chapter.checks.length-1 ? [] : [lessonKey(id,i+1)],
      check:{outcome:item.outcome, prompt:item.prompt, choices:item.answers,answer:item.right,
        rationale:item.why,claimId:claimKey(item.at)},
    });
  });
  const examples: Record<string,string> = {};
  distinct(lab.options.map(o=>o.label),id+' lab label');
  distinct(lab.options.map(o=>o.value),id+' input');
  distinct(lab.options.map(o=>o.output),id+' output');
  const calc=lab.calculation;
  if(calc) {
    const kinds={read:'windows',pages:'win32',peek:'ipc',wait:'events',capacity:'registry',threshold:'power',
      sysdir:'system-folder',slice:'overlapped-read',overlap:'overlapped-timeout',uptime:'uptime-budget',
      cells:'console-cells',
      port:'network-order',
      margin:'physical-memory',
      span:'io-buffers',
      failure:'service-recovery',
      label:'resources',
      taskbar:'taskbar',
      array:'arrays',
      stream:'streams',
      clusters:'clusters',
      delay:'timers',
      guest:'hyperv',interval:'native',release:'semaphores',audio:'audio',package:'packaging',
      view:'mapping',packet:'completion-ports',quota:'quotas',heap:'heaps',region:'regions',
      text:'text',refresh:'presentation',utc:'time'};
    check(kinds[calc.kind]===id,'This calculation belongs to a different path');
    const model={version:'check',digest:'check',eventIds};
    for(const [i,option] of lab.options.entries()) {
      const result=simulateLab(lab,'c',renderLab(lab,'c',i),model);
      const calculated=result.ok&&result.value.outcome;
      check(calculated && calculated.status===option.status && calculated.output===option.output,
        'Worked result disagrees with the model for '+option.value);
    }
  }
  for (const [index,option] of lab.options.entries()) {
    check(!!option.diagram!==!!calc,'Each choice needs either an authored diagram or a calculation');
    check(!!option.illustration!==!!calc,'Each choice needs either an interactive illustration or a calculation');
    if(option.illustration) {
      if('chosen' in option.illustration)check(option.illustration.chosen===index,'Illustration must match the selected example');
      const problem=illustrationIssue(option.illustration,option.output);
      if(problem)check(false,option.label+' · '+problem);
    }
    for(const row of option.diagram??[]) {
      check(new Set(row.active).size===row.active.length && row.active.every(i=>i<row.cells.length),'Invalid diagram emphasis');
    }
  }
  for (const choice of lab.options) check(timeline.includes(choice.focus), 'Unknown result focus');
  const languageExamples = labLanguages.map((language,i)=>{
    const key = 'example.'+id+'.'+language;
    check(lab.templates[language].split('@value').length===2 && lab.templates[language].includes(lab.call),
      'Template needs one input and the contract name in '+language);
    check(language!=='powershell'||!/\$@(?:value|factor)/.test(lab.templates[language]),
      'PowerShell input would be read as a variable');
    const paired=calc&&'factor'in calc;
    const segments=lab.templates[language].split('@factor');
    check(segments.length===(paired?2:1)&&(!paired||/@value[^0-9][\s\S]*@factor/.test(lab.templates[language])),
      'Each paired calculation needs a second input after the primary value in '+language);
    for (const [n] of lab.options.entries()) {
      const text = renderLab(lab,language,n);
      const parsed = readLab(lab,language,text);
      check(parsed.ok && parsed.index===n,'Unusable template '+language);
      if(!n) examples[key]=text;
    }
    return LanguageExampleSchema.parse({
      ...base(key,i+1),...cited(lab.sources,scope,lab.title,true),kind:'language-example',language,title:names[language],
      file:'atlas/'+id+'/'+language,subset:lab.assumption,claimIds:[claimKey(lab.at)],
      license:{mode:'original',name:'Original teaching example',verified:true,usageNote:'Written for this interactive model. Bindings and setup omitted.'},
    });
  });
  const records = {components,claims,relationships,traceEvents,workflows,learningSteps,glossaryTerms,languageExamples,sources:[] as Source[]};
  const refs = new Set(recordsOf(records).flatMap(item=>'sourceIds' in item ? item.sourceIds : []));
  for(const key of additionalSources)refs.add(sourceId(key));
  for(const key of refs) {
    const ref = index.get(key);
    demand(ref?.kind==='source',id+' · Missing source '+key);
    records.sources.push(ref);
  }
  return { id:'workflow.'+id,label:chapter.label,group:chapter.group,chapter,records,examples,
    call:lab.call,anchor:component(lab.at) };
}

export function createDirectory(manifest: ContentManifest, input?: unknown, digest = manifest.digest): Directory {
  const build=compileDirectory(manifest,input,digest);
  let part=build.next();
  while(!part.done)part=build.next();
  return part.value;
}

// Both builds use the same checks and record order. A pause never exposes
// partially validated data. Only the final return contains the directory.
export function* compileDirectory(manifest:ContentManifest,input:unknown,digest:string):Generator<void,Directory>{
  const index = new Map<string,Entity>();
  const members = new Map<string,string[]>();
  const slices = new Map<string,Slice>();
  function put(item:Entity) {
    demand(!index.has(item.id),'Duplicate record '+item.id);
    index.set(item.id,item);
  }
  function add(slice:Slice) {
    demand(!slices.has(slice.id),'Duplicate path '+slice.id);
    slices.set(slice.id,slice);
    for(const item of recordsOf(slice.records)) {
      const prior = index.get(item.id);
      if (prior !== item) put(item);
      const paths = members.get(item.id) ?? [];
      paths.push(slice.id);
      members.set(item.id, paths);
    }
  }
  const anchor = teachingLinks.call[1];
  const call = manifest.records.components.find(item=>item.id===anchor)?.title;
  demand(call,'Missing file-open anchor');
  add({id:manifest.pack.entryWorkflowId,label:'File open',group:'Foundations',records:manifest.records,examples:manifest.examples,call,anchor});
  const catalog = input===undefined ? undefined : CatalogSchema.parse(input);
  if(!catalog) return {index,members,slices,digest,searchIndex:manifest.searchIndex,allEdges:manifest.records.relationships};
  yield;
  distinct(['File open',...catalog.chapters.map(c=>c.label)],'topic label');
  distinct(catalog.entries.map(n=>n.id),'component definition');
  distinct(Object.values(catalog.sources).map(s=>s.path.toLowerCase()),'reference path');
  for (const [i,[k,source]] of Object.entries(catalog.sources).entries()) {
    if(i%100===99)yield;
    const accessedAt=source.accessedAt??catalog.reviewed;
    demand(accessedAt<=catalog.reviewed&&(!source.updatedAt||source.updatedAt<=accessedAt),'Inconsistent source dates for '+k);
    put(SourceSchema.parse({
      ...base(sourceId(k),i+1), kind:'source',title:source.title,url:'https://learn.microsoft.com/en-us/'+source.path,
      publisher:'Microsoft Learn',locator:source.locator,accessedAt,reviewedAt:accessedAt,
      ...(source.updatedAt?{updatedAt:source.updatedAt}:{}),
      evidenceRole:source.path.startsWith('windows-hardware/drivers/')?'driver-model':
        source.path.includes('/api/')?'primary-contract':'architecture-path',
      applicability:available('Windows','See the requirements and scope of this reference.'),
      license:{mode:'link-only',name:'Microsoft Learn',verified:false,usageNote:'Reference only. Explanations and examples are original.'},
      usageNote:'The reference supports the topic. Diagram order is illustrative. Independent technical review is pending.',
    }));
  }
  const general = new Map<string,Component>();
  for(const [i,item] of catalog.entries.entries()) {
    if(i%50===49)yield;
    const scope = item.applies ?? 'Windows';
    const fields = cited(item.sources,scope,item.name);
    const key = component(item.id);
    const existing = index.get(key);
    if (existing) demand(existing.kind==='component' && existing.layer===item.layer,'Inconsistent common identity '+key);
    // Only the common file-open identities need a second, wider definition.
    // Keep the exact same validated component for every other map.
    const node=ComponentSchema.parse({
      ...(existing??base(key,i+1)),...fields,kind:'component',
      aliases:[...new Set([...item.aliases,...existing?.aliases??[]])],
      title:item.name,shortTitle:item.short,layer:item.layer,componentType:item.type,
      responsibility:item.role,projections:existing?.projections??[...views],
    });
    if(!existing)put(node);
    general.set(key,node);
    put(ClaimSchema.parse({
      ...base(claimKey(item.id),i+1),...fields,kind:'claim',subjectId:key,statement:item.detail,
    }));
  }
  yield;
  const reference = new Map(index);
  for(const [key,item] of general) reference.set(key,item);
  const additional=new Map<string,string[]>();
  function cite(id:string,keys:string[]){
    const sources=additional.get(id)??[];
    sources.push(...keys);
    additional.set(id,sources);
  }
  for(const program of catalog.programs)cite(program.id,program.calls.flatMap(call=>call.sources));
  for(const file of catalog.files)cite(file.topic,file.sources);
  for(const row of catalog.listings)cite(row.topic,row.sources);
  for (const [i,chapter] of catalog.chapters.entries()) {
    if(i%5===0)yield;
    const slice = buildSlice(chapter,i+1,reference,additional.get(chapter.id)??[]);
    for (const item of slice.records.components) index.set(item.id,item);
    add(slice);
  }
  checkPrograms(catalog,slices);
  distinct(catalog.listings.map(row=>row.topic),'listing topic');
  distinct(catalog.listings.map(row=>row.title),'listing title');
  const {checks:recordings}=catalog.evidence;
  demand(Object.keys(recordings).length===catalog.listings.length,'Wrong number of Windows observations');
  for(const item of catalog.listings){
    const slice=slices.get('workflow.'+item.topic);
    demand(slice&&!slice.chapter?.lab.helper,'Unknown listing topic '+item.topic);
    distinct(item.sources,'listing evidence for '+item.topic);
    distinct(item.steps.map(step=>step.title),'listing stage for '+item.topic);
    const primary=slice.chapter?slice.chapter.lab.sources.some(key=>item.sources.includes(key)):
      slice.records.sources.some(ref=>item.sources.some(key=>ref.url==='https://learn.microsoft.com/en-us/'+catalog.sources[key]?.path
        &&ref.title.toLowerCase().includes(slice.call.toLowerCase())));
    demand(primary&&item.sources.every(key=>catalog.sources[key]),'Missing listing evidence for '+item.topic);
    const options=slice.chapter?.lab.options;
    demand(options?item.results.length===options.length&&item.results.every((result,i)=>result.preset===options[i]?.label):
      item.results.length===1&&!item.results[0]?.preset,'Listing input does not match '+item.topic);
    const recording=recordings[item.topic];
    demand(recording?.output===item.results.map(r=>r.text).join('\n'),'Windows output differs for '+item.topic);
    for(const row of item.results)if(row.difference){
      const input=options?.find(o=>o.label===row.preset);
      demand(input&&row.difference.model!==row.text&&row.text.startsWith(input.value+' -> ')&&
        row.difference.model.startsWith(input.value+' -> '),'Invalid comparison for '+item.topic);
    }
    const invoke=slice.call+'(';
    const operation=item.code.c.findIndex((block,i)=>i>0&&block.includes(invoke));
    for(const language of labLanguages){
      demand(recording.runs[language].testedAt.slice(0,10)<=catalog.reviewed,'Future observation for '+item.topic);
      const parts=item.code[language],source=parts.join('\n');
      demand(operation>0&&parts.every((block,i)=>i===0||block.includes(invoke)===(i===operation)),
        'Call steps differ for '+item.topic+' in '+language);
      demand(parts.length===item.steps.length&&parts.every(block=>!!block.trim())&&
        source.length<=4800&&source.trimEnd()===source&&source.includes(slice.call)&&
        source.split('\n').every(line=>line.length<=100&&line.trimEnd()===line),
        'Incomplete listing for '+item.topic+' in '+language);
    }
  }
  distinct(catalog.files.map(file=>file.name),'Windows file');
  for(const file of catalog.files){
    // A paging or hibernation file can share a driver suffix. Its role comes
    // from the source record, and it cannot supply an API or a lab operation.
    demand((file.kind==='image')===file.name.toLowerCase().endsWith('.wim'),'Windows image name '+file.name);
    const header=file.kind==='header'||file.kind==='include';
    const linker=file.kind==='link';
    demand(header===file.name.toLowerCase().endsWith('.h')&&linker===file.name.toLowerCase().endsWith('.lib'),
      'Build file name '+file.name);
    if(header||linker)demand(file.uses.length>0,'Build file needs an exact call '+file.name);
    if(file.kind==='data'||file.kind==='image'){
      demand(!file.uses.length,'Data and image files cannot provide calls '+file.name);
    }
    const slice=slices.get('workflow.'+file.topic);
    demand(slice?.records.components.some(node=>node.id===component(file.component)),
      'Unknown Windows file location '+file.name);
    distinct(file.sources,'Windows file source '+file.name);
    for(const key of file.sources){
      demand(slice?.records.sources.some(s=>s.id===sourceId(key)),'Missing file evidence '+file.name);
    }
    distinct(file.uses.map(use=>use.topic+'.'+(use.op??'')),'Windows file use '+file.name);
    for(const use of file.uses){
      const destination=slices.get('workflow.'+use.topic);
      const operation=use.op?catalog.programs.find(p=>p.id===use.topic)?.calls.find(call=>call.op===use.op):undefined;
      const name=use.op?operation?.name:destination?.call;
      const ref=catalog.sources[use.source];
      demand(destination&&ref&&name&&(use.op||!destination.chapter?.lab.helper),'Unknown Windows file use '+file.name);
      // The original pack has its own source IDs. Match the exact published URL.
      const cites=use.op?operation?.sources.includes(use.source):destination.chapter?
        destination.chapter.lab.sources.includes(use.source):
        destination.records.sources.some(s=>s.url==='https://learn.microsoft.com/en-us/'+ref.path);
      const stem=name.replace(/^(get|put)_/,'').toLowerCase();
      const terms=ref.title.toLowerCase().split(/[^a-z0-9_]+/).map(word=>word.replace(/^(get|put)_/,''));
      demand(cites&&(terms.includes(stem)||(name.endsWith('W')&&terms.includes(stem.slice(0,-1)))),
        'Windows file use needs the exact API citation '+file.name+' · '+name);
    }
  }
  distinct(catalog.stories.map(item=>item.id),'story identifier');
  distinct(catalog.stories.map(item=>item.title),'story title');
  for(const story of catalog.stories){
    distinct(story.paths.map(part=>part.name),'story choice');
    const scenes=[...story.start,...story.paths.flatMap(p=>p.steps)];
    distinct(scenes.map(storyEventId),'story event');
    distinct(scenes.map(s=>s.label),'story step');
    for(const scene of scenes){
      demand(CanonicalIdSchema.safeParse(sceneId(story,scene)).success,'Invalid story bookmark identifier '+story.id);
      const key=storyEventId(scene);
      const slice=slices.get('workflow.'+scene.topic);
      const event=slice?.records.traceEvents.find(e=>e.id===key);
      demand(event&&event.sourceIds.length>0&&event.sourceIds.every(id=>index.get(id)?.kind==='source'),
        'Story needs a sourced trace event '+key);
      if(scene.operation){
        const program=catalog.programs.find(p=>p.calls.some(c=>c.op===scene.operation));
        const call=program?.calls.find(c=>c.op===scene.operation);
        const anchor=index.get(event.componentId);
        demand(program&&call&&(program.id===scene.topic||event.componentId===component(call.component)||
          (anchor?.kind==='component'&&anchor.title===call.name)),
          'Story call must match its topic, component or API '+key);
      }
      if(scene.preset!==undefined) demand(slice?.chapter?.lab.options.some(o=>o.label===scene.preset),
        'Story preset must match a named lab option for '+key);
    }
  }
  distinct(catalog.infrastructure.map(s=>s.id),'office scenario');
  distinct(catalog.infrastructure.map(s=>s.title),'office title');
  for(const scenario of catalog.infrastructure){
    distinct(scenario.variants.map(x=>x.label),'office condition');
    distinct([...scenario.keywords,...scenario.variants.flatMap(path=>path.keywords)],'office search term');
    for(const path of scenario.variants){
      distinct(path.steps.map(s=>s.heading),'office step title');
      distinct(path.steps.map(s=>s.component),'office step link');
      for(const step of path.steps){
        const slice=slices.get('workflow.'+step.topic);
        demand(slice?.records.components.some(n=>n.id===component(step.component)),
          'Missing office component '+step.component+' in '+step.topic);
        demand(slice?.chapter?.lab.options.some(o=>o.label===step.preset),'Unknown office preset for '+step.topic);
        distinct(step.sources,'office reference');
        for(const ref of step.sources){
          demand(slice?.records.sources.some(s=>s.id===sourceId(ref)),'Unlinked office reference '+ref+' in '+step.topic);
        }
      }
    }
  }
  distinct(catalog.contents.map(area=>area.id),'directory area ID');
  distinct(catalog.contents.map(area=>area.title),'directory area');
  const sections=catalog.contents.flatMap(area=>area.sections);
  distinct(sections.map(section=>section.title),'directory section');
  const directoryTopics=sections.flatMap(section=>section.topics);
  distinct(directoryTopics,'directory topic');
  for(const key of directoryTopics)demand(slices.has('workflow.'+key),'Unknown directory topic '+key);
  demand(directoryTopics.length===slices.size,'Every topic must appear in the directory');
  const syllabus = catalog.curriculum.flatMap(track => track.topics);
  distinct(catalog.curriculum.map(track => track.title),'learning path title');
  distinct(syllabus,'learning path topic');
  for (const key of syllabus) demand(slices.has('workflow.'+key),'Unknown learning path topic '+key);
  demand(syllabus.length===slices.size,'Every topic must appear in the learning paths');
  for(const track of catalog.curriculum){
    demand(track.transitions.length===track.topics.length-1,'Missing learning path transition in '+track.title);
    distinct(track.transitions,'learning path transition');
  }
  const readings=Object.entries(catalog.articles);
  demand(readings.length===slices.size,'Every topic needs one article');
  distinct(readings.map(([,article])=>article.question),'article question');
  distinct(readings.map(([,article])=>article.answer),'article answer');
  for(const [id,article] of readings) {
    demand(slices.has('workflow.'+id),'Article lacks a topic '+id);
    demand(id!==article.compare && slices.has('workflow.'+article.compare),'Invalid related article for '+id);
  }
  const exercises=Object.entries(catalog.practice);
  demand(Object.keys(catalog.bindings).length===slices.size,'Every topic needs one call guide');
  demand(exercises.length===slices.size,'Every lab needs one practice task');
  distinct(exercises.map(([,task])=>task.goal),'practice goal');
  for(const [i,[id,task]] of exercises.entries()){
    if(i%10===0)yield;
    const slice=slices.get('workflow.'+id);
    demand(slice,'Practice task lacks a lab '+id);
    const lab=slice.chapter?.lab;
    const guide=catalog.bindings[id];
    demand(guide,'Missing call guide for '+id);
    distinct(guide.args.map(part=>part.name),'argument name for '+id);
    const model={version:catalog.version,digest,eventIds:slice.records.traceEvents.map(item=>item.id)};
    for(const example of slice.records.languageExamples){
      const source=slice.examples[example.id]??'';
      const parsed=lab?readLab(lab,example.language,source):recognize(example.language,source);
      demand(parsed.ok&&mapParameters(guide,example.language,source,'call' in parsed?parsed.call:parsed.ranges.call),
        'Call arguments do not match '+example.id);
      if(lab&&'range' in parsed){
        // Reuse the just-validated span. The simulation parses the edited
        // string once and proves that the resulting input matches the goal.
        const {start,end}=parsed.range;
        const trial=source.slice(0,start)+task.answer+source.slice(end);
        const run=simulateLab(lab,example.language,trial,model);
        demand(trial!==source&&run.ok&&run.value.ir.argument===task.answer,
          'Practice answer must change a valid input in '+example.id);
        demand(run.value.outcome,'Practice answer lacks an outcome in '+example.id);
      }else{
        const trial=task.answer==='none'?withSharing(example.language,source,task.answer):undefined;
        demand(trial&&trial!==source,'Practice answer must change a valid input in '+example.id);
        const tested=simulate(example.language,trial,model);
        demand(tested.ok&&tested.value.outcome,'Practice answer lacks an outcome in '+example.id);
      }
    }
  }
  const overview = slices.get('workflow.windows');
  demand(overview,'Missing architecture overview');
  const grid = catalog.overview.flat().map(component);
  distinct(grid,'overview placement');
  demand(overview.records.components.length===grid.length && overview.records.components.every(n=>grid.includes(n.id)), 'Overview cells and components differ');
  const rowsByLayer=['user-mode','native-api','trust-boundary','kernel-services','io-stack','hardware'];
  for (const [i,row] of catalog.overview.entries()) {
    demand(row.every(key=>general.get(component(key))?.layer===rowsByLayer[i]),'Unexpected layer in row '+(i+1));
  }
  demand(catalog.overview[2]?.length===1,'The overview needs a single boundary');
  for (const item of index.values()) demand(members.has(item.id),'Record has no path '+item.id);
  // Every map must have a path back to the overview through shared components.
  // Common references alone do not make a map traversable.
  const reachable = new Set([overview.id]);
  for (const key of reachable) {
    const slice = slices.get(key);
    demand(slice, 'Unknown path '+key);
    for (const node of slice.records.components) {
      for (const neighbor of members.get(node.id) ?? []) reachable.add(neighbor);
    }
  }
  for (const key of slices.keys()) demand(reachable.has(key),'Unreachable path '+key);
  const rows = new Map<string,ContentManifest['searchIndex'][number]>();
  for (const [i,slice] of [...slices.values()].entries()) {
    if(i%5===0)yield;
    // Each topic can repeat the same component, claim or source. Only
    // index its canonical definition, in the order it first appears.
    const records=slice.records;
    const unseen=(r:Entity)=>!rows.has(r.id);
    const components=records.components.filter(unseen).map(node=>{
      const entry=index.get(node.id);
      return entry?.kind==='component'?entry:node;
    });
    const available={...records,pack:manifest.pack,components,
      claims:records.claims.filter(unseen),sources:records.sources.filter(unseen)};
    for (const row of buildSearchIndex(available)) {
      const entity=index.get(row.id);
      if (row.kind==='workflow' || row.kind==='language-example') {
        const examples = row.kind==='language-example' ? [slice.call+' '+row.title, row.title+' '+slice.call, row.title+' '+slice.label] : [slice.call];
        row.aliases = [...new Set([...row.aliases,...examples])];
      }
      const body=entity?.kind==='component' ? entity.responsibility : entity?.kind==='glossary-term' ? entity.definition :
        entity?.kind==='workflow' ? row.aliases.join(' ') :
        entity?.kind==='language-example' ? row.aliases.join(' ') : '';
      if(body) row.tokens=[...new Set([...row.tokens,...body.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)])];
      rows.set(row.id,row);
    }
  }
  const allEdges = [...slices.values()].flatMap(s=>s.records.relationships);
  return {catalog,index,members,slices,digest,searchIndex:[...rows.values()],allEdges};
}

export function connectionNote(chapter:Chapter | undefined, entity:Entity) {
  if (chapter && entity.kind==='relationship') {
    return [...chapter.steps,...chapter.extra].find(h=>linkId(chapter.id,h)===entity.id)?.explanation;
  }
  return '';
}
export const compactTitle = (entity:Entity) => entity.kind==='claim' ? limit(entity.statement) : display(entity.kind);
