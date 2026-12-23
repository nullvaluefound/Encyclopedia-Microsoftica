import { strict as assert } from 'node:assert';
import {openAtlasPage} from './browser-entry.ts';
import { mkdir,writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium,firefox,webkit,expect,type Page } from '@playwright/test';
import { preview } from 'vite';
import { windowsCatalog,catalogIdentity } from '../../src/adapters/content/windows.ts';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { createAtlas,atlasFor,project,type Atlas } from '../../src/domain/atlas.ts';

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
const extra=new Set(['windows','file-open','network','directory','boot','power-events','console','services',
  'power','process-handles','remote-file','handle-identity','working-set','counter-query','command-arguments',
  'graphics','wsl-registration','network-category','ps-objects','dns','storage','virtual-disks','security','registry']);
const sizes=[[1200,690],[1366,768],[1680,945],[768,1024],[710,423],[320,640],[390,844]] as const;
type Row={topic:string;view:string;focus:string;width:number;height:number;nodes:number;links:number;issues:string[]};
const rows:Row[]=[];
const errors:string[]=[];
const origin=local?'http://127.0.0.1:4173/':'http://127.0.0.1:4297/';
const folder=resolve('.tmp',local?'review-local':'review-preview');
const file='maps-'+engine+(names.length?'-focused':'');
await mkdir(folder,{recursive:true});
const server=local?null:await preview({preview:{host:'127.0.0.1',port:4297,strictPort:true}});

async function inspect(page:Page,path:Atlas,width:number,height:number,projection:'sequence'|'layer'){
  const topic=path.workflow.id;
  // Exercise the end of long paths, including participants outside the teaching sequence.
  const focus=projection==='layer'?path.nodes.at(-1)?.id:path.events.at(-1)?.componentId;
  assert(focus);
  const expected=project(path,{projection,graphId:focus,expanded:false,filters:{},selectedId:focus,traceId:path.events[0].id});
  const view=width<=700&&!path.chapter?'outline':projection;
  const url=origin+'#/explore/'+focus+'?workflow='+topic+'&view='+projection+'.overview';
  await page.goto(url,{waitUntil:'commit'});
  const top=page.locator('#top[data-topic-id="'+topic+'"]');
  await top.waitFor();
  if(width<1200)await page.locator('.pane-switcher').getByRole('button',{name:'Map',exact:true}).click();
  const map=top.locator('.architecture [data-view="'+view+'"]');
  await map.locator('[data-node-id="'+focus+'"][aria-pressed=true]').waitFor();
  const data=await map.evaluate(async element=>{
    await document.fonts.ready;
    await new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
    const issues:string[]=[];
    const boxes=Array.from(element.querySelectorAll<HTMLElement>('[data-node-id]'));
    const links=Array.from(element.querySelectorAll<HTMLElement|SVGPathElement>('[data-edge-id]'));
    for(const node of [...boxes,...element.querySelectorAll<HTMLElement>('.stratum > div')]){
      const rect=node.getBoundingClientRect();
      const name=node.dataset.nodeId??node.innerText;
      if(!rect.width||!rect.height)issues.push(name+' absent');
      const parts=Array.from(node.querySelectorAll('strong,small,span')).filter(k=>k.getClientRects().length);
      const overflow=Math.max(0,...parts.map(k=>{
        const b=k.getBoundingClientRect();
        return Math.max(b.bottom-rect.bottom,rect.top-b.top,b.right-rect.right,rect.left-b.left);
      }));
      if(overflow>0.6||node.scrollWidth>node.clientWidth+1||node.scrollHeight>node.clientHeight+1){
        issues.push(name+' label '+[Math.ceil(overflow),node.scrollWidth-node.clientWidth,node.scrollHeight-node.clientHeight].join('/'));
      }
    }
    const frame=element.closest('.map-viewport,.layer-scroll');
    const selected=boxes.filter(node=>node.getAttribute('aria-pressed')==='true');
    if(selected.length!==1)issues.push('Selected nodes '+selected.length);
    if(frame&&selected.length){
      const r=selected[0].getBoundingClientRect(),f=frame.getBoundingClientRect();
      if(r.top<f.top-1||r.bottom>f.top+frame.clientHeight+1||r.left<f.left-1||r.right>f.left+frame.clientWidth+1)
        issues.push('Selected node outside map viewport');
    }
    for(const link of links){
      if(link instanceof SVGPathElement&&!(link.getTotalLength()>0))issues.push('Empty path '+link.dataset.edgeId);
    }
    if(document.documentElement.scrollWidth>innerWidth)issues.push('Document width '+document.documentElement.scrollWidth);
    return {issues,ids:boxes.map(node=>node.dataset.nodeId).sort(),
      links:links.map(e=>[e.dataset.edgeId,e.dataset.from,e.dataset.to].join(' ')).sort()};
  });
  const ids=expected.nodes.map(n=>n.id).sort(),edges=expected.edges.map(e=>[e.id,e.fromId,e.toId].join(' ')).sort();
  if(ids.join()!==data.ids.join())data.issues.push('Node list differs from catalog');
  if(edges.join()!==data.links.join())data.issues.push('Directed edge list differs from catalog');
  rows.push({topic,view,width,height,focus,nodes:data.ids.length,links:data.links.length,issues:data.issues});
  if(data.issues.length&&rows.filter(row=>row.issues.length).length<=6){
    console.warn(topic,view,width,data.issues.slice(0,3));
    await page.screenshot({path:resolve(folder,file+'-'+topic+'-'+view+'-'+width+'.png'),animations:'disabled'});
  }
}
try{
  const browser=await engines[engine as keyof typeof engines].launch();
  try{
    const page=await browser.newPage({reducedMotion:'reduce',viewport:{width:1366,height:768}});
    page.setDefaultTimeout(20_000);
    page.setDefaultNavigationTimeout(45_000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,180));});
    page.on('request',r=>{if(!r.url().startsWith(origin)||r.method()!=='GET')errors.push('Unexpected request');});
    await openAtlasPage(page,origin,catalogIdentity.digest);
    await expect(page.locator('[data-atlas-digest]')).toHaveAttribute('data-atlas-digest',catalogIdentity.digest);
    for(const [width,height]of sizes){
      await page.setViewportSize({width,height});
      for(const path of topics){
        if(!names.length&&width!==1200&&width!==1366&&!extra.has(path.workflow.id.slice(9)))continue;
        await inspect(page,path,width,height,'layer');
        if(path.hasSequence)await inspect(page,path,width,height,'sequence');
      }
      const withIssues=rows.filter(r=>r.issues.length>0).length;
      console.log(width,rows.length,'maps checked,',withIssues,'with issues');
      const summary={topics:new Set(rows.map(r=>r.topic)).size,maps:rows.length,withIssues,
        nodes:rows.reduce((n,r)=>n+r.nodes,0),links:rows.reduce((n,r)=>n+r.links,0)};
      await writeFile(resolve(folder,file+'.json'),JSON.stringify({testedAt:new Date().toISOString(),engine,
        browser:browser.version(),local,atlas:catalogIdentity.digest,summary,rows,errors},null,2)+'\n');
    }
    assert.deepEqual(errors,[]);
    assert.equal(rows.filter(r=>r.issues.length).length,0,'Review '+file+'.json');
  }finally{await browser.close();}
}finally{await server?.close();}
