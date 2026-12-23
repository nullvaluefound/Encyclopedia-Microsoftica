import { atlasFor, type Atlas, type Lesson } from './atlas.ts';
import { curriculum, progress, type Study } from './learning.ts';

export type ReviewScope='mixed'|'missed'|'path'|'earned';
export type ReviewItem={topic:string;label:string;lesson:Lesson;reason:'Retry'|'New'|'Recall'};

// Freeze one short set at a time. New answers influence the next set, never the
// order or eligibility of questions the learner has already agreed to try.
export function reviewSet(atlas:Atlas,study:Study,scope:ReviewScope):ReviewItem[]{
  const {paths,active}=curriculum(atlas,study);
  const pool:ReviewItem[]=[];
  const passed=new Map<string,number>();
  const totals=new Map<string,number>();
  const ranks={Retry:0,New:1,Recall:2};
  const queue=active?[active,...paths.filter(path=>path!==active)]:paths;
  for(const path of queue){
    if(scope==='path'&&path!==active)continue;
    for(const member of [...path.members].sort((a,b)=>Number(b.id===atlas.workflow.id)-Number(a.id===atlas.workflow.id))){
      const topic=atlasFor(atlas,member.id);
      const {available}=progress(topic,study);
      for(const lesson of topic.records.learningSteps){
        const {outcome,answer}=lesson.check;
        const attempted=study.attempts[lesson.id];
        totals.set(outcome,(totals.get(outcome)??0)+1);
        if(attempted?.demonstrated)passed.set(outcome,(passed.get(outcome)??0)+1);
        if(!available(lesson))continue;
        const reason=!attempted?'New':attempted.latest===answer?'Recall':'Retry';
        if(scope==='missed'&&reason!=='Retry'||scope==='earned'&&!attempted?.demonstrated)continue;
        pool.push({topic:member.id,label:topic.label,lesson,reason});
      }
    }
  }
  const result:ReviewItem[]=[];
  const counts=new Map<string,number>();
  const attempts=(item:ReviewItem)=>study.attempts[item.lesson.id]?.count??0;
  function priority({lesson:{check:{outcome}}}:ReviewItem){
    return (counts.get(outcome)??0)+(passed.get(outcome)??0)/(totals.get(outcome)??1);
  }
  while(pool.length&&result.length<5){
    // Surface mistakes first, vary skills, then favor less practiced questions.
    // Stable order keeps ties near the current topic and its path.
    pool.sort((a,b)=>ranks[a.reason]-ranks[b.reason]||priority(a)-priority(b)||attempts(a)-attempts(b));
    const item=pool.shift();
    if(!item)break;
    result.push(item);
    const skill=item.lesson.check.outcome;
    counts.set(skill,(counts.get(skill)??0)+1);
  }
  return result;
}
