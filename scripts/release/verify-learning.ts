import {strict as assert} from 'node:assert';
import {openAtlasPage} from './browser-entry.ts';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium,firefox,webkit,expect,type Page,type Browser} from '@playwright/test';
import {preview} from 'vite';
import {windowsCatalog,catalogIdentity} from '../../src/adapters/content/windows.ts';
import {staticContentManifest} from '../../src/adapters/content/static-content-manifest.ts';
import {createAtlas,atlasFor} from '../../src/domain/atlas.ts';
import {readImport,overall,byOutcome,type Attempt} from '../../src/domain/learning.ts';
import {portablePage} from './portable.ts';
import {hash} from './static-assets.ts';

const args=process.argv.slice(2);
const engine=args.find(k=>k==='firefox'||k==='webkit'||k==='chromium')??'chromium';
const local=args.includes('--local');
const quick=args.includes('--sample');
const port=4289;
const url='http://127.0.0.1:'+(local?4173:port)+'/';
const folder=resolve('.tmp',local?'review-local':'review-preview');
await mkdir(folder,{recursive:true});
if(staticContentManifest.status!=='ready')throw Error('Compile the original content first');
const root=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);
const catalog=root.directory.catalog;
assert(catalog);
const paths=catalog.curriculum.map(p=>({title:p.title,topics:p.topics.map(id=>{
  const topic='workflow.'+id;
  const lessons=atlasFor(root,topic).records.learningSteps.map(({id,title,check})=>({id,title,
    question:check.prompt,options:check.choices,answer:check.answer,rationale:check.rationale,outcome:check.outcome}));
  return {topic,lessons};
})}));
assert.equal(new Set(paths.flatMap(p=>p.topics.map(t=>t.topic))).size,root.directory.slices.size);
const selected=quick?paths.slice(0,2):paths;
const work=selected.flatMap(path=>path.topics);
const sizes=[[320,640],[390,844],[768,1024],[851,690],[1200,720],[1366,768],[1680,945]] as const;
const issues:string[]=[];
const counts={checks:0,prerequisites:0,tries:0,recoveries:0,controls:0,topics:0,paths:0,transfers:0};
const attempts:Record<string,Attempt>={};
const expected=work.reduce((n,t)=>n+t.lessons.length,0);
const {digest,version}=await portablePage();
const file=resolve('releases','Microsoftica-'+version+'-Portable-'+digest.slice(0,10)+'.html');
assert.equal(hash(await readFile(file)),digest);
const portable=pathToFileURL(file).href;
const state=(p:Page)=>p.getByRole('button',{name:'Learning state',exact:true});
const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true});
const study=(p:Page)=>p.locator('#learning-preview');
const check=(p:Page)=>p.locator('.knowledge');
const entry=(p:Page)=>p.locator('[data-atlas-digest="'+catalogIdentity.digest+'"]');
const label='learning-'+engine+(quick?'-sample':'');
function guard(page:Page){
  page.setDefaultTimeout(15000);
  page.on('pageerror',e=>issues.push(e.message.slice(0,100)));
  page.on('request',request=>{
    if(!request.url().startsWith(url)&&!request.url().startsWith(portable)&&!request.url().startsWith('blob:')){
      issues.push('Unexpected request');
    }
  });
}
async function saveReport(){
  await writeFile(resolve(folder,label+'.json'),JSON.stringify({engine,local,quick,digest:catalogIdentity.digest,
    version,expected,counts,sizes,issues},null,2)+'\n');
}
async function validate(page:Page){
  await state(page).click();
  const download=page.waitForEvent('download');
  await button(page,'Export JSON').click();
  const exported=await download;
  const data=await readFile(await exported.path(),'utf8');
  assert.equal(exported.suggestedFilename(),'microsoftica-learning.json');
  const parsed=readImport(root,data);
  assert(parsed.ok&&!parsed.migrated);
  const {study}=parsed.value;
  assert.deepEqual(study.attempts,attempts);
  const score=overall(root,study);
  assert.equal(score.mastered,work.length);
  assert.equal(score.done,expected);
  assert.equal(byOutcome(root,study).reduce((n,row)=>n+row.review.length,0),work.length);
  assert.equal(Object.keys(study.artifacts).length,0);
  if(!quick)assert.equal(score.percent,100);
  const confirm=button(page,'I saved this backup');
  if(await confirm.count())await confirm.click();
  await button(page,'Close').click();
  return data;
}
async function dashboard(page:Page){
  await page.setViewportSize({width:1366,height:768});
  await button(page,'Review path').press('Enter');
  const summary=page.locator('.path-progress');
  await expect(summary).toContainText(selected.length+' / '+paths.length+' paths complete');
  const choose=summary.locator('select[aria-label="Path to inspect"]');
  for(const path of selected){
    await choose.selectOption(path.title);
    const sum=path.topics.reduce((total,t)=>total+t.lessons.length,0);
    await expect(summary.locator('.pp-score strong')).toHaveText(sum+' / '+sum);
    await expect(summary.locator('ol[aria-label="Topics in this path"] > li')).toHaveCount(path.topics.length);
    if(!quick)await expect(summary).toContainText('Every path is complete');
  }
  await page.keyboard.press('Escape');
  await expect(summary).toHaveCount(0);
}
async function restoreIn(browser:Browser,data:string,target:string){
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  guard(page);
  try{
    if(target===portable)await page.goto(target,{waitUntil:'commit'});
    else await openAtlasPage(page,target,catalogIdentity.digest);
    await entry(page).waitFor({state:'attached'});
    await state(page).click();
    const dialog=page.getByRole('dialog');
    await dialog.locator('input[type=file]').setInputFiles({name:'practice.json',mimeType:'application/json',buffer:Buffer.from(data)});
    await expect(dialog).toContainText(expected+' attempted checks');
    await button(page,'Confirm import').click();
    await expect(dialog).toContainText(target===portable?'Updated the session in this tab only.':'Replacement verified.');
    await button(page,'Close').click();
    await dashboard(page);
    const restored=await validate(page);
    counts.transfers++;
    return restored;
  }finally{await page.context().close();}
}

const server=local?null:await preview({preview:{host:'127.0.0.1',port,strictPort:true}});
const browser=await ({chromium,webkit,firefox})[engine].launch();
try{
  const page=await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce'});
  guard(page);
  await openAtlasPage(page,url+'#/learn/'+work[0].topic,catalogIdentity.digest);
  await entry(page).waitFor({state:'attached'});
  for(const [i,{topic,lessons}] of work.entries()){
    const [width,height]=sizes[i%sizes.length];
    await page.setViewportSize({width,height});
    await page.waitForFunction(t=>document.querySelector('#top')?.getAttribute('data-topic-id')===t&&
      !!document.querySelector('.knowledge legend'),topic);
    const result=await page.evaluate(async({lessons,topic})=>{
      const outcome={checks:0,prerequisites:0,tries:0,recoveries:0,controls:0};
      const all=(s:string)=>Array.from(document.querySelectorAll<HTMLElement>('#learning-preview '+s));
      const one=(s:string)=>{
        const found=all(s)[0];
        if(!found)throw Error(topic+' · Missing '+s);
        return found;
      };
      const roadmap=()=>all('.roadmap button');
      const text=(s:string)=>one(s).textContent??'';
      function requireState(test:unknown,reason:string){
        if(!test)throw Error(topic+' · '+reason);
      }
      const flush=async()=>{await Promise.resolve();await Promise.resolve();};
      async function click(el:HTMLElement){
        requireState(!el.matches(':disabled'),'disabled '+el.textContent);
        el.click();
        await flush();
      }
      function layout(){
        const surface=document.querySelector<HTMLElement>('#learning-preview');
        requireState(surface&&surface.scrollWidth<=surface.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth,'surface overflow '+innerWidth);
        for(const el of all(':is(.roadmap button,.knowledge button,.knowledge label,.continue-path)')){
          const bounds=el.getBoundingClientRect();
          requireState(Math.min(bounds.width,bounds.height)>43.9,'small '+el.tagName+' '+el.textContent?.slice(0,36));
          requireState(el.scrollWidth<=el.clientWidth+1,'clipped '+el.textContent?.slice(0,36));
          outcome.controls++;
        }
      }
      function score(n:number){
        requireState(text('.bar strong')===Math.floor(n*100/lessons.length)+'%','score '+n);
        requireState(roadmap().filter(x=>x.querySelector('small')?.textContent?.includes('✓ Complete')).length===n,'badges '+n);
      }
      requireState(roadmap().length===lessons.length,'lesson count');
      score(0);
      for(const [index,lesson] of lessons.entries()){
        requireState(text('.lesson > h3')===lesson.title,'lesson '+index);
        const next=roadmap()[index+1];
        if(next){
          requireState(next.textContent?.includes('Prerequisite'),'locked badge');
          await click(next);
          requireState(!all('.knowledge').length&&text('.lesson').includes('First complete the prerequisite'),'skipped prerequisite');
          await click(roadmap()[index]);
          outcome.prerequisites++;
        }
        requireState(text('.knowledge legend')===lesson.question,'question');
        requireState(!text('.knowledge').includes(lesson.rationale),'early explanation');
        requireState(all('.knowledge label').every((label,i)=>label.textContent===lesson.options[i]),'choice mismatch');
        const wrong=(lesson.answer+1)%lesson.options.length;
        const retry=async()=>{
          const button=all('.knowledge button').find(e=>e.textContent==='Retry');
          if(!button)throw Error(topic+' · missing retry');
          await click(button);
        };
        const answer=async(choice:number)=>{
          const radios=all('.knowledge input');
          requireState(radios.length===lesson.options.length&&one('.knowledge button.primary').matches(':disabled'),'retry must be blank');
          await click(radios[choice]);
          await click(one('.knowledge button.primary'));
          const good=choice===lesson.answer;
          requireState(text('.knowledge [role=status] b')===(good?'Correct':'Try again')+' · '+lesson.options[choice],'feedback '+choice);
          requireState(text('.knowledge [role=status] p')===lesson.rationale,'rationale');
          requireState(text('.knowledge .actions').includes('Why this answer'),'explanation');
          outcome.tries++;
        };
        layout();
        await answer(wrong);
        score(index);
        await retry();
        await answer(lesson.answer);
        score(index+1);
        if(!index){
          await retry();
          await answer(wrong);
          requireState(text('.knowledge').includes('earlier correct answer still counts'),'credit lost');
          score(index+1);
          outcome.recoveries++;
        }
        outcome.checks++;
        layout();
        if(next){
          requireState(!roadmap()[index+1].textContent?.includes('Prerequisite'),'still locked');
          await click(one('.knowledge .actions .primary'));
        }
      }
      return outcome;
    },{topic,lessons});
    for(const [j,lesson] of lessons.entries()){
      attempts[lesson.id]={latest:j?lesson.answer:(lesson.answer+1)%lesson.options.length,count:j?2:3,
        demonstrated:true,outcome:lesson.outcome};
    }
    counts.checks+=result.checks;counts.prerequisites+=result.prerequisites;
    counts.tries+=result.tries;counts.recoveries+=result.recoveries;counts.controls+=result.controls;
    counts.topics++;
    if(selected.some(p=>p.topics.at(-1)?.topic===topic))counts.paths++;
    await expect(check(page).locator('.progress-save')).toHaveAttribute('data-saved','true',{timeout:15000});
    if(i+1<paths.reduce((n,p)=>n+p.topics.length,0)){
      const next=study(page).locator('.continue-path');
      await expect(next).toBeVisible();
      if(i+1<work.length)await next.press('Enter');
    }else await expect(study(page)).toContainText('You’ve completed every learning path.');
    if(i%24===0||i+1===work.length){
      console.log(engine,counts.topics,'topics',counts.checks,'checks',counts.prerequisites,'prerequisites',issues.length,'issues');
      await saveReport();
    }
  }
  assert.equal(counts.paths,selected.length);
  assert.equal(counts.checks,expected);
  assert.equal(counts.prerequisites,expected-work.length);
  assert.equal(counts.tries,2*expected+work.length);
  await page.reload({waitUntil:'commit'});
  await entry(page).waitFor({state:'attached'});
  await dashboard(page);
  const data=await validate(page);
  await page.context().close();
  const backup=await restoreIn(browser,data,portable);
  await restoreIn(browser,backup,url);
  assert.deepEqual(issues,[]);
  console.log(engine,JSON.stringify(counts));
}catch(error){
  issues.push(String(error).slice(0,350));throw error;
}finally{
  await browser.close();server?.httpServer.close();
  await saveReport();
}
