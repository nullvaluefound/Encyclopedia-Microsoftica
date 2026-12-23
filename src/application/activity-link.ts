import type { Directory } from '../domain/content/catalog.ts';
import { labLanguages } from '../domain/content/catalog-schema.ts';
import { experiments,experimentNames,type Experiment } from '../domain/experiments.ts';
import { savedScene } from '../domain/stories.ts';
import type { Language } from '../domain/simulation/recognizer.ts';

export type Activity =
  | {type:'story'|'task';scene:string}
  | {type:'office';id:string;variant:0|1;component:string}
  | {type:'experiment';id:Experiment}
  | {type:'investigate';id:string}
  | {type:'program'|'example';id:string;language:Language}
  | {type:'system';topic:string;component:string}
  | {type:'timeline';event:string;style:'sequence'|'handoff'};

// The encoder deliberately has no general object or query serializer.
// Only checked catalog identifiers and presentation choices cross the tab.
export function activityHash(value:Activity){
  const start='#/'+value.type+'/';
  switch(value.type){
    case 'story':case 'task':return start+value.scene.slice('story.'.length);
    case 'office':return start+value.id+'.'+(value.variant===0?'a':'b')+'.'+value.component;
    case 'experiment':case 'investigate':return start+value.id;
    case 'program':case 'example':return start+value.id+'.'+value.language;
    case 'system':return start+value.topic+'.'+value.component.slice('component.'.length);
    case 'timeline':return start+value.event.slice('trace.'.length)+'.'+value.style;
  }
}

type Landing={topic:string;component:string;trace?:string;caption:string};
export type ActivityVisit=
  | {type:'story'|'task';id:string;place:NonNullable<ReturnType<typeof savedScene>>['place']}
  | {type:'office';id:string;variant:0|1;index:number}
  | {type:'experiment';id:Experiment}
  | {type:'investigate';id:string}
  | {type:'program'|'example';id:string;language:Language}
  | {type:'system'}
  | {type:'timeline';sequence:boolean};
export type Destination=Landing&{visit:ActivityVisit};

export function readActivity(directory:Directory,hash:string):Destination|undefined{
  const data=directory.catalog;
  if(!data||hash.length>196)return;
  const parts=/^#\/(story|task|office|experiment|investigate|program|example|system|timeline)\/([a-z0-9-]+(?:\.[a-z0-9-]+){0,2})$/.exec(hash);
  const type=parts?.[1];
  const value=parts?.[2];
  if(!type||!value)return;
  const [id,second,third]=value.split('.');
  if(!id)return;

  if(type==='story'||type==='task'){
    const exact=savedScene(directory,'story.'+value);
    if(!exact)return;
    const {topic,event,caption,story,place}=exact;
    return {topic,component:event.componentId,trace:event.id,caption,visit:{type,id:story.id,place}};
  }
  if(type==='office'){
    const scenario=data.infrastructure.find(item=>item.id===id);
    if(!scenario||!third||second!=='a'&&second!=='b')return;
    const variant=second==='a'?0:1;
    const branch=scenario.variants[variant];
    const index=branch.steps.findIndex(step=>step.component===third);
    const step=branch.steps[index];
    if(!step)return;
    return {topic:'workflow.'+step.topic,component:'component.'+step.component,
      caption:scenario.title+' · '+branch.label+' · '+step.heading,visit:{type,id,variant,index}};
  }
  if(type==='investigate'){
    const topic='workflow.'+id;
    const path=directory.slices.get(topic);
    if(!path||second)return;
    const article=data.articles[id];
    if(!article||!data.practice[id]||!data.practice[article.compare]||!directory.slices.has('workflow.'+article.compare))return;
    return {topic,component:path.anchor,caption:article.question,visit:{type,id}};
  }
  if(type==='experiment'){
    const experiment=experimentNames.find(name=>name===value);
    if(!experiment)return;
    const {title,anchor}=experiments[experiment];
    const topic='workflow.'+anchor;
    const component=directory.slices.get(topic)?.anchor;
    return component?{topic,component,caption:title,visit:{type,id:experiment}}:undefined;
  }
  const topic='workflow.'+id;
  const path=directory.slices.get(topic);
  if(!path||!second)return;
  if(type==='system'){
    const component='component.'+second;
    const node=path.records.components.find(item=>item.id===component);
    return !third&&node?{topic,component,caption:path.label+' · '+node.title,visit:{type}}:undefined;
  }
  if(type==='timeline'){
    const trace='trace.'+id+'.'+second;
    const event=directory.index.get(trace);
    if(event?.kind!=='trace-event'||!directory.members.get(trace)?.includes(topic)||
      third!=='sequence'&&third!=='handoff')return;
    return {topic,component:event.componentId,trace,caption:path.label+' · '+event.title,visit:{type,sequence:third==='sequence'}};
  }
  if(third||type!=='program'&&type!=='example')return;
  const language=labLanguages.find(name=>name===second);
  const entry=type==='program'?data.programs.find(item=>item.id===id):data.listings.find(item=>item.topic===id);
  if(!language||!entry)return;
  const name=path.records.languageExamples.find(item=>item.language===language)?.title;
  if(!name)return;
  return {topic,component:path.anchor,caption:entry.title+' · '+name,visit:{type,id,language}};
}

// Omit the path of an offline copy, username, password, search parameters
// and the current hash. An exported fragment travels with another copy.
export function localAddress(location:{protocol:string;origin:string;pathname:string},fragment:string){
  return (location.protocol==='http:'||location.protocol==='https:'?location.origin+location.pathname:'')+fragment;
}
