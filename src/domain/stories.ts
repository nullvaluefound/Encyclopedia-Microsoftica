import type {Directory} from './content/catalog.ts';
import type {Scene,Story} from './content/catalog-schema.ts';

export type Branch=0|1;
export type Position={index:number;choice:Branch|null};
export type StoryPlaces=Record<string,Position>;
export const firstScene:Position={index:0,choice:null};
export const storyEventId=({topic,event}:Scene)=>'trace.'+topic+'.'+event;

export function sequence(story:Story,choice:Branch|null):Scene[]{
  return choice===null?story.start:[...story.start,...story.paths[choice].steps];
}

export function stage(story:Story,position:Position){
  const {choice,index}=position;
  const steps=sequence(story,choice);
  const current=steps[index];
  if(!current)throw new Error('Unknown story position');
  const fork=story.start.length-1;
  const selecting=index===fork;
  const final=choice!==null&&index===steps.length-1;
  return {steps,current,fork,selecting,final};
}

// Automatic advances always stop at the fork, even on a replay.
export function advance(story:Story,position:Position):Position {
  const {selecting,final}=stage(story,position);
  return selecting||final?position:{...position,index:position.index+1};
}

export function chooseEnding(story:Story,choice:Branch):Position{
  return {choice,index:story.start.length};
}

export function scenes(story:Story){
  return [...story.start,...story.paths.flatMap(path=>path.steps)];
}

// Shared steps always reopen before the choice. A match in either ending
// needs the branch as well as the step number to reconstruct the right view.
export function scenePlace(story:Story,scene:Scene):Position{
  const index=story.start.indexOf(scene);
  if(index>=0)return {index,choice:null};
  for(const choice of [0,1] as const){
    const at=story.paths[choice].steps.indexOf(scene);
    if(at>=0)return {choice,index:story.start.length+at};
  }
  throw new Error('Unknown scene');
}
export function storyForTopic(story:Story,topic:string,eventId?:string){
  const matches=scenes(story).filter(s=>'workflow.'+s.topic===topic);
  const match=matches.find(s=>storyEventId(s)===eventId)??matches[0];
  return match?scenePlace(story,match):undefined;
}

// A story may reuse the same sourced event in another context. Within
// one story the catalog guarantees that each event occurs exactly once.
// Never save a step number or a choice index that could change on reorder.
export const sceneId=(story:Story,scene:Scene)=>'story.'+story.id+'.'+scene.topic+'.'+scene.event;
export function savedScene(directory:Directory,id:string){
  if(!id.startsWith('story.'))return;
  const story=directory.catalog?.stories.find(item=>item.id===id.split('.')[1]);
  if(!story)return;
  const scene=scenes(story).find(step=>sceneId(story,step)===id);
  if(!scene)return;
  const event=directory.index.get(storyEventId(scene));
  if(event?.kind!=='trace-event')return;
  const place=scenePlace(story,scene);
  const branch=place.choice===null?'':story.paths[place.choice].name;
  const caption=story.title+' · '+scene.label;
  return {story,scene,event,place,branch,caption,topic:'workflow.'+scene.topic};
}
