import { anchorable, atlasFor, title, type Atlas, type Entity, type Lesson, type Source } from './atlas.ts';
import { fileGuide } from './content/file-open.ts';
import type { Study } from './learning.ts';
import { type Walk, resolveWalk } from './saved-walk.ts';
import { savedScene } from './stories.ts';
import { reading } from './reference.ts';
import type { Language } from './simulation/recognizer.ts';

export type GuideOptions={notes:boolean;examples:boolean;checks:boolean;answers:boolean;language:Language};
export type GuideSelection={title:string;ids:string[];topic?:string;byId?:ReadonlyMap<string,string>;connections?:ReadonlyMap<string,{from:string;component:string}>};
export const maxSheets=12;

export function guideEntry(root:Atlas,id:string,preferred?:string,walk?:Walk){
  const route=walk?resolveWalk(root.directory,walk):undefined;
  const target=savedScene(root.directory,id);
  const entity=route?.first.edge??target?.event??root.directory.index.get(id);
  if(!entity||!anchorable(entity))return;
  const topics=route?[route.first.topicId]:target?[target.topic]:root.directory.members.get(id)??[];
  const topic=preferred&&topics.includes(preferred)?preferred:topics.includes(root.workflow.id)?root.workflow.id:topics[0];
  if(!topic)return;
  const atlas=atlasFor(root,topic);
  const caption=route?.caption??target?.caption??(entity.kind==='workflow'?reading(atlas)?.question??entity.title:title(entity));
  return {entity,atlas,target,route,caption};
}

function describe(a:Atlas,e:Entity){
  switch(e.kind){
    case 'component':return e.responsibility;
    case 'glossary-term':return e.definition;
    case 'relationship':return a.node(e.fromId).shortTitle+' → '+a.node(e.toId).shortTitle+'. '+e.condition;
    case 'trace-event':return e.summary;
    case 'learning-step':return e.instruction;
    case 'workflow':return reading(a)?.answer??e.title;
    default:return '';
  }
}

// The only private input to this projection is the saved artifact collection.
// Never accept draft code, run history, check attempts or the search text.
export function buildGuide(root:Atlas,artifacts:Study['artifacts'],selection:GuideSelection,options:GuideOptions){
  const questions:Lesson[]=[];
  const sources:Source[]=[];
  const selected=new Set(selection.ids.slice(0,maxSheets));
  const topics=new Set<string>();
  function references(ids:string[]){
    const numbers:number[]=[];
    for(const id of new Set(ids)){
      const record=root.directory.index.get(id);
      if(record?.kind!=='source')continue;
      const index=sources.findIndex(s=>s.id===record.id);
      numbers.push(index>=0?index+1:sources.push(record));
    }
    return numbers;
  }
  const sheets=[...selected].flatMap(id=>{
    const item=guideEntry(root,id,selection.byId?.get(id)??selection.topic,artifacts[id]?.walk);
    if(!item)return [];
    const {entity,atlas:a,caption,target,route}=item;
    if(entity.kind==='source')return [];
    const topic=a.workflow.id;
    const first=!topics.has(topic)&&!route;
    if(!route)topics.add(topic);
    const copy=reading(a);
    const intro=route?'Follow the numbered links in order. Read a reverse link from right to left.':target?.scene.body??describe(a,entity);
    const article=entity.kind==='workflow';
    const fact=route?undefined:target?target.event.summary:article?copy?.context:a.claimsFor(entity).find(c=>c.statement!==intro)?.statement;
    // An article prints the chosen path, so cite the steps it actually
    // describes. Other map branches can have unrelated contracts.
    const routeLinks=route?.hops.map(({origin,destination,reverse,edge,topicId})=>({
      arrow:(reverse?destination.title:origin.title)+' → '+(reverse?origin.title:destination.title),
      text:[reverse?'Reverse':'Forward',root.directory.slices.get(topicId)?.label,edge.label,edge.condition].join(' · '),
      refs:references(edge.sourceIds),
    }));
    const refs=route?[]:references(article?a.events.flatMap(event=>event.sourceIds):
      [...entity.sourceIds,...a.claimsFor(entity).flatMap(c=>c.sourceIds)]);
    // A reading route can only claim a shared component when that ID
    // occurs in both adjacent articles. Re-resolve titles and citations
    // from the catalog and omit any bridge with an excluded endpoint.
    const hop=article&&selection.connections?.get(id);
    const shared=hop&&selected.has(hop.from)&&hop.from!==id&&
      root.directory.members.get(hop.component)?.includes(hop.from)&&
      root.directory.members.get(hop.component)?.includes(id)?
      root.directory.index.get(hop.component):undefined;
    const connection=hop&&shared?.kind==='component'?{
      from:root.directory.slices.get(hop.from)?.label,title:shared.title,
      responsibility:shared.responsibility,refs:references(shared.sourceIds),
    }:undefined;
    const steps=article?a.events.map(event=>a.node(event.componentId).shortTitle):[];
    const topicLabel=route?'Study route':a.label;
    const example=first&&options.examples?a.records.languageExamples.find(e=>e.language===options.language):undefined;
    const lab=a.chapter?.lab;
    const code=example?{
      title:a.call,helper:!!lab?.helper,language:example.title,
      text:(a.examples[example.id]??'').trimEnd(),assumption:example.subset,
      task:copy?.experiment??lab?.task??'',guide:lab?.guide??fileGuide,refs:references(example.sourceIds),
    }:undefined;
    if(first&&options.checks){
      const lesson=a.records.learningSteps.find(l=>selected.has(l.id))??
        a.records.learningSteps.find(l=>l.componentIds.includes(a.componentOf(entity)??''))??a.entry;
      questions.push(lesson);
    }
    return [{
      id,caption,topicLabel,topic,routeLinks,kind:route?'study route':target?'story step':article?'article':entity.kind,
      scenario:route?route.info:target?['Step '+(target.place.index+1),target.branch,entity.applicability.scenario].filter(Boolean).join(' · '):entity.applicability.scenario,
      trust:route?'Reading order':target?'Illustrated example':entity.epistemicLabel,
      intro,fact,refs,steps,connection,limit:article?a.chapter?.limit??a.workflow.exclusions.map(x=>x.label).join(' · '):'',
      note:options.notes?artifacts[id]?.note??'':'',code,
    }];
  });
  const checks=questions.map(l=>{
    const claim=root.directory.index.get(l.check.claimId);
    return {
      id:l.id,title:l.title,prompt:l.check.prompt,choices:l.check.choices,
      solution:options.answers?{
        answer:String.fromCharCode(65+l.check.answer),why:l.check.rationale,refs:references(claim?.kind==='claim'?claim.sourceIds:l.sourceIds),
      }:undefined,
    };
  });
  return {title:selection.title,sheets,checks,sources,reviewed:root.directory.catalog?.reviewed,
    hasNotes:sheets.some(row=>!!row.note)};
}
export type Guide=ReturnType<typeof buildGuide>;

export const cite=(refs:number[])=>refs.length?' ['+refs.join(', ')+']':'';

export function guideText(guide:Guide){
  const lines=['MICROSOFTICA · STUDY GUIDE',guide.title,'Catalog dated '+guide.reviewed+' · Teaching models · Simulation only'];
  if(guide.hasNotes)lines.push('Includes personal notes. Keep this copy private.');
  for(const [i,row] of guide.sheets.entries()){
    lines.push('',(i+1)+'. '+row.caption,row.topicLabel+' · '+row.trust+' · '+row.scenario,row.intro+cite(row.refs));
    if(row.fact)lines.push(row.fact);
    if(row.connection){
      const c=row.connection;
      lines.push('Shared with '+c.from+' · '+c.title,c.responsibility+cite(c.refs));
    }
    row.routeLinks?.forEach((link,j)=>{lines.push('  '+(j+1)+'. '+link.arrow,'     '+link.text+cite(link.refs));});
    if(row.steps.length)lines.push('Trace','  '+row.steps.join(' → '));
    if(row.limit)lines.push('Scope','  '+row.limit);
    const code=row.code;
    if(code){
      lines.push('',(code.helper?'Teaching helper':'Practice')+' · '+code.title+' · '+code.language+cite(code.refs),
        code.assumption,code.text,code.guide.input,code.guide.result,code.task);
    }
    if(row.note)lines.push('','Personal note · Unreviewed',...row.note.split(/\r\n?|\n/).map(s=>'  | '+s));
  }
  if(guide.checks.length)lines.push('','QUESTIONS');
  for(const [i,check] of guide.checks.entries()){
    lines.push('',(i+1)+'. '+check.prompt,...check.choices.map((text,j)=>'  '+String.fromCharCode(65+j)+'. '+text));
  }
  if(guide.checks[0]?.solution)lines.push('','ANSWER KEY');
  for(const [i,{solution}] of guide.checks.entries()){
    if(solution)lines.push((i+1)+'. '+solution.answer+' — '+solution.why+cite(solution.refs));
  }
  lines.push('','REFERENCES');
  for(const [i,s] of guide.sources.entries())lines.push('['+(i+1)+'] '+s.title+' · '+s.locator,s.url);
  return lines.join('\r\n')+'\r\n';
}
