import { strict as assert } from 'node:assert';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { join,resolve } from 'node:path';
import { chromium, firefox, webkit, expect } from '@playwright/test';
import { portablePage } from './portable.ts';
import { runtimeNotices } from './licenses.ts';
import { catalogIdentity, windowsCatalog } from '../../src/adapters/content/windows.ts';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { createAtlas } from '../../src/domain/atlas.ts';
import { readImport } from '../../src/domain/learning.ts';
import { hash } from './static-assets.ts';

const root=resolve(import.meta.dirname,'../..');
const parent=join(root,'.tmp/test-packages');
await mkdir(parent,{recursive:true});
const dir=await mkdtemp(join(parent,'single-'));
const supplied=process.argv.slice(2).find(arg=>!arg.startsWith('--'));
const {html,digest}=await portablePage();
const target=supplied?resolve(supplied):join(dir,'Microsoftica Portable #1.html');
if(!supplied)await writeFile(target,html,{flag:'wx'});
assert.equal(hash(await readFile(target)),digest,'Portable file differs from a fresh build');
assert(!html.includes('unsafe-inline')&&!html.includes('unsafe-eval')&&!/<script\b[^>]*\bsrc=/i.test(html));
const href=pathToFileURL(target).href;
if(staticContentManifest.status!=='ready')throw new Error('No file-open manifest');
const rootAtlas=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);
const notice=await runtimeNotices();
const apps=[
  {engine:chromium,channel:undefined},{engine:firefox,channel:undefined},{engine:webkit,channel:undefined},
  ...(process.argv.includes('--installed')?[{engine:chromium,channel:'msedge'},{engine:chromium,channel:'chrome'}]:[]),
];
for(const {engine,channel} of apps){
  const browser=await engine.launch(channel?{channel}:{});
  try{
    // WebKit rejects file: navigations in Playwright's emulated offline mode.
    // Block every actual network URL in all engines and check the request log.
    const page=await browser.newPage({viewport:{width:1366,height:768},offline:engine!==webkit});
    page.setDefaultTimeout(12000);
    const errors:string[]=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,190));});
    const requests:string[]=[];
    page.on('request',request=>{if(!request.url().startsWith('file:')&&!request.url().startsWith('blob:'))requests.push(request.url());});
    await page.route(/^https?:/i,route=>route.abort());
    await page.addInitScript(()=>{
      const log=(name:string)=>document.documentElement?.setAttribute('data-violation',name);
      addEventListener('securitypolicyviolation',event=>log(event.violatedDirective));
      const open=indexedDB.open.bind(indexedDB);
      indexedDB.open=(...args)=>{log('unexpected database access');return open(...args);};
    });
    const action=(name:string)=>page.getByRole('button',{name,exact:true});
    const dialog=page.getByRole('dialog');
    const header=page.locator('.portable-storage');
    await page.goto(href);
    await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.windows');
    await expect(page.locator('[data-atlas-digest]')).toHaveAttribute('data-atlas-digest',catalogIdentity.digest);
    await expect(header).toHaveAttribute('data-changed','false');
    await action('Help').click();
    await dialog.locator('summary').filter({hasText:'Third-party licenses'}).click();
    assert.equal(await dialog.locator('pre').textContent(),notice);
    await action('Close').click();
    await page.locator('[data-action=graph]').click();
    await page.locator('.graph-node').first().waitFor();
    await page.locator('[data-action=simulation]').click();
    await page.locator('.cm-content').waitFor();
    await page.locator('.lab-actions .primary').click();
    await page.locator('.lab-result').waitFor();
    await page.locator('.cm-content').press('Control+End');
    await page.keyboard.insertText('editor-private-sample');
    await action('Read article').click();
    await action('Local link').click();
    const fragment=await page.locator('.local-link input').inputValue();
    assert(fragment.startsWith('#/article/')&&!fragment.includes('file:')&&!fragment.includes('editor-private'));
    await page.goBack();
    await page.locator('.graph-node').first().waitFor();
    await page.locator('.dossier .bookmark').click();
    await action('Add note').click();
    await page.locator('.dossier textarea').fill('Portable lesson note');
    await expect(header).toHaveAttribute('data-changed','true');
    await header.click();
    await expect(dialog).toContainText('Export before closing');
    const download=page.waitForEvent('download');
    await action('Export JSON').click();
    const backup=await download;
    const data=await readFile(await backup.path(),'utf8');
    assert.equal(backup.suggestedFilename(),'microsoftica-learning.json');
    assert(!data.includes('editor-private-sample')&&!data.includes('file:///'));
    const recovered=readImport(rootAtlas,data);
    assert(recovered.ok,'Export must be accepted by the server edition reader');
    assert(Object.values(recovered.value.study.artifacts).some(item=>item.bookmark&&item.note==='Portable lesson note'));
    await action('I saved this backup').click();
    await action('Close').click();
    await expect(header).toHaveAttribute('data-changed','false');
    await expect(page.locator('html')).not.toHaveAttribute('data-violation',/.+/);
    await page.reload();
    await expect(page.locator('#top .dossier .bookmark')).toHaveAttribute('aria-pressed','false');
    await header.click();
    await dialog.locator('input[type=file]').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(data)});
    await action('Confirm import').click();
    await expect(dialog).toContainText('Updated the session in this tab only.');
    await action('Close').click();
    await expect(page.locator('#top .dossier .bookmark')).toHaveAttribute('aria-pressed','true');
    await expect(page.locator('.cm-content')).not.toContainText('editor-private-sample');
    await action('Edit note').click();
    await expect(page.locator('.dossier textarea')).toHaveValue('Portable lesson note');
    for(const width of [1920,1440,1200,1024,768,390,320]){
      await page.setViewportSize({width,height:800});
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      await expect(header).toBeVisible();
    }
    // Opening a portable activity must never add a local path to a link.
    const fragmentBox=page.getByRole('textbox',{name:'Activity fragment'});
    for(const item of ['story/open.dialogs.filter-list','investigate/windows','example/windows.rust','experiment/pen','office/lookup.b.addr-list','timeline/windows.ntdll.sequence']){
      await page.evaluate(address=>{location.hash='#/'+address;},item);
      await action('Local activity link').click();
      await expect(fragmentBox).toBeFocused();
      await expect(fragmentBox).toHaveValue('#/'+item);
      await page.keyboard.press('Escape');
      await expect(action('Local activity link')).toBeFocused();
      await action('Close').click();
    }
    const searchBox=page.getByRole('combobox',{name:'Search the atlas'});
    await searchBox.fill('#/office/lookup.a.dns-zone');
    await expect(page.locator('.lookup-link')).toContainText('Infrastructure stop');
    await searchBox.press('Enter');
    await action('Local activity link').click();
    await expect(fragmentBox).toHaveValue('#/office/lookup.a.dns-zone');
    await page.keyboard.press('Escape');
    await action('Close').click();
    await searchBox.fill('#/article/workflow.windows?step=3');
    await searchBox.press('Enter');
    await expect(page.locator('.read-range [aria-pressed=true]')).toHaveText('3');
    await page.locator('.read-range [aria-pressed=true]').press('End');
    await expect(page.locator('.read-range [aria-pressed=true]')).toHaveText('8');
    await page.keyboard.press('Alt+j');
    await expect(dialog.getByRole('button',{name:'Map'})).toBeFocused();
    await page.keyboard.press('3');
    await expect(page.locator('.cm-content,.plain-editor')).toBeFocused();
    await page.keyboard.press('Alt+j');
    await expect(dialog).toHaveAccessibleName('Jump to pane');
    await page.keyboard.press('6');
    await expect(page.locator('#workpad .result')).toBeFocused();
    await expect(page.locator('#workpad .result')).toBeInViewport();
    await expect(page.locator('html')).not.toHaveAttribute('data-violation',/.+/);
    assert.deepEqual(requests,[]);
    assert.deepEqual(errors,[]);
    console.log((channel??engine.name())+' '+browser.version()+' · verified standalone file, network isolation, CSP, graph, editor, history, backup, import, activity fragments, article path and pane jumps');
  }finally{await browser.close();}
}
console.log('Portable SHA-256 '+digest);
