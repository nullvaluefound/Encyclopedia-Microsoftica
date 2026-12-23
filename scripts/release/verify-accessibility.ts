import {strict as assert} from 'node:assert';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium,expect,type CDPSession,type Page} from '@playwright/test';
import {preview} from 'vite';
import {openAtlasPage} from './browser-entry.ts';
import {catalogIdentity,windowsCatalog} from '../../src/adapters/content/windows.ts';
import {staticContentManifest} from '../../src/adapters/content/static-content-manifest.ts';
import {createAtlas,atlasFor,type Atlas} from '../../src/domain/atlas.ts';

const args=process.argv.slice(2);
const local=args.includes('--local');
const names=args.filter(name=>name!=='--local');
const origin=local?'http://127.0.0.1:4173/':'http://127.0.0.1:4294/';
const dir=resolve('.tmp',local?'review-local':'review-preview');
await mkdir(dir,{recursive:true});
if(staticContentManifest.status!=='ready')throw Error('Compile the content first.');
const root=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);
const ids=[...root.directory.slices.keys()].filter(id=>!names.length||names.includes(id.slice(9)));
assert(ids.length&&(!names.length||ids.length===new Set(names).size),'Unknown topic');

const compact=(text:unknown)=>String(text).replace(/\s+/g,' ').trim();

// Compare Chromium's computed accessible names and roles with published text.
// Reading the DOM alone would also include content omitted by the browser.
async function inspect(page:Page,cdp:CDPSession,path:Atlas){
  const id=path.workflow.id;
  const [initial,active]=path.events;
  assert(initial&&active,'Two events required for the keyboard check in '+id);
  const url=origin+'#/explore/'+initial.componentId+'?workflow='+id+'&view=layer.overview&step=1';
  await page.goto(url,{waitUntil:'commit'});
  const top=page.locator('#top[data-topic-id="'+id+'"]');
  await top.waitFor();
  const outline=top.locator('.architecture').getByRole('button',{name:'Outline',exact:true});
  if(await outline.getAttribute('aria-pressed')!=='true')await outline.press('Enter');
  const work=top.locator('#workpad');
  await work.locator('[data-action=trace]').press('Enter');
  const text=work.getByRole('button',{name:'Text trace',exact:true});
  if(await text.getAttribute('aria-pressed')!=='true')await text.press('Enter');
  const trace=work.locator('.timeline.ordered');
  const selected=trace.locator('[aria-current=step]');
  await expect(selected).toHaveAttribute('data-event-id',initial.id);
  await selected.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(selected).toHaveAttribute('data-event-id',active.id);
  await expect(selected).toBeFocused();
  await expect(top.locator('.outline [data-node-id][data-trace=true]')).toHaveAttribute('data-node-id',active.componentId);

  const tree=(await cdp.send('Accessibility.getFullAXTree')).nodes;
  type Node=typeof tree[number];
  const index=new Map(tree.map(node=>[node.nodeId,node]));
  const label=(node:Node)=>compact(node.name?.value??'');
  const role=(node:Node)=>node.ignored?'':node.role?.value;
  const buttons=tree.filter(node=>role(node)==='button');
  assert(buttons.length&&buttons.every(node=>label(node).length),id+' unnamed button');
  function nestedButtons(node:Node):Node[]{
    if(role(node)==='button')return [node];
    return (node.childIds??[]).flatMap(key=>{
      const child=index.get(key);
      assert(child,'Missing child of '+node.nodeId);
      return nestedButtons(child);
    });
  }
  const lists=tree.filter(node=>role(node)==='list').map(node=>({label:label(node),items:nestedButtons(node)}));
  const components=lists.find(row=>row.items.length===path.nodes.length&&row.items[0]&&path.nodes[0]
    &&label(row.items[0]).startsWith(compact(path.nodes[0].title)+' · '))?.items;
  const edges=lists.find(row=>row.items.length&&row.items.every(button=>label(button).includes(' → ')))?.items;
  const events=lists.find(row=>row.label==='Reference trace')?.items;
  assert(components&&edges&&events,id+' expected component, relationship and event lists');
  assert.equal(components.length,path.nodes.length,id);
  assert.equal(edges.length,path.records.relationships.length,id);
  assert.equal(events.length,path.events.length,id);
  function includes(button:Node,value:string){
    assert(label(button).includes(compact(value)),id+' missing '+compact(value)+' in '+label(button));
  }
  for(const [position,node] of path.nodes.entries()){
    const button:Node|undefined=components[position];
    assert(button);
    includes(button,node.title);
    includes(button,node.epistemicLabel);
    assert.equal(label(button).includes(' · Active trace'),active.componentId===node.id,id+' active participant');
  }
  for(const [position,edge] of path.records.relationships.entries()){
    const button:Node|undefined=edges[position];
    assert(button);
    includes(button,path.node(edge.fromId).title+' → '+path.node(edge.toId).title+' · '+edge.label);
    includes(button,edge.condition);
    includes(button,edge.epistemicLabel);
    assert.equal(label(button).includes(' · Active trace'),active.relationshipId===edge.id,id+' active connection');
  }
  for(const [position,event] of path.events.entries()){
    const button:Node|undefined=events[position];
    assert(button);
    includes(button,(position+1)+' · '+event.title);
    includes(button,event.summary);
    includes(button,event.epistemicLabel);
    if(event.relationshipId)includes(button,path.edge(event.relationshipId).condition);
    if(position===1)assert(button.properties?.some(p=>p.name==='focused'&&p.value?.value===true),id+' accessibility focus');
  }
  const displayed=await page.evaluate(()=>matchMedia('(forced-colors:active)').matches
    &&matchMedia('(prefers-reduced-motion:reduce)').matches&&document.documentElement.scrollWidth<=innerWidth+1);
  assert(displayed,id+' display mode or overflow');
  return {id,nodes:components.length,edges:edges.length,events:events.length,buttons:buttons.length};
}

const errors:string[]=[];
const results:Awaited<ReturnType<typeof inspect>>[]=[];
const server=local?null:await preview({preview:{host:'127.0.0.1',port:4294,strictPort:true}});
try{
  const browser=await chromium.launch();
  try{
    // Periodically renew the document to keep the browser history bounded.
    for(let start=0;start<ids.length;start+=16){
      const page=await browser.newPage({viewport:{width:1366,height:768},forcedColors:'active',reducedMotion:'reduce'});
      try{
        const cdp=await page.context().newCDPSession(page);
        await cdp.send('Accessibility.enable');
        page.on('pageerror',error=>errors.push(error.message));
        page.on('request',request=>{
          if(!request.url().startsWith(origin)||request.method()!=='GET')errors.push('Unexpected request');
        });
        page.setDefaultTimeout(20000);
        await openAtlasPage(page,origin,catalogIdentity.digest);
        for(const id of ids.slice(start,start+16))results.push(await inspect(page,cdp,atlasFor(root,id)));
      }finally{await page.context().close();}
      console.log(results.length,'topics checked');
    }
    assert.deepEqual(errors,[]);
    const totals=Object.fromEntries((['nodes','edges','events','buttons'] as const)
      .map(field=>[field,results.reduce((n,row)=>n+row[field],0)]));
    const report={testedAt:new Date().toISOString(),digest:catalogIdentity.digest,engine:'chromium',
      browser:browser.version(),local,topics:results.length,totals,results,errors};
    const file=names.length?'accessibility-tree-focused.json':'accessibility-tree.json';
    await writeFile(resolve(dir,file),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify(totals));
  }finally{await browser.close();}
}finally{await server?.close();}
