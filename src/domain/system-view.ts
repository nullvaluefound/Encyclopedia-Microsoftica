import type { Directory } from './content/catalog.ts';
import type { Scene, WindowsCatalog } from './content/catalog-schema.ts';
import { storyEventId, type Position } from './stories.ts';

// A hotspot is an entry point to one section of the published directory.
// A position in this illustration never creates a new architectural link.
export const parts=[
  {area:'desktop',name:'Desktop',topic:'shell',component:'explorer'},
  {area:'runtimes',name:'Terminal',topic:'console',component:'terminal'},
  {area:'operations',name:'Tools',topic:'service-names',component:'services-console'},
  {area:'media',name:'Display',topic:'graphics',component:'dwm'},
  {area:'essentials',name:'Windows',topic:'windows',component:'ntdll'},
  {area:'execution',name:'Processor',topic:'threads',component:'cpu'},
  {area:'files',name:'Storage',topic:'storage',component:'disk'},
  {area:'devices',name:'USB',topic:'usb',component:'device'},
  {area:'infrastructure',name:'Server',topic:'directory',component:'windows-server'},
  {area:'connectivity',name:'Network',topic:'network',component:'nic'},
] as const;
export type Part=(typeof parts)[number];
export type Area=WindowsCatalog['contents'][number];
export type Section=Area['sections'][number];
export type Station={part:Part;area:Area;section:Section;topic:string};
export type SystemCursor={
  topic:string;component:string;mode:'parts'|'tasks';story:string;place:Position;
};

const memory=new WeakMap<Directory,ReturnType<typeof index>>();
function index(directory:Directory) {
  const topics=new Map<string,Station>();
  const areas=new Map<string,Area>();
  const catalog=directory.catalog;
  if(!catalog)throw Error('The system illustration needs a Windows directory.');
  for(const area of catalog.contents) {
    const part=parts.find(item=>item.area===area.id);
    if(!part||areas.has(area.id))throw Error('Unknown or duplicate system area '+area.id);
    areas.set(area.id,area);
    for(const section of area.sections)for(const topic of section.topics) {
      if(topics.has(topic)||!directory.slices.has('workflow.'+topic))throw Error('Invalid system topic '+topic);
      topics.set(topic,{part,area,section,topic});
    }
    if(topics.get(part.topic)?.area!==area||
      !directory.slices.get('workflow.'+part.topic)?.records.components.some(node=>node.id==='component.'+part.component))
      throw Error('System shortcut does not match its component or area '+area.id);
  }
  if(!catalog.stories.length||areas.size!==parts.length||topics.size!==directory.slices.size)
    throw Error('The system illustration is incomplete.');
  return {topics,areas,catalog};
}
export function stations(directory:Directory){
  const cached=memory.get(directory);
  if(cached)return cached;
  const built=index(directory);
  memory.set(directory,built);
  return built;
}

export function fromPart(part:Part) {
  return {topic:part.topic,component:'component.'+part.component};
}

export function taskStop(directory:Directory,scene:Scene){
  const place=stations(directory).topics.get(scene.topic);
  const slice=directory.slices.get('workflow.'+scene.topic);
  const event=slice?.records.traceEvents.find(row=>row.id===storyEventId(scene));
  if(!place||!event)throw Error('Unknown story position in the system view.');
  return {place,event};
}
