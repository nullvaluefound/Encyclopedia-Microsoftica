import {strict as assert} from 'node:assert';
import {openAtlasPage} from './browser-entry.ts';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium,firefox,webkit} from '@playwright/test';
import {preview} from 'vite';
import {windowsCatalog,catalogIdentity} from '../../src/adapters/content/windows.ts';
import {staticContentManifest} from '../../src/adapters/content/static-content-manifest.ts';
import {createAtlas,atlasFor} from '../../src/domain/atlas.ts';
import {office,stations} from '../../src/domain/office.ts';
import {labLanguages} from '../../src/domain/content/catalog-schema.ts';
import {labPreset,start} from '../../src/application/workbench.ts';

const local=process.argv.includes('--local');
const engine=process.argv.find(s=>s==='chromium'||s==='firefox'||s==='webkit')??'chromium';
const port=4293;
const folder=resolve('.tmp',local?'review-local':'review-preview');
await mkdir(folder,{recursive:true});
if(staticContentManifest.status!=='ready')throw Error('Compile the content first');
const root=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);
const catalog=root.directory.catalog;
if(!catalog)throw Error('Missing catalog');
const initial=start(root);
const cases=catalog.infrastructure.map(row=>({
  id:row.id,title:row.title,question:row.question,contrast:row.contrast,
  paths:row.variants.map(path=>({
    label:path.label,answer:path.answer,
    steps:path.steps.map(step=>{
      const atlas=atlasFor(root,'workflow.'+step.topic);
      const node=atlas.node('component.'+step.component);
      const option=atlas.chapter?.lab.options.find(o=>o.label===step.preset);
      assert(option);
      return {heading:step.heading,body:step.body,machine:step.host,role:office[step.host].role,
        name:node.title,responsibility:node.responsibility,call:atlas.call,label:step.preset,output:option.output,
        examples:labLanguages.map(language=>[language,labPreset(atlas,initial,step.preset,language)?.text??''] as const),
        sources:step.sources.map(k=>catalog.sources[k]?.path)};
    }),
  })),
}));
const server=local?null:await preview({preview:{host:'127.0.0.1',port,strictPort:true}});
const browser=await ({chromium,firefox,webkit})[engine].launch();
const issues:string[]=[];
const rows:{width:number;height:number;visits:number;previews:number;comparisons:number;controls:number}[]=[];
try{
  const page=await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce'});
  page.on('pageerror',error=>issues.push(error.message.slice(0,190)));
  await openAtlasPage(page,'http://127.0.0.1:'+(local?4173:port)+'/',catalogIdentity.digest);
  await page.locator('[data-atlas-digest="'+catalogIdentity.digest+'"]').waitFor();
  await page.getByRole('button',{name:'Windows system view',exact:true}).first().click();
  await page.locator('dialog[open] .pc-office').click();
  await page.locator('.office-floor').waitFor();
  const sizes=[[320,640],[390,844],[768,1024],[915,680],[1080,720],[1200,720],[1366,768],[1680,945]] as const;
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height});
    const response=await page.evaluate(async({cases,stations,width})=>{
      const dialog=document.querySelector<HTMLDialogElement>('dialog[open]');
      if(!dialog)throw Error('Missing office view');
      const errors=new Set<string>();
      const counts={visits:0,previews:0,comparisons:0,controls:0};
      let context='';
      function issue(label:string){
        if(errors.size<50)errors.add(width+' '+context+' '+label);
      }
      const read=(selector:string)=>{
        const el=document.querySelector<HTMLElement>('.office '+selector);
        if(!el)throw Error(context+' '+selector);
        return el;
      };
      const equals=(selector:string,text:string)=>{
        if(read(selector).textContent?.trim()!==text.trim())issue(selector+' mismatch');
      };
      const flush=async()=>{await Promise.resolve();await Promise.resolve();};
      async function pick(selector:string,value:string){
        const element=read(selector) as HTMLSelectElement;
        element.value=value;element.dispatchEvent(new Event('change',{bubbles:true}));
        await flush();
      }
      async function press(selector:string){read(selector).click();await flush();}
      const layout=()=>{
        if(dialog.scrollWidth-dialog.clientWidth>1)issue('modal overflow');
        for(const el of dialog.querySelectorAll<HTMLElement>('button,select,a,summary,pre')){
          if(!el.getClientRects().length)continue;
          const rect=el.getBoundingClientRect();
          if(!rect.width||!rect.height)continue;
          if(!el.matches('pre')&&Math.min(rect.width,rect.height)<43.94)issue('size '+(el.textContent??'').slice(0,36));
          if(el.scrollWidth-el.clientWidth>1)issue('crop '+(el.textContent??'').slice(0,36));
          counts.controls++;
        }
      };
      await new Promise(resolve=>requestAnimationFrame(resolve));
      for(const item of cases){
        context=item.id;
        await pick('.o-topbar select',item.id);
        equals('.o-question h3',item.question);
        await press('.o-compare');
        const list=read('.o-comparison');
        if(!list.textContent?.includes(item.contrast))issue('conclusion');
        layout();
        counts.comparisons++;
        for(const [v,path] of item.paths.entries()){
          if(!list.textContent?.includes(path.answer))issue('comparison answer');
          await press('.o-question fieldset button:nth-child('+(v+1)+')');
          for(const [i,s] of path.steps.entries()){
            context=item.id+' '+v+' '+i;
            await press('.o-panel nav button:nth-child('+(i+1)+')');
            equals('.o-read h4',s.heading);equals('.o-read p',s.body);
            equals('.o-node button span',s.name);equals('.o-node p',s.responsibility);
            if(read('.office-floor [aria-pressed=true]').dataset.station!==s.machine||!read('.o-strip').textContent?.includes(s.role))issue('location');
            if(i===path.steps.length-1)equals('.o-read b',path.answer);
            if(!read('.o-read small').textContent?.includes(path.label))issue('wrong branch');
            if(document.querySelectorAll('.office-floor button').length!==stations.length)issue('station count');
            const refs=Array.from(read('.o-refs').querySelectorAll('a')).map(a=>a.href);
            if(refs.length!==s.sources.length||!s.sources.every(path=>refs.includes('https://learn.microsoft.com/en-us/'+path)))issue('references');
            await press('.o-inspect summary');
            layout();
            counts.visits++;
            await press('.o-mode button:last-child');
            for(const [language,source] of s.examples){
              await pick('.o-snippet select',language);
              if(!source)issue('empty preset');
              equals('.o-snippet pre',source);equals('.o-snippet strong',s.output);equals('.o-api code',s.call);
              if(!read('.o-snippet small').textContent?.includes(s.label))issue('label');
              layout();
              counts.previews++;
            }
            await press('.o-mode button:first-child');
          }
        }
        await new Promise(resolve=>requestAnimationFrame(resolve));
      }
      return {counts,issues:[...errors]};
    },{cases,stations,width});
    rows.push({width,height,...response.counts});issues.push(...response.issues);
    console.log(engine,width,JSON.stringify(response.counts),response.issues.length,response.issues.slice(0,3));
  }
}finally{
  await browser.close();server?.httpServer.close();
}
await writeFile(resolve(folder,'office-'+engine+'.json'),JSON.stringify({engine,digest:catalogIdentity.digest,local,rows,issues},null,2)+'\n');
assert.deepEqual(issues,[]);
