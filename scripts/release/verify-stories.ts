import { strict as assert } from 'node:assert';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { preview } from 'vite';
import { windowsCatalog, catalogIdentity } from '../../src/adapters/content/windows.ts';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { createAtlas, atlasFor } from '../../src/domain/atlas.ts';
import { sceneProgram } from '../../src/domain/story-finder.ts';
import { storyEventId, type Branch } from '../../src/domain/stories.ts';

const manifest=staticContentManifest;
if(manifest.status!=='ready')throw new Error('Compile the file-open pack first');
const root=createAtlas(manifest.manifest,windowsCatalog,catalogIdentity.digest);
const local=process.argv.includes('--local');
const names=process.argv.slice(2).filter(arg=>arg!=='--local');
const atlas=root.directory.catalog;
if(!atlas)throw new Error('No catalog');
const stories=atlas.stories.filter(item=>!names.length||names.includes(item.id));
assert(stories.length&&names.every(id=>stories.some(item=>item.id===id)),'Unknown story ID');
const folder=resolve('.tmp',local?'review-local':'review-preview');
await mkdir(folder,{recursive:true});
const origin=local?'http://127.0.0.1:4173/':'http://127.0.0.1:4296/';
const server=local?null:await preview({preview:{host:'127.0.0.1',port:4296,strictPort:true}});
const errors:string[]=[];
const results:{story:string;topic:string;event:string;step:number;width:number;citations:number;preset?:string;operation?:string}[]=[];
try{
  const browser=await chromium.launch();
  try{
    for(const [position,story] of stories.entries()){
      const width=[1366,390,320,768][position%4]??1366;
      const page=await browser.newPage({viewport:{width,height:width===320?640:844},reducedMotion:'reduce'});
      page.setDefaultTimeout(10000);
      page.on('pageerror',error=>errors.push(error.message));
      page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,180));});
      page.on('request',r=>{if(!r.url().startsWith(origin)||r.method()!=='GET')errors.push('Unexpected request');});
      await page.goto(origin,{waitUntil:'commit'});
      await expect(page.locator('[data-atlas-digest]')).toHaveAttribute('data-atlas-digest',catalogIdentity.digest);
      const top=page.locator('#top');
      const open=()=>page.getByRole('button',{name:'Windows stories',exact:true}).click();
      const dialog=page.getByRole('dialog',{name:'Windows stories'});
      const tools=dialog.locator('.story-tools button');
      await open();
      await dialog.locator('[data-story="'+story.id+'"]').click();
      // Follow every destination through the learner controls. Each action
      // closes the dialog and must preserve the step when Stories reopens.
      async function follow(branch:Branch|null,idx:number){
        const step=branch===null?story.start[idx]:story.paths[branch].steps[idx];
        if(!step)throw Error('Unknown story scene');
        const at=branch===null?idx:story.start.length+idx;
        const id='workflow.'+step.topic;
        const path=atlasFor(root,id);
        const event=path.event(storyEventId(step));
        const index=path.events.indexOf(event);
        await dialog.locator('.story-stop').nth(at).click();
        const active=dialog.locator('.story-stop[aria-current="step"]');
        const checkPosition=async()=>{
          await expect(active).toContainText(step.label);
          await expect(dialog.locator('.story-caption h3')).toHaveText(step.label);
          if(branch!==null)await expect(dialog.locator('.story-branch')).toContainText(story.paths[branch].name);
          assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Horizontal overflow at '+event.id);
        };
        await checkPosition();
        const target=sceneProgram(root.directory,step);
        const related=dialog.locator('.story-program');
        if(target){
          await expect(related).toContainText(target.call.name);
          await related.click();
          const lab=page.getByRole('dialog',{name:'Multi-call labs'});
          await expect(lab.getByLabel('Multi-call lab',{exact:true})).toHaveValue(target.program.id);
          await expect(lab.getByLabel('Call palette')).toHaveValue(target.call.op);
          await expect(lab.locator('.program-palette')).toContainText(target.call.guidance);
          await page.keyboard.press('Escape');
          await expect(lab).toBeHidden();
          await open();await checkPosition();
        }else await expect(related).toHaveCount(0);
        await dialog.getByRole('button',{name:'Step evidence'}).click();
        const basis=dialog.locator('.story-basis');
        await expect(basis.locator('b')).toHaveText(event.title);
        await expect(basis.locator('p')).toHaveText(event.summary);
        await basis.locator('button').click();
        await expect(top).toHaveAttribute('data-topic-id',id);
        await expect(page.locator('#dossier-title')).toHaveText(event.title);
        await expect(page.getByRole('tab',{name:'Sources'})).toHaveAttribute('aria-selected','true');
        const links=page.locator('#dossier-tab .citation a');
        await expect(links).toHaveCount(event.sourceIds.length);
        assert.deepEqual(await links.evaluateAll(all=>all.map(a=>a.getAttribute('href'))),event.sourceIds.map(key=>{
          const item=path.get(key);
          if(item.kind!=='source')throw new Error('Source missing');
          return item.url;
        }));
        await open();await checkPosition();
        await tools.nth(0).click();
        await expect(top).toHaveAttribute('data-topic-id',id);
        await expect(page.locator('#architecture-workspace')).toBeVisible();
        await expect(page.locator('.meta .trace-position')).toContainText('Trace '+(index+1)+'/'+path.events.length);
        await open();await checkPosition();
        await tools.nth(1).click();
        await expect(top).toHaveAttribute('data-topic-id',id);
        await expect(page.locator('.narration h3')).toContainText(event.title);
        await expect(page.locator('.timeline [aria-current=step]')).toHaveAttribute('data-event-id',event.id);
        await open();await checkPosition();
        await tools.nth(2).click();
        await expect(page.locator('#article [aria-current=step]')).toHaveId('reading-step-'+index);
        await open();await checkPosition();
        await expect(tools.nth(3)).toContainText('Try '+path.call+(step.preset?' · '+step.preset:''));
        await tools.nth(3).click();
        if(await dialog.locator('.story-replace').count()){
          await dialog.getByRole('button',{name:'Replace with '+step.preset,exact:true}).click();
        }
        await expect(top).toHaveAttribute('data-topic-id',id);
        await expect(top).toHaveAttribute('data-pane','simulation');
        await expect(page.locator('#workpad .cm-content,#workpad .plain-editor').first()).toBeVisible();
        if(step.preset){
          await expect(page.locator('.lab-output .options [aria-pressed=true]')).toHaveText(step.preset);
          const picked=path.chapter?.lab.options.find(item=>item.label===step.preset);
          assert(picked,'Choice not found');
          await page.locator('.lab-actions .primary').click();
          await expect(page.locator('.lab-result')).toContainText(picked.output);
        }
        await open();await checkPosition();
        results.push({story:story.id,topic:id,event:event.id,step:at+1,width,citations:event.sourceIds.length,
          ...(step.operation?{operation:step.operation}:{}),...(step.preset?{preset:step.preset}:{})});
      }
      try{
        for(const [idx] of story.start.entries())await follow(null,idx);
        for(const branch of [0,1] as const){
          await dialog.locator('.story-options button').nth(branch).click();
          for(const [idx] of story.paths[branch].steps.entries())await follow(branch,idx);
        }
        console.log(story.id,width,results.length,'scenes checked so far');
      }catch(error){
        console.error('Destination failed after',results.length,'scenes in',story.id,page.url());
        await page.screenshot({path:resolve(folder,'story-issue.png'),animations:'disabled'}).catch(()=>{});
        throw error;
      }finally{
        await page.context().close();
      }
    }
    assert.deepEqual(errors,[]);
    const suffix=names.length?'-'+stories.map(item=>item.id).join('-'):'';
    const operations=results.filter(r=>r.operation).length;
    const summary={stories:stories.length,scenes:results.length,destinations:results.length*5+operations,operations,
      presets:results.filter(r=>r.preset).length,topics:new Set(results.map(r=>r.topic)).size};
    await writeFile(resolve(folder,'story-links'+suffix+'.json'),JSON.stringify({
      testedAt:new Date().toISOString(),browser:browser.version(),local,atlas:catalogIdentity.digest,summary,results,errors,
    },null,2)+'\n');
    console.log(summary);
  }finally{await browser.close();}
}finally{await server?.close();}
