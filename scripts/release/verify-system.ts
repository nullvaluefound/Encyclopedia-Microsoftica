import { strict as assert } from 'node:assert';
import {openAtlasPage} from './browser-entry.ts';
import { mkdir,writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium,firefox,webkit,expect,type Page } from '@playwright/test';
import { preview } from 'vite';
import { windowsCatalog,catalogIdentity } from '../../src/adapters/content/windows.ts';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { createAtlas,atlasFor,type Atlas } from '../../src/domain/atlas.ts';

import { parts,stations,taskStop } from '../../src/domain/system-view.ts';
import { scenes,scenePlace } from '../../src/domain/stories.ts';

const engines={chromium,firefox,webkit};
const args=process.argv.slice(2);
const local=args.includes('--local');
const engine=args.find(k=>k in engines)??'chromium';
assert(Object.hasOwn(engines,engine));
const names=args.filter(k=>k!==engine&&k!=='--local');
if(staticContentManifest.status!=='ready')throw Error('Compile the original pack first');
const root=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);
const {catalog,areas}=stations(root.directory);
const systems=parts.filter(p=>!names.length||names.includes(p.area));
assert(systems.length&&names.every(id=>systems.some(item=>item.area===id)),'Unknown subject area');
const folder=resolve('.tmp',local?'review-local':'review-preview');
const file='system-'+engine+(names.length?'-focused':'');
const origin=local?'http://127.0.0.1:4173/':'http://127.0.0.1:4292/';
await mkdir(folder,{recursive:true});
const server=local?null:await preview({preview:{host:'127.0.0.1',port:4292,strictPort:true}});
const sizes=[[320,640],[390,844],[768,1024],[960,768],[1200,720],[1366,768],[1680,945]] as const;
const errors:string[]=[];
const rows:{area:string;width:number;topics:number;components:number;issues:string[]}[]=[];
const tasks:{story:string;scenes:number;width:number;issues:string[]}[]=[];
function expected(path:Atlas) {
  return {id:path.workflow.id.slice(9),title:path.label,call:path.call,helper:!!path.chapter?.lab.helper,
    nodes:path.nodes.map(n=>({id:n.id,title:n.title,responsibility:n.responsibility}))};
}

async function inspect(page:Page,area:string,width:number) {
  const subject=areas.get(area);
  assert(subject);
  const sections=subject.sections.map(s=>({
    title:s.title,topics:s.topics.map(id=>expected(atlasFor(root,'workflow.'+id))),
  }));
  // Select each displayed option and match the actual panel against the compiled topic.
  // Dispatch change inside the page to avoid a round trip for every component.
  const result=await page.locator('.system-view').evaluate(async(root,{area,sections})=>{
    const issues:string[]=[];
    let topics=0;
    let components=0;
    const tick=()=>new Promise<void>(done=>queueMicrotask(done));
    const find=(s:string)=>{
      const el=root.querySelector<HTMLElement>(s);
      if(!el)throw Error('Missing control '+s);
      return el;
    };
    const choose=async(control:string,value:string)=>{
      const element=find(control);
      if(!(element instanceof HTMLSelectElement))throw Error(control);
      element.value=value;
      element.dispatchEvent(new Event('change',{bubbles:true}));
      await tick();
      if(element.value!==value)issues.push('Unreachable '+value);
    };
    const detail=find('.pc-details');
    const wide=()=>root.scrollWidth>root.clientWidth+1||detail.scrollWidth>detail.clientWidth+1;
    const overflow=()=>Array.from(root.querySelectorAll('button,summary')).filter(el=>
      el.getClientRects().length&&el.scrollWidth>el.clientWidth+1).map(n=>n.textContent);
    await choose('.pc-top select',area);
    if(find('.pc-window').dataset.zone!==area)issues.push('Mismatch at '+area);
    for(const section of sections){
      await choose('.pc-details label select',section.title);
      if(find('.pc-topic select option:checked').textContent!==section.topics[0]?.title)issues.push(section.title+' initial topic');
      for(const topic of section.topics){
        topics++;
        await choose('.pc-topic select',topic.id);
        if(find('.pc-topic select option:checked').textContent!==topic.title)issues.push('Topic '+topic.id);
        if(find('.pc-code code').textContent!==topic.call)issues.push('Call '+topic.id);
        if(find('.pc-code button:last-child').textContent!==(topic.helper?'Helper':'API'))issues.push('Type '+topic.id);
        const choices='.pc-details > label:last-of-type select';
        if(root.querySelectorAll(choices+' option').length!==topic.nodes.length)issues.push('Wrong node count '+topic.id);
        const cuts=overflow();
        if(cuts.length)issues.push('Clipped '+topic.id+' '+cuts.join(','));
        for(const node of topic.nodes){
          components++;
          await choose(choices,node.id);
          if(find('.pc-reading b').textContent!==node.title||find('.pc-reading p').textContent!==node.responsibility)
            issues.push('Mismatched entry '+topic.id+' '+node.id);
          if(wide())issues.push('Overflow '+topic.id+' '+node.id);
        }
      }
    }
    return {topics,components,issues};
  },{area,sections});
  rows.push({area,width,...result});
  if(result.issues.length)console.warn(area,width,result.issues.slice(0,5));
}
async function checkDrawing(page:Page,width:number,mode:string) {
  const clips=await page.locator('.pc-window').evaluate(el=>{
    const bounds=el.getBoundingClientRect();
    return [...el.querySelectorAll<HTMLButtonElement>('[data-callout]')].filter(b=>{
      const rect=b.getBoundingClientRect();
      if(!rect.width)return false;
      return rect.left<bounds.left-1||rect.right>bounds.right+1||rect.top<bounds.top-1||rect.bottom>bounds.bottom+1;
    }).map(b=>b.dataset.callout);
  });
  if(clips.length)errors.push(width+' '+mode+' callouts outside diagram '+clips.join(', '));
}

async function tasksAt(page:Page,width:number) {
  await page.getByRole('button',{name:'Follow a task',exact:true}).click();
  await checkDrawing(page,width,'tasks');
  for(const story of catalog.stories){
    const entries=scenes(story).map(s=>{
      const {place,event}=taskStop(root.directory,s);
      const path=atlasFor(root,'workflow.'+s.topic);
      return {scene:scenePlace(story,s),label:s.label,area:place.part.area,component:path.node(event.componentId).title,
        call:path.call,preset:s.preset};
    });
    const issues=await page.locator('.system-view').evaluate(async(root,{entries,id})=>{
      const problems:string[]=[];
      const tick=()=>new Promise<void>(resolve=>queueMicrotask(resolve));
      const select=root.querySelector<HTMLSelectElement>('.pc-top select');
      if(!select)throw Error('Missing task chooser');
      select.value=id;
      select.dispatchEvent(new Event('change',{bubbles:true}));
      await tick();
      let prior:number|null=null;
      const seek=async(i:number)=>{
        const button=root.querySelectorAll<HTMLButtonElement>('.pc-playback nav button')[i];
        if(!button)throw Error('Missing step '+i);
        button.click();await tick();
      };
      for(const step of entries){
        const {choice,index}=step.scene;
        if(choice!==null&&choice!==prior){
          await seek(entries.filter(e=>e.scene.choice===null).length-1);
          root.querySelectorAll<HTMLButtonElement>('.pc-choice button')[choice]?.click();
          await tick();
          prior=choice;
        }
        await seek(index);
        if(root.querySelector('.pc-task h3')?.textContent!==step.label||
          root.querySelector('.pc-reading b')?.textContent!==step.component||
          root.querySelector('.pc-window')?.getAttribute('data-zone')!==step.area||
          root.querySelector('.pc-code code')?.textContent!==step.call||
          (step.preset&&!root.querySelector('.pc-code button')?.textContent?.includes(step.preset)))problems.push('Wrong step '+step.label);
        if(root.scrollWidth>root.clientWidth+1||[...root.querySelectorAll('button,.pc-details')].some(el=>
          el.getClientRects().length&&el.scrollWidth>el.clientWidth+1))problems.push('Overflow '+step.label);
      }
      return problems;
    },{entries,id:story.id});
    if(issues.length)console.warn(story.id,width,issues.slice(0,5));
    tasks.push({story:story.id,width,scenes:entries.length,issues});
  }
  await page.getByRole('button',{name:'Explore parts',exact:true}).click();
}
try{
  const browser=await engines[engine as keyof typeof engines].launch();
  try{
    const page=await browser.newPage({reducedMotion:'reduce',viewport:{width:1366,height:768}});
    page.setDefaultTimeout(15000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,180));});
    page.on('request',r=>{if(!r.url().startsWith(origin)||r.method()!=='GET')errors.push('Unexpected request');});
    await openAtlasPage(page,origin,catalogIdentity.digest);
    await expect(page.locator('[data-atlas-digest]')).toHaveAttribute('data-atlas-digest',catalogIdentity.digest);
    await page.getByRole('button',{name:'Windows system view',exact:true}).click();
    await page.locator('.pc-window').waitFor();
    for(const [width,height] of sizes){
      await page.setViewportSize({width,height});
      for(const part of systems)await inspect(page,part.area,width);
      await checkDrawing(page,width,'parts');
      await tasksAt(page,width);
      const summary={widths:new Set(rows.map(r=>r.width)).size,areas:new Set(rows.map(r=>r.area)).size,
        topics:rows.reduce((n,r)=>n+r.topics,0),components:rows.reduce((n,r)=>n+r.components,0),
        scenes:tasks.reduce((n,r)=>n+r.scenes,0),issues:rows.reduce((n,r)=>n+r.issues.length,0)+tasks.reduce((n,r)=>n+r.issues.length,0)};
      console.log(width,summary.components,'entries and',summary.scenes,'scenes,',summary.issues,'issues');
      await writeFile(resolve(folder,file+'.json'),JSON.stringify({testedAt:new Date().toISOString(),engine,
        browser:browser.version(),local,atlas:catalogIdentity.digest,summary,rows,tasks,errors},null,2)+'\n');
    }
    assert.deepEqual(errors,[]);
    assert(!rows.some(row=>row.issues.length)&&!tasks.some(t=>t.issues.length),'Review '+file+'.json');
  }finally{await browser.close();}
}finally{await server?.close();}
