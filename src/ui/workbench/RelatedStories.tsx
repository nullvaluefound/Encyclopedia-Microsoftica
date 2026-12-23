import { createContext, useContext } from 'react';
import { stage,storyForTopic,type Position } from '../../domain/stories.ts';
import { dialogOpener } from './focus';
import { Icon } from './Icon';
import { useBench } from './session';

export const StoryTarget=createContext<((id:string,place:Position)=>void)|undefined>(undefined);

// A browser centering a story link can leave part of the preceding
// button row beneath the sticky article menu. Adjust after activation
// so pointerdown and click still use the same coordinates.
function revealActions(link:HTMLButtonElement){
  const article=link.closest('article');
  const menu=article?.querySelector<HTMLElement>('.read-place');
  const actions=article?.querySelector<HTMLElement>('.reading-intro > .actions');
  if(!article||!menu||!actions||getComputedStyle(menu).position!=='sticky')return;
  const edge=menu.getBoundingClientRect().bottom;
  const near=actions.getBoundingClientRect();
  if(near.top>=edge||near.bottom<=edge)return;
  const scrolled=getComputedStyle(article).overflowY!=='visible';
  const bottom=scrolled?Math.min(innerHeight,article.getBoundingClientRect().bottom):innerHeight;
  // The return target must stay in view even with large text or a
  // very short pane. Leave fully scrolled rows offscreen in that case.
  const room=bottom-link.getBoundingClientRect().bottom-8;
  let distance=near.top-edge-8;
  if(-distance>room){
    const partial=Array.from(actions.querySelectorAll('button'),el=>el.getBoundingClientRect())
      .find(r=>r.top<edge&&r.bottom>edge);
    if(!partial||edge+8-partial.top>room)return;
    distance=partial.top-edge-8;
  }
  if(scrolled)article.scrollTop+=distance;
  else window.scrollBy(0,distance);
}

export function RelatedStories(){
  const {atlas,current}=useBench();
  const open=useContext(StoryTarget);
  if(!open)return null;
  return atlas.directory.catalog?.stories.map(story=>{
    const place=storyForTopic(story,atlas.workflow.id,current.traceId);
    if(!place)return null;
    const scene=stage(story,place).current;
    return <button type="button" key={story.id} className="reading-story" aria-haspopup="dialog"
      onClick={e=>{
        revealActions(e.currentTarget);
        dialogOpener(()=>open(story.id,place))(e);
      }}>
      <Icon name="stories" size={18}/><span>Story · {story.title}<small>Step {place.index+1} · {scene.label}</small></span>
      <Icon name="next" size={16}/>
    </button>;
  });
}
