import type {Directory} from './content/catalog.ts';
import type {Scene,Story} from './content/catalog-schema.ts';
import {scenePlace,scenes,storyEventId,type Position} from './stories.ts';

const lower=(text:string)=>text.toLowerCase().trim().replace(/\s+/g,' ');
type Stop={
  area:string;
  place:Position;
  scene:Scene;
  terms:string[];
  body:string;
  calls:string[];
};
export type StoryResult={story:Story;stop?:Stop;matched?:string};
const table=new WeakMap<Directory,ReturnType<typeof index>>();

export function sceneProgram(directory:Directory,scene:Scene){
  if(!scene.operation)return;
  for(const program of directory.catalog?.programs??[]){
    const call=program.calls.find(c=>c.op===scene.operation);
    if(call)return {program,call};
  }
}

function index(directory:Directory){
  const areas=new Map<string,string>();
  const catalog=directory.catalog;
  if(!catalog)return [];
  for(const a of catalog.contents)for(const section of a.sections){
    for(const topic of section.topics)areas.set(topic,a.id);
  }
  return catalog.stories.map(story=>{
    const stops:Stop[]=scenes(story).map(scene=>{
      const slice=directory.slices.get('workflow.'+scene.topic);
      const event=directory.index.get(storyEventId(scene));
      if(!slice||event?.kind!=='trace-event')throw Error('Missing story event');
      const component=directory.index.get(event.componentId);
      const place=scenePlace(story,scene);
      const branch=place.choice!==null?story.paths[place.choice].name:'';
      const target=sceneProgram(directory,scene);
      const program=target?.program;
      const calls=target?[target.call.name]:[];
      if(slice.anchor===event.componentId&&!calls.includes(slice.call))calls.push(slice.call);
      const terms=[scene.label,slice.label,event.title,component?.kind==='component'?component.title:'',...calls,branch].map(lower);
      const body=lower([...terms,scene.body,scene.preset??'',slice.call,program?.title??''].join(' '));
      return {area:areas.get(scene.topic)??'',scene,place,terms,body,calls};
    });
    return {story,stops,title:lower(story.title),body:lower([story.title,story.question,story.premise,story.decision].join(' '))};
  });
}

// A card is a single route. A precise label or API outranks a passing
// mention in a caption. An area filter always lands inside that area.
export function storyResults(directory:Directory,query:string,area:string,include?:(story:Story,scene:Scene)=>boolean):StoryResult[]{
  let items=table.get(directory);
  if(!items){
    items=index(directory);
    table.set(directory,items);
  }
  const phrase=lower(query);
  const words=phrase.split(' ');
  const contains=(body:string)=>words.every(word=>body.includes(word));
  const found:StoryResult[]=[];
  for(const item of items){
    const {story}=item;
    const rows=item.stops.filter(s=>(!area||s.area===area)&&(!include||include(story,s.scene)));
    if(!rows.length)continue;
    const title=!phrase||item.title===phrase;
    const direct=title?undefined:rows.find(s=>lower(s.scene.label)===phrase)??rows.find(s=>s.terms.includes(phrase));
    const general=title||contains(item.body);
    const stop=direct??(general?(area||include?rows[0]:undefined):rows.find(s=>s.body.includes(phrase))??rows.find(s=>contains(s.body)));
    if(stop){
      const matched=phrase?stop.calls.find(call=>lower(call).includes(phrase)):undefined;
      found.push({story,stop,...(matched?{matched}:{})});
    }else if(general)found.push({story});
  }
  return found.sort((a,b)=>Number(!!b.matched)-Number(!!a.matched));
}
