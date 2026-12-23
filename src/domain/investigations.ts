import type {Directory} from './content/catalog.ts';
import {experimentNames,experiments} from './experiments.ts';
import type {Study} from './learning.ts';
import {scenePlace,scenes} from './stories.ts';

// An investigation projects existing goals onto a pair of linked articles.
// Visiting a resource never creates a completion record. Reopening a question
// uses the same credit even if the lesson was completed from another view.
export function investigate(directory:Directory,study:Study,id:string){
  const data=directory.catalog;
  const topic=directory.slices.get(id);
  if(!data||!topic)return;
  const key=id.slice('workflow.'.length);
  const article=data.articles[key];
  const practice=data.practice[key];
  if(!article||!practice)return;
  const other=directory.slices.get('workflow.'+article.compare);
  const transfer=data.practice[article.compare];
  if(!other||!transfer||other===topic)return;
  const program=data.programs.find(item=>item.id===key);
  const lessons=topic.records.learningSteps;
  const passed=lessons.filter(l=>study.attempts[l.id]?.demonstrated).length;
  const review=lessons.filter(l=>{
    const attempt=study.attempts[l.id];
    return attempt&&attempt.latest!==l.check.answer;
  });
  const next=lessons.find(l=>!study.attempts[l.id]?.demonstrated);
  const lesson=next??review[0]??lessons[0];
  if(!lesson)return;
  const goals=[
    {kind:'practice',topic:id,title:'Try the input',prompt:practice.goal,done:!!study.practice?.[id]},
    {kind:'trace',topic:id,title:'Rebuild the trace',prompt:'Recall the order of the '+topic.records.traceEvents.length+' steps. Retry any links that needed a clue.',done:!!study.traceGoals?.[id]},
    {kind:'lesson',topic:id,title:'Check your understanding',prompt:lesson.check.prompt,done:passed===lessons.length},
    ...(program?[{kind:'program',topic:id,title:program.title,prompt:program.goal,done:!!study.programGoals?.[id]}] as const:[]),
    {kind:'transfer',topic:other.id,title:'Try a related case',prompt:transfer.goal,done:!!study.practice?.[other.id]},
  ] as const;
  const done=goals.filter(g=>g.done).length;
  const total=goals.length;
  const current=goals.find(g=>!g.done);
  const started=!!done||!!passed||!!review.length;
  return {id,key,topic,article,program,other,lesson,lessons,passed,review,goals,done,total,current,started};
}
export type Investigation=NonNullable<ReturnType<typeof investigate>>;
export type InvestigationGoal=Investigation['goals'][number];

export function investigationOptions(directory:Directory,plan:Investigation){
  const data=directory.catalog;
  if(!data)return;
  const key=plan.key;
  const story=data.stories.flatMap(record=>{
    const scene=scenes(record).find(s=>s.topic===key);
    return scene?[{name:record.title,heading:scene.label,id:record.id,place:scenePlace(record,scene)}]:[];
  });
  const office=data.infrastructure.flatMap(record=>{
    return ([0,1] as const).flatMap(variant=>{
      const path=record.variants[variant];
      const index=path.steps.findIndex(s=>s.topic===key);
      const stop=path.steps[index];
      return stop?[{name:record.title,variant:path.label,heading:stop.heading,place:{id:record.id,variant,index}}]:[];
    });
  });
  const experiment=experimentNames.filter(name=>experiments[name].topics.includes(key));
  const listing=data.listings.find(e=>e.topic===key);
  return {story,office,experiment,listing};
}

export type InvestigationFilter='all'|'active'|'done'|'review'|'program';

export function matchInvestigations(plans:Investigation[],query:string,filter:InvestigationFilter){
  const normalize=(s:string)=>s.normalize('NFKC').toLowerCase().trim();
  const words=normalize(query).split(/\s+/);
  return plans.filter(p=>{
    if(filter==='active'&&(!p.started||!p.current)||filter==='done'&&p.current||
      filter==='review'&&!p.review.length||filter==='program'&&!p.program)return false;
    if(!words[0])return true;
    const text=normalize([p.key,p.topic.group,p.topic.call,p.topic.label,p.article.question,
      p.article.bridge,p.other.label,p.other.call,p.program?.title,...(p.program?.calls.map(c=>c.name)??[])].join(' '));
    return words.every(w=>text.includes(w));
  });
}
