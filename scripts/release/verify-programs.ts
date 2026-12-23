import { strict as assert } from 'node:assert';
import {openAtlasPage} from './browser-entry.ts';
import { mkdir,writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium,firefox,webkit } from '@playwright/test';
import { preview } from 'vite';
import { windowsCatalog,catalogIdentity } from '../../src/adapters/content/windows.ts';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { createAtlas } from '../../src/domain/atlas.ts';
import { labLanguages,type Program } from '../../src/domain/content/catalog-schema.ts';
import { callIndex,callNeighborhood } from '../../src/application/call-index.ts';
import { watchPath } from '../../src/application/program-watch.ts';
import { listing,runProgram } from '../../src/domain/simulation/program.ts';

const args=process.argv.slice(2);
const engine=args.find(t=>t==='chromium'||t==='firefox'||t==='webkit')??'chromium';
const local=args.includes('--local');
const focus=args.filter(t=>t!==engine&&t!=='--local');
if(staticContentManifest.status!=='ready')throw Error('Compile the original pack first');
const root=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);
const catalog=root.directory.catalog;assert(catalog);
const selected=catalog.programs.filter(p=>!focus.length||focus.includes(p.id));
assert(selected.length&&(!focus.length||selected.length===new Set(focus).size),'Unknown program');
const sizes=[
  {width:320,height:640},{width:390,height:844},{width:768,height:1024},{width:851,height:670},
  {width:1040,height:720},{width:1200,height:720},{width:1366,height:768},{width:1680,height:945},
];
const folder=resolve('.tmp',local?'review-local':'review-preview');
await mkdir(folder,{recursive:true});
const port=4290;
const base='http://127.0.0.1:'+(local?4173:port)+'/';
const issues:string[]=[];
const counts={solutions:0,calls:0,links:0,watches:0,restores:0,translations:0,controls:0};

function expected(p:Program,language:typeof labLanguages[number]){
  const source=listing(p,language,p.solution);
  const run=runProgram(p,language,source,catalogIdentity.digest);
  assert(run.ok&&run.won&&!run.stopped);
  const {entries,atlas}=callIndex(root,p,run);
  const frames=entries.map(({call,node,frame})=>{
    assert(frame);
    const links=callNeighborhood(atlas,node.id).links.map(({edge,related})=>({
      label:edge.label,title:related.title,count:edge.sourceIds.length,
    }));
    assert(links.length);
    return {name:call.name,answer:frame.answer,note:frame.note,title:node.title,links};
  });
  const other=labLanguages[(labLanguages.indexOf(language)+1)%labLanguages.length];
  assert(other);
  return {id:p.id,language,source,other,translation:listing(p,other,p.solution),
    frames,fields:watchPath(p,run).fields};
}

const server=local?null:await preview({preview:{host:'127.0.0.1',port,strictPort:true}});
const browser=await ({chromium,firefox,webkit})[engine].launch();
try{
  for(const [number,language] of labLanguages.entries()){
    const context=await browser.newContext({reducedMotion:'reduce'});
    const page=await context.newPage();
    page.setDefaultTimeout(16000);
    page.on('pageerror',e=>issues.push(e.message.slice(0,180)));
    page.on('request',r=>{if(!r.url().startsWith(base))issues.push('Outside origin');});
    try{
      for(const [index,p] of selected.entries()){
        const task=expected(p,language);
        const viewport=sizes[(index+number*3)%sizes.length];assert(viewport);
        await page.setViewportSize(viewport);
        const url=base+'#/program/'+p.id+'.'+language;
        if(!index)await openAtlasPage(page,url,catalogIdentity.digest);
        else await page.evaluate(hash=>{location.hash=hash;},url.slice(base.length));
        await page.locator('[data-atlas-digest="'+catalogIdentity.digest+'"]').waitFor({state:'attached'});
        await page.waitForFunction(id=>
          document.querySelector<HTMLSelectElement>('.program-choice select')?.value===id&&
          !!document.querySelector('.program-code .editor')?.shadowRoot?.querySelector('.cm-content'),p.id);
        const result=await page.evaluate(async({task,index,total})=>{
          const out={solutions:0,calls:0,links:0,watches:0,restores:0,translations:0,controls:0};
          let step='start';
          function check(ok:unknown,what:string):asserts ok{
            if(!ok)throw Error(task.id+' '+task.language+' '+innerWidth+' '+step+' · '+what);
          }
          const all=(s:string)=>Array.from(document.querySelectorAll<HTMLElement>(s));
          const read=(s:string)=>{
            const e=document.querySelector<HTMLElement>(s);
            check(e,s);
            return e;
          };
          const text=(s:string)=>read(s).textContent;
          const choose=(s:string)=>read(s) as HTMLSelectElement;
          const flush=async()=>{await Promise.resolve();await Promise.resolve();};
          const until=async(test:()=>boolean,label:string)=>{
            const start=performance.now();
            while(!test()){
              await new Promise<void>(r=>requestAnimationFrame(()=>r()));
              check(performance.now()-start<8000,label);
            }
          };
          const click=async(s:string)=>{
            const button=read(s);
            check(!button.matches(':disabled,[aria-disabled=true]'),'disabled '+s);
            button.click();await flush();
          };
          const change=async(s:string,value:string)=>{
            const select=choose(s);
            select.value=value;
            select.dispatchEvent(new Event('change',{bubbles:true}));
            await flush();
            check(choose(s).value===value,'change '+s);
          };
          function layout(scope:string){
            for(const el of all(scope+', '+scope+' :is(button,summary,select)')){
              if(!el.getClientRects().length)continue;
              if(el.matches('button,summary,select')){
                const b=el.getBoundingClientRect();
                check(Math.min(b.width,b.height)>43.9,'target '+el.className+' '+el.textContent?.slice(0,36));
                out.controls++;
              }
              // WebKit may paint the end of a nowrap language tag inside
              // dialog padding. It is the scrollport that clips this grid.
              if(el.matches('.lab-debug')){
                const dialog=el.closest('dialog');
                check(dialog&&dialog.scrollWidth<=dialog.clientWidth+1,'debugger overflow');
                const heading=el.querySelector('h3');
                check(heading,'heading');
                const range=document.createRange();
                range.selectNodeContents(heading);
                const box=dialog.getBoundingClientRect();
                const left=box.left+dialog.clientLeft;
                for(const run of range.getClientRects()){
                  check(run.left>=left&&run.right<=left+dialog.clientWidth,'clipped language');
                }
              }else check(el.scrollWidth<=el.clientWidth+1,'crop '+el.className+' '+el.textContent?.slice(0,36));
            }
          }
          const language='[aria-label="Program language"]';
          const goal=(n:number)=>text('.program-choice b')===n+' / '+total+' goals met';
          const lines=()=>Array.from(read('.program-code .editor').shadowRoot?.querySelectorAll('.cm-line')??[],e=>e.textContent).join('\n');
          check(goal(index)&&choose(language).value===task.language,'prior progress or language');
          await click('.program-write button[title^="Simulate program"]');
          check(!document.querySelector('.program-feedback .positive')&&goal(index),'starter credit');
          await click('.program-notes details:last-child summary');
          check(text('.program-notes details:last-child pre')===task.source,'solution');
          await click('.program-notes details:last-child button');
          await until(()=>lines()===task.source,'load solution');
          await click('.program-write button[title^=Undo]');
          check(!read('.program-notes details:last-child button').matches(':disabled'),'undo');
          await click('.program-write button[title^=Redo]');
          await until(()=>lines()===task.source,'redo solution');
          check(all('.program-trace button').length===task.frames.length,'call count');
          step='debug';
          await click('.dbg-open');
          await until(()=>!!document.querySelector('.dbg-state tbody'),'debugger');
          function snapshot(at:number){
            const rows=all('.dbg-state tbody tr');
            check(rows.length===task.fields.length,'state count');
            task.fields.forEach((field,i)=>{
              const values=rows[i]?.querySelectorAll('td');
              const current=values?.[at?1:0];
              check(rows[i]?.querySelector('th button')?.textContent===field.name,'row '+i);
              check(current?.lastChild?.textContent===field.steps[at],'after '+field.name+' '+at);
              if(at)check(values?.[0]?.textContent===field.steps[at-1],'before '+field.name+' '+at);
              check(rows[i]?.dataset.changed===String(field.changes.includes(at)),'change '+i);
              out.watches++;
            });
            if(at)check(text('.dbg-outcome code')===task.frames[at-1]?.answer,'debug output '+at);
            else check(!document.querySelector('.dbg-outcome code'),'initial');
          }
          snapshot(0);
          for(let i=1;i<=task.frames.length;i++){
            await click('.dbg-keypad button.primary');
            snapshot(i);layout('.lab-debug');
          }
          for(let i=task.frames.length-1;i>=0;i--){
            await click('.dbg-keypad [aria-label="Step back"]');
            snapshot(i);
          }
          await click('dialog[open] > .bar button[aria-label=Close]');
          check(goal(index),'debugger credit');
          await click('.program-goal-tools button[aria-pressed=false]');
          await until(()=>!!document.querySelector('.call-map'),'call map');
          for(const [i,frame] of task.frames.entries()){
            step='line '+(i+1);
            await click('.program-run [aria-label="Next call"]');
            check(text('.program-feedback code')===frame.answer&&text('.program-feedback p')===frame.note,'output');
            check(text('.call-map-binding strong')===frame.title&&text('.call-map-binding code')===frame.name&&
              text('.call-map-binding span')===frame.answer,'node binding');
            check(all('.call-map-strip button')[i]?.getAttribute('aria-current')==='step','line');
            check(choose('.call-map-choice select').options.length===frame.links.length,'link count');
            for(const [j,link] of frame.links.entries()){
              await change('.call-map-choice select',String(j));
              check(text('.call-map-condition b')===link.label,'link '+j);
              check(all('.call-map-proof details:last-child a').length===link.count,'citations');
              await click('.call-map-detail button[aria-pressed]');
              check(text('.call-map-detail strong')===link.title,'other end '+j);
              layout('.call-map');
              await click('.call-map-detail button[aria-pressed]');
              check(text('.call-map-detail strong')===frame.title,'main end '+j);
              out.links++;
            }
            layout('.program-run');
            out.calls++;
          }
          step='translation';
          check(!!document.querySelector('.program-feedback .positive')&&goal(index+1),'missing goal');
          await change(language,task.other);
          await until(()=>lines()===task.translation,'translated text');
          check(text('.program-feedback code')===task.frames.at(-1)?.answer,'translated result');
          for(let i=task.frames.length-1;i>=0;i--){
            await click('.program-run [aria-label="Previous call"]');
            if(i)check(text('.program-feedback code')===task.frames[i-1]?.answer,'reverse '+i);
          }
          check(!document.querySelector('.program-feedback code'),'initial state');
          await change(language,task.language);
          await until(()=>lines()===task.source,'round trip');
          await click('.program-write button[title^="Simulate program"]');
          check(goal(index+1)&&!!document.querySelector('.program-feedback .positive'),'duplicate score');
          out.translations+=2;
          out.solutions++;
          return out;
        },{task,index,total:catalog.programs.length});
        for(const key of Object.keys(counts) as (keyof typeof counts)[])counts[key]+=result[key];
        if((index+1)%8===0||index+1===selected.length)console.log(engine,language,index+1,counts.calls,'calls',issues.length,'issues');
        if(issues.length)throw Error(issues[0]);
      }
      // Only credit is durable. Reopening the first lab must show a starter.
      const first=selected[0];assert(first);
      const reopened=await context.newPage();
      await openAtlasPage(reopened,base+'#/program/'+first.id+'.'+language,catalogIdentity.digest);
      await reopened.waitForFunction(({amount,starter})=>
        document.querySelector('.program-choice b')?.textContent?.startsWith(amount+' /')&&
        Array.from(document.querySelector('.program-code .editor')?.shadowRoot?.querySelectorAll('.cm-line')??[],x=>x.textContent).join('\n')===starter,
        {amount:selected.length,starter:listing(first,language,first.starter)},{timeout:16000});
      counts.restores++;
      await reopened.close();
    }finally{await context.close();}
  }
  assert.equal(counts.solutions,selected.length*labLanguages.length);
  assert.deepEqual(issues,[]);
  console.log(engine,JSON.stringify(counts));
}catch(error){
  issues.push(String(error).slice(0,400));
  throw error;
}finally{
  await browser.close();server?.httpServer.close();
  const name='programs-'+engine+(focus.length?'-focused':'')+'.json';
  await writeFile(resolve(folder,name),JSON.stringify({engine,local,focus,digest:catalogIdentity.digest,sizes,counts,issues},null,2)+'\n');
}
