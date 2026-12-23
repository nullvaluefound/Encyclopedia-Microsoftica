import {openAtlasPage} from './browser-entry.ts';
import { strict as assert } from 'node:assert';
import { mkdir,writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium,firefox,webkit,expect,type Page } from '@playwright/test';
import { preview } from 'vite';
import { windowsCatalog,catalogIdentity } from '../../src/adapters/content/windows.ts';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { createAtlas,atlasFor,type Atlas } from '../../src/domain/atlas.ts';

const engines={chromium,firefox,webkit};
const args=process.argv.slice(2);
const local=args.includes('--local');
const engine=args.find(k=>k in engines)??'chromium';
assert(Object.hasOwn(engines,engine));
const names=args.filter(k=>k!==engine&&k!=='--local');
if(staticContentManifest.status!=='ready')throw Error('Compile the original pack first');
const root=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);
const all=[...root.directory.slices.keys()].map(id=>atlasFor(root,id));
const topics=all.filter(a=>!names.length||names.includes(a.workflow.id.slice(9)));
assert(topics.length&&topics.length===(names.length?new Set(names).size:all.length),'Unknown topic key');
const sizes=[
  {width:1200,height:720,large:false},{width:1680,height:945,large:false},
  {width:1200,height:720,large:true},{width:1440,height:900,large:true},
] as const;
const folder=resolve('.tmp',local?'review-local':'review-preview');
const file='players-rendered-'+engine+(names.length?'-focused':'');
const origin=local?'http://127.0.0.1:4173/':'http://127.0.0.1:4291/';
const errors:string[]=[];
const rows:{width:number;height:number;large:boolean;topic:string;stops:number;controls:number;issues:string[]}[]=[];
await mkdir(folder,{recursive:true});
const server=local?null:await preview({preview:{host:'127.0.0.1',port:4291,strictPort:true}});

async function inspect(page:Page,path:Atlas){
  const topic=path.workflow.id;
  const expected=path.events.map(e=>({
    event:e.id,component:e.componentId,name:path.node(e.componentId).shortTitle,
    title:e.title,summary:e.summary,level:e.epistemicLabel,edge:e.relationshipId,
  }));
  const url=origin+'#/explore/'+topic+'?workflow='+topic+'&view=layer.overview&step=1';
  await page.goto(url,{waitUntil:'commit'});
  const shell=page.locator('#top[data-topic-id="'+topic+'"]');
  await shell.waitFor();
  if(await shell.getAttribute('data-map-full')!=='true'){
    await shell.getByRole('button',{name:'Focus on the map',exact:true}).click();
  }
  const panel=shell.locator('.map-player');
  await panel.waitFor();
  return panel.evaluate(async(player,events)=>{
    if(!(player instanceof HTMLElement))throw Error('Missing player');
    const issues=new Set<string>();
    const frame=()=>new Promise<void>(done=>requestAnimationFrame(()=>done()));
    const flush=async()=>{await Promise.resolve();await Promise.resolve();};
    const controls=Array.from(player.querySelectorAll<HTMLElement>('button,select'));
    const stops=Array.from(player.querySelectorAll<HTMLButtonElement>('[data-visit]'));
    const read=(query:string)=>player.querySelector<HTMLElement>(query);
    const architecture=document.querySelector<HTMLElement>('.architecture');
    const play=read('.primary');
    if(stops.length!==events.length||!architecture||!play)throw Error('Unexpected map contents');
    if(play.getAttribute('aria-disabled')!=='true')issues.add('Autoplay with reduced motion');
    await document.fonts.ready;
    await frame();
    await frame();
    const baseline=player.offsetHeight;
    const sizes=(part:HTMLElement)=>{
      if(!part.offsetWidth)return;
      const rect=part.getBoundingClientRect();
      const name=part.getAttribute('aria-label')||part.textContent?.trim().slice(0,26);
      if(part.matches('button,select')&&Math.min(rect.width,rect.height)<43.93)issues.add('Target '+name);
      if(rect.left<0||rect.right>innerWidth+1||rect.bottom>innerHeight+1)issues.add('Outside viewport '+name);
      if(part.scrollWidth>part.clientWidth+1||part.scrollHeight>part.clientHeight+1)issues.add('Overflow '+name);
    };
    for(const el of player.querySelectorAll<HTMLElement>('button,select,.mp-steps b,.mp-steps,.mp-toolbar'))sizes(el);
    for(const [i,item] of events.entries()){
      const stop=stops[i];
      if(!stop)throw Error('Missing step');
      stop.click();
      await flush();
      await frame();
      if(document.querySelector('.banner')?.textContent?.includes('Browser history is unavailable'))issues.add('History '+i);
      if(stop.dataset.visit!==item.event||stop.getAttribute('aria-current')!=='step'||
        !stop.title.includes(item.name)||!stop.title.includes(item.title))issues.add('Stop '+i);
      if(!read('.mp-info b')?.textContent?.includes(item.name)||
        read('.mp-info strong')?.textContent!==item.title||
        !read('.mp-info p')?.textContent?.includes(item.summary)||
        !read('.mp-info small')?.textContent?.includes(item.level))issues.add('Caption '+i);
      if(baseline!==player.offsetHeight)issues.add('Height '+baseline+' to '+player.offsetHeight+' at '+i);
      for(const s of player.querySelectorAll<HTMLElement>('.mp-info b,.mp-info p,.mp-info,.mp-info small'))sizes(s);
      const active=architecture.querySelectorAll<HTMLElement>('[data-node-id][aria-pressed=true][data-trace=true]');
      if(active.length!==1||active[0]?.dataset.nodeId!==item.component)issues.add('Component '+i);
      const edge=architecture.querySelector<HTMLElement>('[data-edge-id][data-trace=true]');
      if(edge?.dataset.edgeId!==(item.edge??undefined))issues.add('Link '+i);
      const node=active[0];
      if(node){
        const r=node.getBoundingClientRect();
        for(const box of [node.closest('.map-viewport,.layer-scroll'),architecture]){
          if(!box)continue;
          const c=box.getBoundingClientRect();
          if(r.top<c.top-1||r.bottom>c.bottom+1||r.left<c.left-1||r.right>c.right+1)issues.add('Offscreen '+i);
        }
      }
    }
    if(document.documentElement.scrollWidth>innerWidth)issues.add('Page overflow');
    return {issues:[...issues],stops:stops.length,controls:controls.length};
  },expected);
}

try{
  const browser=await engines[engine as keyof typeof engines].launch();
  try{
    for(const size of sizes){
      const {width,height,large}=size;
      // WebKit can deny history writes in a burst. Each new context gets
      // a fresh budget. Also wait through the paint that delivers ResizeObserver.
      const batches:Atlas[][]=[];
      let remaining=0;
      for(const path of topics){
        const cost=path.events.length+3;
        if(cost>remaining){batches.push([]);remaining=72;}
        batches.at(-1)?.push(path);
        remaining-=cost;
      }
      for(const batch of batches){
        const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
        page.setDefaultTimeout(12000);
        page.setDefaultNavigationTimeout(45_000);
        page.on('pageerror',e=>errors.push(e.message));
        page.on('request',r=>{if(!r.url().startsWith(origin)||r.method()!=='GET')errors.push('Unexpected request');});
        await openAtlasPage(page,origin,catalogIdentity.digest);
        if(large){
          await page.getByRole('button',{name:'Display settings',exact:true}).click();
          await page.getByLabel('Larger reading text').check();
          await page.keyboard.press('Escape');
        }
        await expect(page.locator('#top')).toHaveAttribute('data-large',String(large));
        for(const path of batch){
          const row=await inspect(page,path);
          rows.push({...size,topic:path.workflow.id,...row});
          if(row.issues.length&&rows.filter(r=>r.issues.length).length<=8){
            console.warn(width,large,path.workflow.id,row.issues.slice(0,5));
            await page.screenshot({path:resolve(folder,file+'-'+width+'-'+large+'-'+path.workflow.id+'.png')});
          }
        }
        await page.context().close();
        if(rows.length%100<batch.length)console.log(engine,rows.length,'maps',errors.length,'errors');
      }
      const summary={topics:topics.length,maps:rows.length,stops:rows.reduce((n,row)=>n+row.stops,0),
        controls:rows.reduce((n,row)=>n+row.controls,0),withIssues:rows.filter(row=>row.issues.length).length};
      console.log(engine,width,large,JSON.stringify(summary));
      await writeFile(resolve(folder,file+'.json'),JSON.stringify({testedAt:new Date().toISOString(),engine,
        browser:browser.version(),local,atlas:catalogIdentity.digest,summary,rows,errors},null,2)+'\n');
    }
    assert.deepEqual(errors,[]);
    assert.equal(rows.filter(r=>r.issues.length).length,0,'Review '+file+'.json');
    assert.equal(rows.reduce((n,r)=>n+r.stops,0),topics.reduce((n,t)=>n+t.events.length,0)*sizes.length);
  }finally{await browser.close();}
}finally{await server?.close();}
