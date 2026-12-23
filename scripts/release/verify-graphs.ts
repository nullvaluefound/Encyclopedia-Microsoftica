import { strict as assert } from 'node:assert';
import { mkdir,writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium,firefox,webkit,expect,type Page } from '@playwright/test';
import { preview } from 'vite';
import { openAtlasPage } from './browser-entry.ts';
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
const sizes=[[1200,690],[320,640],[1366,768],[710,423],[390,844]] as const;
type Row={topic:string;view:string;focus:string;width:number;height:number;nodes:number;links:number;issues:string[]};
const rows:Row[]=[];
const errors:string[]=[];
const origin=local?'http://127.0.0.1:4173/':'http://127.0.0.1:4298/';
const folder=resolve('.tmp',local?'review-local':'review-preview');
const file='graphs-'+engine+(names.length?'-focused':'');
await mkdir(folder,{recursive:true});
const server=local?null:await preview({preview:{host:'127.0.0.1',port:4298,strictPort:true}});

// Check each topic and center, including branches which never participate
// in the lesson. Read the displayed names and SVG endpoints in the actual
// browser, independently of the catalog and the domain layout tests.
async function inspectConnections(page:Page,path:Atlas,width:number,height:number,view:'matrix'|'graph',focus:string){
  const topic=path.workflow.id;
  const traceId=path.events[0].id;
  const expected=project(path,{projection:view,graphId:focus,expanded:true,filters:{},selectedId:focus,traceId});
  const url=origin+'#/explore/'+focus+'?workflow='+topic+'&view='+view+'.overview';
  await page.goto(url,{waitUntil:'commit'});
  const top=page.locator('#top[data-topic-id="'+topic+'"]');
  const map=top.locator('.architecture [data-view="'+view+'"]');
  const selected=map.locator('[data-node-id="'+focus+'"][aria-pressed=true]');
  if(width<1200){
    await expect(top.locator('.dossier h2')).toHaveText(path.node(focus).title);
    await page.locator('.pane-switcher').getByRole('button',{name:'Map',exact:true}).click();
  }
  await selected.waitFor();
  const result=await map.evaluate(async element=>{
    await document.fonts.ready;
    const tick=()=>new Promise<void>(done=>requestAnimationFrame(()=>done()));
    await tick();await tick();
    const issues:string[]=[];
    const nodes=Array.from(element.querySelectorAll<HTMLButtonElement>('[data-node-id]'));
    const edges=Array.from(element.querySelectorAll<HTMLButtonElement>('[data-edge-id]'));
    const matrix=element.querySelector('.matrix-scroll');
    const desktop=element.querySelector('.graph-scroll');
    const panel=matrix??desktop;
    const spacer=matrix?.querySelector('thead')?.getBoundingClientRect();
    const labels=nodes.map(n=>{
      const label=n.querySelector('b,strong,span:last-child');
      return n.dataset.nodeId+' '+(label?.textContent??'').trim();
    });
    for(const el of [...nodes,...edges]){
      const id=el.dataset.nodeId??el.dataset.edgeId;
      const rect=el.getBoundingClientRect();
      if(rect.width<43.9||rect.height<43.9)issues.push(id+' target '+Math.floor(rect.width)+'x'+Math.floor(rect.height));
      if(el.scrollHeight>el.clientHeight+1||el.scrollWidth>el.clientWidth+1)issues.push(id+' text overflow');
      for(const child of el.querySelectorAll('b,strong,small,span')){
        const box=child.getBoundingClientRect();
        const spill=Math.max(rect.left-box.left,rect.top-box.top,box.right-rect.right,box.bottom-rect.bottom);
        if(spill>1)issues.push(id+' label spills by '+Math.ceil(spill));
      }
      if(panel&&el.getAttribute('aria-pressed')==='true'){
        const frame=panel.getBoundingClientRect();
        if(rect.top<(spacer?.bottom??frame.top)-1||rect.bottom>frame.top+panel.clientHeight+1||
          rect.left<frame.left-1||rect.right>frame.left+panel.clientWidth+1)issues.push(id+' outside its pane');
        if(desktop){
          const hit=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);
          if(!el.contains(hit))issues.push(id+' obscured center');
        }
      }
    }
    if(desktop){
      const buttons=[...nodes,...edges];
      for(const [i,button]of buttons.entries()){
        const rect=button.getBoundingClientRect();
        for(const other of buttons.slice(i+1)){
          const box=other.getBoundingClientRect();
          if(rect.left<box.right-0.5&&rect.right>box.left+0.5&&rect.top<box.bottom-0.5&&rect.bottom>box.top+0.5){
            issues.push([button,other].map(b=>b.dataset.edgeId??b.dataset.nodeId).join(' overlaps '));
          }
        }
      }
      const paths=Array.from(desktop.querySelectorAll<SVGPathElement>('path.connector'));
      if(paths.length!==edges.length)issues.push(paths.length+' paths for '+edges.length+' links');
      for(const line of paths){
        const id=line.closest('.react-flow__edge')?.getAttribute('data-id');
        const edge=edges.find(el=>el.dataset.edgeId===id);
        const transform=line.getScreenCTM();
        if(!edge||!transform||!(line.getTotalLength()>0)){issues.push('Missing path for '+id);continue;}
        for(const end of ['from','to'] as const){
          const box=nodes.find(n=>n.dataset.nodeId===edge.dataset[end])?.getBoundingClientRect();
          const point=line.getPointAtLength(end==='from'?0:line.getTotalLength()).matrixTransform(transform);
          if(!box||Math.min(Math.abs(point.x-box.left),Math.abs(point.x-box.right))>1.5||
            Math.abs(point.y-box.y-box.height/2)>1.5)issues.push(id+' detached at '+end);
        }
      }
    }
    if(matrix){
      const columns=matrix.querySelectorAll('thead button');
      if(columns.length!==nodes.length)issues.push('Wrong column count');
      if(!spacer||spacer.height<43.9)issues.push('Missing column header');
      const pinned=matrix.querySelector('thead th')?.getBoundingClientRect();
      if(!pinned||matrix.clientWidth-pinned.width<88)issues.push('Too little room beside row labels');
      const ids=nodes.map(n=>n.dataset.nodeId);
      for(const edge of edges){
        const {x,y,from,to,edgeId}=edge.dataset;
        if(ids[Number(x)]!==to||ids[Number(y)]!==from)issues.push(edgeId+' wrong matrix coordinates');
      }
    }
    if(document.documentElement.scrollWidth>innerWidth)issues.push('Page overflow');
    if(document.querySelector('.alerts .banner'))issues.push('Storage or history alert');
    return {issues,labels:labels.sort(),edges:edges.map(e=>[e.dataset.edgeId,e.dataset.from,e.dataset.to].join(' ')).sort()};
  });
  const labels=expected.nodes.map(n=>n.id+' '+n.shortTitle).sort();
  const edges=expected.edges.map(e=>[e.id,e.fromId,e.toId].join(' ')).sort();
  if(JSON.stringify(labels)!==JSON.stringify(result.labels))result.issues.push('Wrong node labels');
  if(JSON.stringify(edges)!==JSON.stringify(result.edges))result.issues.push('Wrong directed links');
  rows.push({topic,view,width,height,focus,nodes:result.labels.length,links:result.edges.length,issues:result.issues});
  if(result.issues.length&&rows.filter(r=>r.issues.length).length<=5){
    console.warn(topic,focus,view,width,result.issues.slice(0,3));
    await page.screenshot({path:resolve(folder,[file,topic,focus,view,width].join('-')+'.png'),animations:'disabled'});
  }
}
try{
  const browser=await engines[engine as keyof typeof engines].launch();
  try{
    for(const [width,height] of sizes){
      const work=topics.filter(p=>names.length||width===1200||width===320||extra.has(p.workflow.id.slice(9)));
      let checked=0;
      // Each compact map uses two history writes, one to follow the
      // address and one to open the Map pane. Bound the number of real
      // interactions in a document, even across viewport changes.
      for(let first=0;first<work.length;){
        const page=await browser.newPage({reducedMotion:'reduce',viewport:{width,height}});
        page.setDefaultTimeout(20_000);
        page.setDefaultNavigationTimeout(45_000);
        page.on('pageerror',e=>errors.push(e.message));
        page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,180));});
        page.on('request',r=>{if(!r.url().startsWith(origin)||r.method()!=='GET')errors.push('Unexpected request');});
        try{
          await openAtlasPage(page,origin,catalogIdentity.digest);
          let remaining=80;
          while(first<work.length){
            const path=work[first];
            const cost=(path.nodes.length+1)*(width<1200?2:1);
            assert(cost<=80,'Split oversized topic batches');
            if(cost>remaining)break;
            remaining-=cost;
            first++;
            for(const node of path.nodes){
              await inspectConnections(page,path,width,height,'graph',node.id);
            }
            const last=path.nodes.at(-1);
            assert(last);
            await inspectConnections(page,path,width,height,'matrix',last.id);
            if(++checked%20===0)console.log(width,checked,'topics',rows.length,'views',rows.filter(r=>r.issues.length).length,'with issues');
          }
        }finally{await page.context().close();}
      }
      const withIssues=rows.filter(r=>r.issues.length>0).length;
      console.log(width,rows.length,'views checked,',withIssues,'with issues');
      const summary={topics:new Set(rows.map(r=>r.topic)).size,maps:rows.length,withIssues,
        nodes:rows.reduce((n,r)=>n+r.nodes,0),links:rows.reduce((n,r)=>n+r.links,0)};
      await writeFile(resolve(folder,file+'.json'),JSON.stringify({testedAt:new Date().toISOString(),engine,
        browser:browser.version(),local,atlas:catalogIdentity.digest,summary,rows,errors},null,2)+'\n');
    }
    assert.deepEqual(errors,[]);
    assert.equal(rows.filter(r=>r.issues.length).length,0,'Review '+file+'.json');
  }finally{await browser.close();}
}finally{await server?.close();}
