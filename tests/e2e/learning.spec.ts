import { expect, test, type Page } from '@playwright/test';
import {openPublished,startAtlas} from './navigation';
import { readFile, readFileSync } from 'node:fs';
import { promisify } from 'node:util';
import type { ContentManifest } from '../../src/domain/content/schemas';
import type { Envelope } from '../../src/domain/learning';

const manifest: ContentManifest = JSON.parse(readFileSync(new URL('../../src/generated/content/file-open.manifest.json', import.meta.url),'utf8'));
const button = (page:Page, name:string) => page.getByRole('button',{name,exact:true});
async function backup(page:Page):Promise<Envelope> {
  const download = page.waitForEvent('download');
  await button(page,'Export JSON').click();
  const path = await (await download).path();
  return JSON.parse(await promisify(readFile)(path,'utf8')) as Envelope;
}
async function importFile(page:Page,json:string) {
  await page.locator('input[type=file]').setInputFiles({name:'transfer.json',mimeType:'application/json',buffer:Buffer.from(json)});
}

test('stale links do not prevent a note from saving in the last valid context',async({page})=>{
  await openPublished(page, '/#/explore/component.retired');
  await expect(page.getByRole('alert')).toContainText('Unavailable');
  const dossier = page.locator('.dossier');
  await dossier.getByRole('button',{name:'Add note'}).click();
  await dossier.locator('textarea').fill('Resume from a retired link');
  await expect(dossier).toContainText('Saved locally');
  await expect(page.getByRole('alert')).toContainText('Unavailable');
  await page.reload();
  await button(page,'Bookmarks').click();
  await expect(page.getByRole('dialog')).toContainText('Resume from a retired link');
});

test('lesson shows the active connection and returns through the map without losing progress',async({page})=>{
  await startAtlas(page,'file-open');
  await button(page,'Start the file-open path').click();
  await page.getByRole('radio').nth(manifest.records.learningSteps[0].check.answer).check();
  await button(page,'Check answer').click();
  await button(page,'Next lesson').click();
  await button(page,'Show trace step').click();
  await expect(page.locator('.handoff')).toBeVisible();
  await expect(page.locator('.handoff')).toContainText('Service boundary');
  await button(page,'View on map').click();
  await expect(page.locator('.layer-map [data-node-id][data-trace=true]')).toContainText('Service boundary');
  await page.getByRole('link',{name:'Learn'}).click();
  await expect(page.locator('.learning')).toContainText('25%');
  await expect(page.locator('.knowledge')).toContainText(manifest.records.learningSteps[1].check.prompt);
  await page.setViewportSize({width:390,height:844});
  await button(page,'Show trace step').press('Enter');
  await expect(page.locator('.handoff')).toBeInViewport();
  await button(page,'Lesson').click();
  await button(page,'Show on map').click();
  await expect(page.locator('#architecture-workspace')).toBeInViewport();
  await expect(page.locator('[data-view="outline"] [data-node-id][data-trace=true]')).toContainText('boundary');
});

test('four knowledge checks, retry, saved notes and progress survive a phone resume', async({page})=>{
  const network:string[]=[];
  page.on('request',(req)=>network.push(JSON.stringify([req.url(),req.postData(),req.headers()])));
  await startAtlas(page,'file-open');
  await button(page,'Start the file-open path').click();
  await expect(page.locator('.knowledge')).not.toContainText(manifest.records.learningSteps[0].check.rationale);
  await expect(page.locator('.learning')).toContainText('0 of 4 checks demonstrated');
  for(const [index, lesson] of manifest.records.learningSteps.entries()) {
    const check = page.locator('.knowledge');
    await expect(check).toContainText(lesson.check.prompt);
    await page.getByRole('radio').nth(lesson.check.answer).press('Space');
    await button(page,'Check answer').press('Enter');
    await expect(check).toContainText(lesson.check.rationale);
    await expect(page.locator('.learning')).toContainText(`${index+1} of 4 checks demonstrated`);
    if(index===0) {
      await button(page,'Retry').click();
      await page.getByRole('radio').nth((lesson.check.answer+1)%3).check();
      await button(page,'Check answer').click();
      await expect(check).toContainText('earlier correct answer still counts');
    }
    if(index<3) await button(page,'Next lesson').click();
  }
  await expect(page.locator('.learning')).toContainText('All four outcomes demonstrated');
  await page.locator('.learning').getByRole('button',{name:'Add note'}).click();
  const note = 'private-learner-note <svg onload=alert(1)>';
  await page.locator('.learning textarea').fill(note);
  await page.locator('.learning').getByRole('button',{name:'Bookmark',exact:true}).click();
  await expect(page.locator('.learning')).toContainText('Saved locally');
  await button(page,'Show trace step').click();
  await expect(page.locator('.trace .narration')).toContainText('Lower stack');
  await expect(page.locator('footer')).toContainText('Local only');
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  await expect(page.locator('.trace .narration')).toContainText('Lower stack');
  await button(page,'Lesson').click();
  await expect(page.locator('.learning')).toContainText('100%');
  await button(page,'Bookmarks').click();
  await expect(page.getByRole('dialog')).toContainText(note);
  expect(page.url()).not.toContain('private-learner-note');
  expect(network.join('')).not.toContain('private-learner-note');
});

test('an import validates before replacement, a canceled reset keeps data and a verified reset stays empty', async({page})=>{
  await startAtlas(page,'file-open');
  const dossier=page.locator('.dossier');
  await dossier.getByRole('button',{name:'Bookmark',exact:true}).click();
  await expect(dossier).toContainText('Saved locally');
  await button(page,'Learning state').click();
  const original=await backup(page);
  expect(original.study.artifacts['component.createfilew'].bookmark).toBe(true);
  expect(original).not.toHaveProperty('draft');
  const modal=page.getByRole('dialog');
  await importFile(page,'{');
  await expect(modal).toContainText('Import rejected');
  await importFile(page,JSON.stringify({...original,schemaVersion:99}));
  await expect(modal).toContainText('newer');
  await importFile(page,'x'.repeat(1024*1024+1));
  await expect(modal).toContainText('exceeds 1 MiB');
  expect((await backup(page)).study).toEqual(original.study);
  await button(page,'Reset learning state').click();
  await expect(button(page,'Cancel')).toBeFocused();
  await button(page,'Cancel').click();
  await expect(button(page,'Reset learning state')).toBeFocused();
  expect((await backup(page)).study).toEqual(original.study);
  await button(page,'Reset learning state').click();
  await button(page,'Confirm reset').click();
  await expect(modal).toContainText('deletion verified');
  expect((await backup(page)).study.artifacts).toEqual({});
  await importFile(page,JSON.stringify(original));
  await button(page,'Confirm import').click();
  await expect(modal).toContainText('Replacement verified');
  await expect(page.locator('input[type=file]')).toBeFocused();
  expect((await backup(page)).study).toEqual(original.study);
  await button(page,'Reset learning state').click();
  await button(page,'Confirm reset').click();
  await expect(modal).toContainText('deletion verified');
  await page.reload();
  await button(page,'Bookmarks').click();
  await expect(page.getByRole('dialog')).toContainText('Nothing saved yet');
});

test('importing the same language discards the former editor and its undo buffer', async ({page}) => {
  await startAtlas(page,'file-open');
  await page.locator('[data-action=simulation]').click();
  const editor = page.locator('.cm-content');
  await editor.focus();
  await page.keyboard.press('Control+Home');
  await page.keyboard.insertText('discardedDraft');
  await expect(editor).toContainText('discardedDraft');
  await button(page,'Learning state').click();
  const original = await backup(page);
  expect(JSON.stringify(original)).not.toContain('discardedDraft');
  await importFile(page,JSON.stringify(original));
  await button(page,'Confirm import').click();
  await expect(page.getByRole('dialog')).toContainText('Replacement verified');
  await page.keyboard.press('Escape');
  await expect(editor).toContainText('#include');
  await editor.press('Control+z');
  await expect(editor).not.toContainText('discardedDraft');
  await button(page,'Simulate file open').click();
  await expect(page.locator('.simulator [role=status]')).toContainText('opened-existing');
});

test('storage denial leaves memory editing, export and local reading available',async({page})=>{
  await page.addInitScript(()=>{Object.defineProperty(window,'indexedDB',{value:undefined});});
  await startAtlas(page,'file-open');
  await expect(page.locator('.alerts')).toContainText('Storage is unavailable');
  await page.locator('.dossier').getByRole('button',{name:'Bookmark',exact:true}).click();
  await expect(page.locator('.dossier')).toContainText('In this tab');
  await button(page,'Review local data').click();
  expect((await backup(page)).study.artifacts['component.createfilew'].bookmark).toBe(true);
});

test('another tab cannot overwrite the active draft or silently resurrect reset data', async({page,context})=>{
  await startAtlas(page,'file-open');
  await page.locator('[data-action=simulation]').click();
  await button(page,'Plain editor').click();
  await page.locator('.plain-editor').fill('draft-in-this-tab');
  await expect(page.locator('footer')).toContainText('Local only');
  const peer=await context.newPage();
  // The second tab opens the root and must resume the first tab's saved topic.
  await openPublished(peer,'/');
  await expect(peer.locator('#top')).toHaveAttribute('data-topic-id','workflow.file-open');
  await peer.locator('.dossier').getByRole('button',{name:'Bookmark',exact:true}).click();
  await expect(peer.locator('.dossier')).toContainText('Saved locally');
  await expect(page.locator('.alerts')).toContainText('Another tab');
  await expect(page.locator('.plain-editor')).toHaveValue('draft-in-this-tab');
  await button(page,'Review local data').click();
  await expect(button(page,'Reset learning state')).toBeDisabled();
  await button(page,'Reload saved version').click();
  await button(page,'Confirm reload').click();
  await expect(page.getByRole('dialog')).toContainText(/1 bookmark\b/);
  await peer.close();
});

test('failed transaction cannot replace the last durable state',async({page})=>{
  await startAtlas(page,'file-open');
  await page.locator('.dossier').getByRole('button',{name:'Bookmark',exact:true}).click();
  await expect(page.locator('.dossier')).toContainText('Saved locally');
  await button(page,'Learning state').click();
  const state=await backup(page);
  state.study.artifacts={};
  await importFile(page,JSON.stringify(state));
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(this:IDBObjectStore,...args:Parameters<IDBObjectStore['put']>){
      const request=put.apply(this,args);
      if(this.name==='records'&&args[1]==='study')this.transaction.abort();
      return request;
    };
  });
  await button(page,'Confirm import').click();
  await expect(page.getByRole('dialog')).toContainText('Replacement failed');
  await page.reload();
  await expect(page.locator('.dossier')).toContainText('Bookmarked');
});

for(const future of [false,true]){
  test(future?'newer persisted data stays read-only':'corrupt data is quarantined until a deliberate reset',async({page})=>{
    await startAtlas(page,'file-open');
    await page.locator('.dossier').waitFor();
    await page.evaluate((future)=>{
      return new Promise<void>((resolve,reject)=>{
        const request=indexedDB.open('microsoftica-learning');
        request.onsuccess=()=>{
          const db=request.result;
          const transaction=db.transaction('records','readwrite');
          transaction.objectStore('records').put({schemaVersion:future?9:1,invalid:'do not erase'},'study');
          transaction.oncomplete=()=>{db.close();resolve();};
          transaction.onabort=()=>reject(new Error('Fixture seed failed'));
        };
      });
    },future);
    await page.reload();
    await expect(page.locator('.alerts')).toContainText(future?'read-only':'isolated');
    await button(page,'Review local data').click();
    if(future) await expect(button(page,'Reset learning state')).toBeDisabled();
    else {
      await button(page,'Reset learning state').click();
      await button(page,'Confirm reset').click();
      await expect(page.getByRole('dialog')).toContainText('deletion verified');
      await page.reload();
      await expect(page.locator('.dossier')).toBeVisible();
      await expect(page.locator('.alerts')).toHaveCount(0);
    }
  });
}

test('a failed first answer keeps the next lesson locked, resume chooses the next unfinished one and reset clears progress',async({page})=>{
  await startAtlas(page,'file-open');
  const [first,second] = manifest.records.learningSteps;
  await button(page,'Start the file-open path').click();
  await page.getByRole('radio').nth((first.check.answer+1)%3).check();
  await button(page,'Check answer').click();
  await expect(page.locator('.knowledge')).toContainText('Try again');
  await expect(page.locator('.learning')).toContainText('0 of 4');
  await expect(button(page,'Next lesson')).toHaveCount(0);
  await page.locator('.roadmap button').nth(1).click();
  await expect(page.locator('.lesson')).toContainText('First complete the prerequisite');
  await expect(page.getByRole('radio')).toHaveCount(0);
  await button(page,'Resume file-open path').click();
  await expect(page.locator('.lesson')).toContainText(first.title);
  await button(page,'Retry').click();
  await page.getByRole('radio').nth(first.check.answer).check();
  await button(page,'Check answer').click();
  await expect(page.locator('.learning')).toContainText('1 of 4');
  await expect(page.locator('footer')).toContainText('Local only');
  await page.reload();
  await button(page,'Resume file-open path').click();
  await expect(page.locator('.knowledge')).toContainText(second.check.prompt);
  await button(page,'Learning state').click();
  await button(page,'Reset learning state').click();
  await button(page,'Confirm reset').click();
  await expect(page.getByRole('dialog')).toContainText('deletion verified');
  await page.keyboard.press('Escape');
  await expect(page.locator('.shell')).toHaveAttribute('data-topic-id','workflow.windows');
  await expect(page.locator('.progress')).toContainText('0 of ');
  await page.locator('[data-topic="workflow.file-open"]').click();
  await expect(button(page,'Start the file-open path')).toBeVisible();
  await button(page,'Start the file-open path').click();
  await expect(page.locator('.learning')).toContainText('0 of 4 checks demonstrated');
});

test('a former anchor can be kept or deliberately removed without clearing the rest of the study', async ({page})=>{
  await startAtlas(page,'file-open');
  await page.locator('.dossier').getByRole('button',{name:'Bookmark',exact:true}).click();
  await expect(page.locator('.dossier')).toContainText('Saved locally');
  await button(page,'Learning state').click();
  const original=await backup(page);
  original.study.artifacts['component.retired']={bookmark:true,note:'unlinked note',fallback:null};
  await importFile(page,JSON.stringify(original));
  await button(page,'Confirm import').click();
  await expect(page.getByRole('dialog')).toContainText('Replacement verified');
  await page.keyboard.press('Escape');
  await button(page,'Bookmarks').click();
  await button(page,'Remove former item').click();
  await expect(button(page,'Cancel')).toBeFocused();
  await button(page,'Cancel').click();
  await expect(page.getByRole('dialog')).toContainText('unlinked note');
  await button(page,'Remove former item').click();
  await button(page,'Confirm removal').click();
  await expect(page.getByRole('dialog')).not.toContainText('unlinked note');
  await expect(page.getByRole('dialog')).toContainText('CreateFileW');
  await expect(page.locator('footer')).toContainText('Local only');
  await page.reload();
  await button(page,'Bookmarks').click();
  await expect(page.getByRole('dialog')).not.toContainText('Former anchor unavailable');
});

test('a new local edit after a failed save asks for an export, then honors a checked backup',async({page})=>{
  await startAtlas(page,'file-open');
  const header=page.locator('button[aria-label="Learning state"]');
  const dossier=page.locator('.dossier');
  const modal=page.getByRole('dialog');
  const checkLeaving=()=>page.evaluate(()=>{
    const event=new Event('beforeunload',{cancelable:true});
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });
  await dossier.getByRole('button',{name:'Bookmark',exact:true}).click();
  await expect(dossier).toContainText('Saved locally');
  await expect(header).toHaveAttribute('data-changed','false');
  expect(await checkLeaving()).toBe(false);
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(this:IDBObjectStore,...args:Parameters<IDBObjectStore['put']>){
      const result=put.apply(this,args);
      if(args[1]==='study')this.transaction.abort();
      return result;
    };
  });
  await dossier.getByRole('button',{name:'Add note'}).click();
  await dossier.locator('textarea').fill('First unsaved note');
  await expect(header).toHaveAttribute('data-changed','true');
  await expect(dossier).toContainText('In this tab');
  await expect(page.locator('.alerts')).toContainText('Storage is unavailable');
  expect(await checkLeaving()).toBe(true);
  await header.click();
  await expect(modal).toContainText('Export before closing');
  const confirm=button(page,'I saved this backup');
  await expect(confirm).toHaveCount(0);
  expect((await backup(page)).study.artifacts['component.createfilew']).toMatchObject({note:'First unsaved note',bookmark:true});
  expect(await checkLeaving()).toBe(true);
  await confirm.click();
  await expect(header).toHaveAttribute('data-changed','false');
  expect(await checkLeaving()).toBe(false);
  await page.keyboard.press('Escape');
  await dossier.locator('textarea').fill('Updated note');
  await expect(header).toHaveAttribute('data-changed','true');
  expect(await checkLeaving()).toBe(true);
  await header.click();
  await expect(confirm).toHaveCount(0);
  expect((await backup(page)).study.artifacts['component.createfilew']?.note).toBe('Updated note');
});

test('story notes survive JSON transfer across sessions and preserve the exact destination without carrying the draft',async({page})=>{
  test.setTimeout(80000);
  await startAtlas(page);
  await button(page,'Plain editor').click();
  await page.locator('.plain-editor').fill('draft-excluded-crew');
  await button(page,'Windows stories').click();
  const dialog=page.getByRole('dialog');
  const query=dialog.getByRole('searchbox',{name:'Find a story'});
  await query.fill('GetExitCodeProcess');
  await query.press('Enter');
  const step=dialog.locator('.story-caption h3');
  await expect(step).toHaveText('Recognize unfinished work');
  await button(page,'Bookmark step').click();
  await dialog.getByRole('button',{name:'Add note',exact:true}).click();
  await dialog.getByRole('textbox',{name:/Private note/}).fill('Compare result and wait');
  await expect(dialog).toContainText('Saved locally');
  await page.keyboard.press('Escape');
  await button(page,'Learning state').click();
  const data=await backup(page);
  expect(JSON.stringify(data)).not.toContain('draft-excluded-crew');
  const records=Object.entries(data.study.artifacts);
  expect(records).toHaveLength(1);
  expect(records[0]?.[0]).toMatch(/^story\.[a-z-]+\.[a-z-]+\.[a-z0-9-]+$/);
  expect(records[0]?.[1]).toMatchObject({note:'Compare result and wait',bookmark:true});
  await button(page,'Reset learning state').click();
  await button(page,'Confirm reset').click();
  await expect(dialog).toContainText('deletion verified');
  await page.reload();
  await button(page,'Learning state').click();
  await importFile(page,JSON.stringify(data));
  await button(page,'Confirm import').click();
  await expect(dialog).toContainText('Replacement verified');
  await page.keyboard.press('Escape');
  await button(page,'Bookmarks').click();
  await expect(dialog).toContainText('Compare result and wait');
  await dialog.locator('.saved-title').click();
  await expect(step).toHaveText('Recognize unfinished work');
  await expect(dialog.locator('.story-branch')).toContainText('Has the helper finished?');
  await expect(dialog.locator('.story-program')).toContainText('GetExitCodeProcess');
});
