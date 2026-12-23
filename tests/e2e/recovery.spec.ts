import { expect, test, type Page } from '@playwright/test';
import {startAtlas} from './navigation';

const button = (page: Page, name:string) => page.getByRole('button', { name, exact:true });
const modal = (page: Page) => page.getByRole('dialog');
const bookmark = (page:Page) => page.locator('.dossier').getByRole('button',{name:'Bookmark',exact:true});

async function store(page:Page, key:string, value?:unknown) {
  return page.evaluate(({key,value}) => new Promise<unknown>((resolve, reject) => {
    const open = indexedDB.open('microsoftica-learning');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('records',value === undefined ? 'readonly' : 'readwrite');
      const records = tx.objectStore('records');
      const request = value === undefined ? records.get(key) : records.put(value,key);
      tx.oncomplete = () => { db.close(); resolve(request.result); };
      tx.onabort = () => reject(tx.error);
    };
  }), {key,value});
}

// Keep a real write transaction alive until this test explicitly releases it.
// A second connection must wait for it, independent of the order of timers.
async function occupyStorage(page:Page) {
  await page.evaluate(() => new Promise<void>((resolve,reject) => {
    const open = indexedDB.open('microsoftica-learning');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('records','readwrite');
      let held = true;
      const until = performance.now()+18_000;
      addEventListener('releaseFixture', () => { held = false; }, {once:true});
      const cycle = () => {
        if (held && performance.now() < until) tx.objectStore('records').get('revision').onsuccess = cycle;
        resolve();
      };
      tx.oncomplete = () => db.close();
      cycle();
    };
  }));
}
// Use a new tab and wait for the actual database/UI effects below. When a
// new app document immediately replaces its hash, Firefox can have the
// whole app rendered while goto is still waiting for its commit event.
async function startPeer(peer:Page,from:Page,path:string){
  const location=new URL(path,from.url()).href;
  await peer.evaluate(url=>window.location.assign(url),location);
}
const releaseStorage = (page:Page) => page.evaluate(() => dispatchEvent(new Event('releaseFixture')));

test('a blocked startup falls back to memory and never mutates durable data when the late open resumes', async ({page,context}) => {
  await startAtlas(page,'file-open');
  await page.locator('.dossier').waitFor();
  const original = {schemaVersion:1, description:'Leave intact until a subsequent deliberate load'};
  await store(page,'study',original);
  await occupyStorage(page);
  const peer = await context.newPage();
  try {
    await startPeer(peer,page,'/');
    await expect(peer.locator('.alerts')).toContainText('Storage is unavailable',{timeout:10_000});
    await bookmark(peer).click();
    await expect(peer.locator('.dossier')).toContainText('In this tab');
  } finally { await releaseStorage(page); }
  expect(await store(page,'study')).toEqual(original);
  expect(await store(page,'quarantine')).toBeUndefined();
  await expect(peer.locator('.dossier')).toContainText('Bookmarked');
});

test('a slow but available store keeps its saved state when a startup lock clears',async({page,context})=>{
  await startAtlas(page,'file-open');
  await bookmark(page).click();
  await expect(page.locator('.dossier')).toContainText('Saved locally');
  await occupyStorage(page);
  const peer=await context.newPage();
  // Start timing at the database open. This fixture holds the write lock
  // long enough to distinguish a slow profile from a permanently stuck one.
  await peer.addInitScript(()=>{
    const open=IDBFactory.prototype.open;
    IDBFactory.prototype.open=function(this:IDBFactory,...args:Parameters<IDBFactory['open']>){
      document.documentElement.dataset.openingAt=String(performance.now());
      return open.apply(this,args);
    };
  });
  try{
    // Wait for an actual database open. The app can replace the opening
    // hash during startup, before the driver receives a load event.
    await startPeer(peer,page,'/#/file-open');
    await peer.waitForFunction(()=>{
      const at=document.documentElement.dataset.openingAt;
      return !!at&&performance.now()-Number(at)>=3200;
    },undefined,{polling:40,timeout:12_000});
  }finally{await releaseStorage(page);}
  await expect(peer.locator('.dossier')).toContainText('Bookmarked');
  await expect(peer.locator('.alerts').filter({hasText:'Storage is unavailable'})).toHaveCount(0);
  await peer.locator('.dossier').getByRole('button',{name:'Add note'}).click();
  await peer.locator('.dossier textarea').fill('Back from a slow open');
  await expect(peer.locator('.dossier')).toContainText('Saved locally');
  await peer.reload();
  await peer.locator('.dossier').getByRole('button',{name:'Edit note'}).click();
  await expect(peer.locator('.dossier textarea')).toHaveValue('Back from a slow open');
});

test('a confirmed replacement locks dismissal and navigation until its transaction finishes',async ({page})=>{
  await startAtlas(page,'file-open');
  await bookmark(page).click();
  await expect(page.locator('.dossier')).toContainText('Saved locally');
  await button(page,'Learning state').click();
  await button(page,'Reset learning state').click();
  await occupyStorage(page);
  try {
    await button(page,'Confirm reset').click();
    await expect(button(page,'Close')).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(modal(page)).toBeVisible();
    await page.evaluate(() => { location.hash = '#/explore/component.ntdll'; });
    await expect(page.locator('#dossier-title')).toHaveText('CreateFileW');
    await expect(button(page,'Cancel')).toBeDisabled();
  } finally { await releaseStorage(page); }
  await expect(modal(page)).toContainText('deletion verified');
  await page.keyboard.press('Escape');
  await expect(page.locator('#dossier-title')).toHaveText('NTDLL.DLL');
  await expect(page.locator('.shell')).toHaveAttribute('data-topic-id','workflow.windows');
  await expect(bookmark(page)).toBeVisible();
  expect(await store(page,'study')).toBeUndefined();
});

test('newer same-major data blocks reload without losing the draft, local notes or future data',async ({page})=>{
  await startAtlas(page,'file-open');
  await bookmark(page).click();
  await page.locator('[data-action=simulation]').click();
  await button(page,'Plain editor').click();
  await page.locator('.plain-editor').fill('Keep my live draft');
  await expect(page.locator('footer')).toContainText('Local only');
  const original = await store(page,'study');
  const newer = { ...(original as object),packVersion:'1.100.0',study:{future:true} };
  await store(page,'study',newer);
  await button(page,'Learning state').click();
  await button(page,'Reload saved version').click();
  await button(page,'Confirm reload').click();
  await expect(modal(page)).toContainText('Your session is intact');
  await expect(modal(page)).toContainText('read-only');
  await expect(modal(page)).toContainText(/1 bookmark\b/);
  await expect(button(page,'Reset learning state')).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.locator('.plain-editor')).toHaveValue('Keep my live draft');
  expect(await store(page,'study')).toEqual(newer);
});

test('a failed local write and failed reload both report that the work remains in this tab',async ({page})=>{
  await startAtlas(page,'file-open');
  await page.locator('.dossier').waitFor();
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function(this:IDBObjectStore, ...args: Parameters<IDBObjectStore['put']>) {
      const result=put.apply(this,args);
      if (args[1] === 'study') this.transaction.abort();
      return result;
    };
  });
  await bookmark(page).click();
  await expect(page.locator('.dossier')).toContainText('In this tab');
  await expect(page.locator('.dossier')).not.toContainText('Saved locally');
  await page.evaluate(() => {
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function(this:IDBObjectStore,...args:Parameters<IDBObjectStore['get']>) {
      const result=get.apply(this,args);
      if(args[0] === 'revision') this.transaction.abort();
      return result;
    };
  });
  await button(page,'Learning state').click();
  await button(page,'Reload saved version').click();
  await button(page,'Confirm reload').click();
  await expect(modal(page)).toContainText('Your session is intact');
  await expect(modal(page)).toContainText(/1 bookmark\b/);
});

for (const change of ['reset','quarantine'] as const) {
  test(`missing broadcast cannot resurrect a stale study after another tab performs ${change}`, async ({page,context})=>{
    await context.addInitScript(() => Object.defineProperty(window,'BroadcastChannel',{value:undefined}));
    await startAtlas(page,'file-open');
    await bookmark(page).click();
    await expect(page.locator('.dossier')).toContainText('Saved locally');
    const corrupt = {schemaVersion:1,invalid:'unrecoverable'};
    if(change === 'quarantine') await store(page,'study',corrupt);
    const peer = await context.newPage();
    await startPeer(peer,page,'/');
    // A readable study restores File open. Isolating a damaged study
    // leaves the new tab at the default Windows map.
    await expect(peer.locator('#top')).toHaveAttribute('data-topic-id',change==='reset'?'workflow.file-open':'workflow.windows',{timeout:15_000});
    await expect.poll(()=>peer.evaluate(()=>document.readyState)).toBe('complete');
    if(change === 'reset') {
      await button(peer,'Learning state').click();
      await button(peer,'Reset learning state').click();
      await button(peer,'Confirm reset').click();
      await expect(modal(peer)).toContainText('deletion verified');
    } else await expect(peer.locator('.alerts')).toContainText('isolated');
    await expect(page.locator('.alerts')).toHaveCount(0);
    await page.locator('.dossier').getByRole('button',{name:'Add note'}).click();
    await page.locator('.dossier textarea').fill('I remain available to export');
    await expect(page.locator('.alerts')).toContainText('Another tab');
    await expect(page.locator('.dossier textarea')).toHaveValue('I remain available to export');
    expect(await store(page,'study')).toBeUndefined();
    if(change==='quarantine') expect(await store(page,'quarantine')).toEqual(corrupt);
  });
}

test('revision exhaustion is read-only and cannot delete an existing record',async({page})=>{
  await startAtlas(page,'file-open');
  await bookmark(page).click();
  await expect(page.locator('.dossier')).toContainText('Saved locally');
  const original = await store(page,'study');
  const exhausted = { ...(original as object),revision:Number.MAX_SAFE_INTEGER };
  await store(page,'study',exhausted);
  await store(page,'revision',Number.MAX_SAFE_INTEGER);
  await page.reload();
  await expect(page.locator('.alerts')).toContainText('revision limit');
  await expect(page.locator('.dossier')).toContainText('Bookmarked');
  await button(page,'Learning state').click();
  await expect(button(page,'Reset learning state')).toBeDisabled();
  expect(await store(page,'study')).toEqual(exhausted);
});

test('a mismatched digest fails closed before starting storage or rendering the atlas',async ({page})=>{
  await page.addInitScript(() => {
    Object.defineProperty(crypto.subtle,'digest',{value:async () => new ArrayBuffer(32)});
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function(this:IDBFactory,...args:Parameters<IDBFactory['open']>){
      document.documentElement.dataset.storageTouched = 'true';
      return open.apply(this,args);
    };
  });
  await page.goto('/');
  await expect(page.getByRole('heading',{name:'Atlas unavailable'})).toBeVisible();
  await expect(page.locator('[data-content-digest], .dossier, .simulator')).toHaveCount(0);
  expect(await page.locator('html').getAttribute('data-storage-touched')).toBeNull();
});

test('a slow disk keeps the latest edit, bounds queued writes and warns until the commit completes',async({page})=>{
  await startAtlas(page,'file-open');
  const panel=page.locator('.dossier');
  await bookmark(page).click();
  await expect(panel).toContainText('Saved locally');
  const previous=await store(page,'revision') as number;
  const checkLeaving=()=>page.evaluate(()=>{
    const event=new Event('beforeunload',{cancelable:true});
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });
  await panel.getByRole('button',{name:'Add note'}).click();
  const note=panel.locator('textarea');
  await occupyStorage(page);
  try{
    await note.pressSequentially('Newest edit wins');
    await expect(panel).toContainText('Saving');
    expect(await checkLeaving()).toBe(true);
    await button(page,'Learning state').click();
    await expect(button(page,'Reset learning state')).toBeDisabled();
    await expect(button(page,'Reload saved version')).toBeDisabled();
    await page.keyboard.press('Escape');
  }finally{await releaseStorage(page);}
  await expect(panel).toContainText('Saved locally');
  const committed=await store(page,'revision') as number;
  expect(committed).toBeGreaterThan(previous);
  expect(committed-previous).toBeLessThanOrEqual(2);
  expect(await checkLeaving()).toBe(false);
  await page.reload();
  await expect(panel).toContainText('Bookmarked');
  await panel.getByRole('button',{name:'Edit note'}).click();
  await expect(note).toHaveValue('Newest edit wins');
});
