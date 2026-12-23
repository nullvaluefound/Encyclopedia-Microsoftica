import {startAtlas} from './navigation';
import {readFileSync} from 'node:fs';
import type {WindowsCatalog} from '../../src/domain/content/catalog-schema';
import type {ContentManifest} from '../../src/domain/content/schemas';
import {expect,test,type Page} from '@playwright/test';
import {createRequire} from 'node:module';

const axePath=createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
async function audit(page:Page) {
  const issues=await page.evaluate(async()=>{
    const {axe}=window as unknown as {axe:{run(root:Document,options:{runOnly:string[]}):Promise<{
      violations:{id:string;nodes:{target:string[];failureSummary:string}[]}[]
    }>}};
    const {violations}=await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']});
    return violations.map(v=>[v.id,v.nodes.slice(0,3).map(n=>[n.target,n.failureSummary])]);
  });
  expect(issues).toEqual([]);
}

for(const width of [1440,390,320]){
  test('returns to a shared component from the current path and keeps its notes private at '+width,async({page})=>{
    test.setTimeout(60000);
    await page.setViewportSize({width,height:width===320?655:850});
    await page.addInitScript({path:axePath});
    await startAtlas(page);
    const top=page.locator('#top');
    await expect(top).toHaveAttribute('data-topic-id','workflow.windows',{timeout:15000});
    if(width<1200)await page.locator('.pane-switcher').getByRole('button',{name:'Dossier',exact:true}).click();
    const dossier=page.locator('.dossier');
    await dossier.getByRole('button',{name:'Bookmark',exact:true}).press('Enter');
    await dossier.getByRole('button',{name:'Add note',exact:true}).press('Enter');
    const note='Read between the lines: <app> & λ';
    await dossier.locator('.artifact textarea').fill(note);
    await page.locator('.shortcut-chart').press('Enter');
    const board=page.getByRole('dialog',{name:'Learning progress'});
    const show=board.getByRole('button',{name:/Saved in this path/});
    await expect(show).toContainText('1 bookmark · 1 note');
    await expect(board.locator('.pp-current')).toContainText('NTDLL');
    await expect(board.locator('.pp-current')).toContainText('Trace 1 / 8');
    const selection=board.getByLabel('Path to inspect');
    await selection.selectOption('Browsing a folder');
    await expect(show).toContainText('0 bookmarks · 0 notes');
    await show.click();
    const library=page.getByRole('dialog',{name:'Saved in this path'});
    await expect(library).toContainText('No saved items match these topics.');
    await expect(library).not.toContainText(note);
    await page.keyboard.press('Escape');
    await expect(show).toBeFocused();
    await selection.selectOption('From an app to storage');
    await show.press('Enter');
    await expect(page.locator('dialog[open]')).toHaveCount(1);
    await expect(library.locator('.saved-entry')).toHaveCount(1);
    await expect(library.locator('.note')).toHaveText(note);
    const topic=library.getByLabel('Saved topic',{exact:true});
    await expect(topic.locator('option')).toHaveCount(4);
    await topic.selectOption('workflow.native');
    await expect(library.locator('.saved-entry small').first()).toContainText('Native API');
    await expect(library.locator('.saved-entry')).toBeInViewport();
    expect(await library.evaluate(el=>el.scrollWidth-el.clientWidth)).toBe(0);
    if(width===320)await audit(page);
    const guide=button(page,'Make guide from this page');
    await guide.press('Enter');
    const preview=page.getByRole('region',{name:'Guide preview'});
    await expect(preview).toBeVisible();
    await expect(preview).not.toContainText(note);
    await expect(preview.locator('.sheet-caption')).toContainText('Native API');
    await page.getByRole('checkbox',{name:/Include my notes/}).check();
    await expect(preview).toContainText(note);
    await page.keyboard.press('Escape');
    await expect(guide).toBeFocused();
    await expect(topic).toHaveValue('workflow.native');
    await library.locator('.saved-title').press('Enter');
    await expect(top).toHaveAttribute('data-topic-id','workflow.native');
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect(page.locator('#dossier-title')).toBeFocused();
    await expect(page.locator('#dossier-title')).toContainText('NTDLL');
    await expect(dossier.getByRole('button',{name:'Bookmarked'})).toHaveAttribute('aria-pressed','true');
    const prior=await page.locator('.trace-position').textContent();
    await page.locator('.shortcut-chart').press('Enter');
    await board.locator('.pp-current button').press('Enter');
    await expect(page.locator('#learning-preview')).toBeFocused();
    await expect(page.locator('.trace-position')).toHaveText(prior??'');
    await expect(page.locator('#dossier-title')).toContainText('NTDLL');
    const savedHere=page.getByRole('button',{name:/Saved in this topic/});
    await savedHere.press('Enter');
    const scoped=page.getByRole('dialog',{name:'Saved in this topic'});
    await expect(scoped.getByLabel('Saved topic',{exact:true}).locator('option')).toHaveCount(2);
    await expect(scoped).toContainText(note);
    await button(page,'Remove item').click();
    await expect(scoped).toContainText('from the entire library');
    await button(page,'Cancel').press('Enter');
    await expect(scoped).toContainText(note);
    await page.keyboard.press('Escape');
    await expect(savedHere).toBeFocused();
    expect(page.url()).not.toContain('between');
  });
}

test('the rail advances across the file-open path and offers review once all checks pass',async({page})=>{
  test.setTimeout(75000);
  await page.setViewportSize({width:1200,height:720});
  await startAtlas(page);
  const top=page.locator('#top');
  await expect(top).toHaveAttribute('data-topic-id','workflow.windows',{timeout:15000});
  const catalog:Pick<WindowsCatalog,'chapters'|'curriculum'>=JSON.parse(
    readFileSync(new URL('../../content/packs/windows/catalog.json',import.meta.url),'utf8'));
  const file:ContentManifest=JSON.parse(
    readFileSync(new URL('../../src/generated/content/file-open.manifest.json',import.meta.url),'utf8'));
  const list=catalog.curriculum[0].topics;
  const go=button(page,'All progress');
  await go.press('Enter');
  await expect(page.locator('.pp-next')).toContainText('Topic 1');
  await page.keyboard.press('Escape');
  await expect(go).toBeFocused();
  await button(page,'Start learning').click();
  for(const [index,key] of list.entries()){
    await expect(top).toHaveAttribute('data-topic-id','workflow.'+key);
    await expect(page.locator('#learning-preview')).toBeFocused();
    const chapter=catalog.chapters.find(c=>c.id===key);
    const answers=chapter?chapter.checks.map(c=>c.right):
      file.records.learningSteps.map(l=>l.check.answer);
    for(const [position,answer] of answers.entries()){
      if(position>0)await button(page,'Next lesson').click();
      await page.locator('.knowledge').getByRole('radio').nth(answer).check();
      await button(page,'Check answer').click();
      await expect(page.locator('.knowledge')).toContainText('Correct');
    }
    if(index<list.length-1){
      await go.press('Enter');
      await expect(page.locator('.pp-next')).toContainText('Topic '+(index+2));
      await page.keyboard.press('Escape');
      const next=page.locator('.progress').getByRole('button',{name:/^Next topic/});
      await next.press('Enter');
    }
  }
  await expect(page.locator('#rail-checks')).toContainText('12 of 12 checks passed');
  const review=button(page,'Review path');
  await review.press('Enter');
  await expect(page.locator('.pp-won')).toContainText('All checks passed');
  await expect(page.locator('.pp-next')).toHaveCount(0);
  await expect(page.locator('.pp-panel li[data-current=true]')).toHaveAttribute('data-id','workflow.storage');
  await page.keyboard.press('Escape');
  await expect(review).toBeFocused();
});
