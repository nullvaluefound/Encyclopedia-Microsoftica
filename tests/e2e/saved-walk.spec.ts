import {startAtlas} from './navigation';
import {expect,test,type Page} from '@playwright/test';
import {createRequire} from 'node:module';

const axePath=createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
async function audit(page:Page){
  const issues=await page.evaluate(async()=>{
    const {axe}=window as unknown as {axe:{run(root:Document,options:{runOnly:string[]}):Promise<{
      violations:{id:string;nodes:{target:string[];failureSummary:string}[]}[]
    }>}};
    const {violations}=await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']});
    return violations.map(v=>[v.id,v.nodes.slice(0,3).map(n=>[n.target,n.failureSummary])]);
  });
  expect(issues).toEqual([]);
}

async function auditLayout(page:Page){
  const modal=page.getByRole('dialog');
  await expect(modal).toHaveCount(1);
  expect(await modal.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  expect(await modal.locator('button:visible,select:visible,input[type=search]:visible').evaluateAll(elements=>elements.filter(el=>{
    const box=el.getBoundingClientRect();
    return Math.min(box.width,box.height)<43.98;
  }).map(el=>el.getAttribute('aria-label')??el.textContent))).toEqual([]);
  await audit(page);
}

for(const width of [320,1366]){
  test('save a cross-topic route, replay from Bookmarks and make a private guide at '+width,async({page})=>{
    test.setTimeout(105000);
    await page.setViewportSize({width,height:width===320?720:768});
    await page.addInitScript({path:axePath});
    await startAtlas(page);
    const modal=page.getByRole('dialog');
    const close=()=>page.keyboard.press('Escape');
    const hit=(name:string)=>button(page,name).press('Enter');
    const title=modal.locator('.saved-walk .saved-title');
    const opening=page.url();
    await hit('Find a connection');
    await modal.locator('.endpoint').last().press('Enter');
    const query=modal.getByRole('searchbox');
    await query.fill('IAudioRenderClient');
    await query.press('Enter');
    const links=await modal.locator('li[data-link-id]').evaluateAll(rows=>rows.map(el=>({
      id:el.getAttribute('data-link-id')??'',reverse:el.getAttribute('data-reverse')??'',
      arrow:el.querySelector('.link-name+small')?.textContent?.split(' · ')[0]??'',
    })));
    expect(links.length).toBeGreaterThan(2);
    expect(links.some(link=>link.reverse==='true')).toBe(true);
    await hit('Save route');
    await expect(modal).toContainText('Saved locally');
    await expect(button(page,'Route saved')).toHaveAttribute('aria-disabled','true');
    await hit('Route saved');
    await auditLayout(page);
    await hit('Saved routes (1)');
    await expect(title).toContainText('NTDLL.DLL to Audio render client');
    await auditLayout(page);
    await title.press('Enter');
    await expect(button(page,'Back to saved items')).toBeFocused();
    const published=modal.locator('[data-published]');
    for(const [i,link] of links.entries()){
      if(i)await hit('Next link');
      await expect(published).toHaveAttribute('data-published',link.id);
      await expect(published).toHaveText(link.arrow);
      await expect(modal.locator('.walk-player')).toHaveAttribute('data-backward',link.reverse);
    }
    const note='Compare the user-mode links';
    await hit('Add route note');
    const field=modal.getByRole('textbox',{name:/Private route note/});
    await field.fill(note);
    await expect(modal).toContainText('Saved locally');
    await auditLayout(page);
    await hit('Route guide');
    const preview=modal.locator('.guide-preview');
    await expect(preview.locator('.sheet-links li')).toHaveCount(links.length);
    await expect(preview).toContainText('Reverse');
    await expect(preview).not.toContainText(note);
    await expect(modal.getByLabel('Guide language')).toHaveCount(0);
    await modal.getByLabel(/Include my notes/).check();
    await expect(preview).toContainText(note);
    await auditLayout(page);
    await close();
    await expect(button(page,'Route guide')).toBeFocused();
    await expect(field).toHaveValue(note);
    await hit('Back to saved items');
    await expect(title).toBeFocused();
    await close();
    await expect(button(page,'Saved routes (1)')).toBeFocused();
    await close();
    expect(page.url()).toBe(opening);
    await page.reload({waitUntil:'commit'});
    await hit('Bookmarks');
    await modal.getByLabel('Saved item type').selectOption({label:'Study routes'});
    await modal.getByRole('searchbox').fill('audio links');
    await expect(title).toHaveCount(1);
    await modal.getByLabel('Saved topic').selectOption('workflow.audio');
    await title.click();
    await expect(modal).toContainText(note);
    await expect(modal.locator('.walk-conditions')).toContainText('Audio');
    await modal.getByRole('button',{name:/^Link sources/}).click();
    await expect(modal).toHaveCount(0);
    await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.audio');
    await expect(page.getByRole('tab',{name:'Sources'})).toHaveAttribute('aria-selected','true');
    await hit('Bookmarks');
    await hit('Remove route');
    await expect(modal).toContainText('Remove this route and note permanently');
    await hit('Cancel');
    await expect(button(page,'Remove route')).toBeFocused();
    await hit('Remove route');
    await hit('Confirm removal');
    await expect(modal).toContainText('Nothing saved yet');
  });
}

test('saving a manual route respects undo and preserves the draft when opening a different route',async({page})=>{
  test.setTimeout(90000);
  await startAtlas(page);
  const hit=(name:string)=>button(page,name).click();
  const modal=page.getByRole('dialog');
  await hit('Plain editor');
  const draft=page.locator('.plain-editor');
  await draft.fill('unrelated draft');
  await hit('Find a connection');
  await hit('Build my route');
  await expect(button(page,'Save route')).toHaveCount(0);
  await hit('Add both links');
  const steps=modal.locator('[data-step]');
  await expect(steps).toHaveCount(2);
  const first=await steps.first().getAttribute('data-step');
  const second=await steps.last().getAttribute('data-step');
  await hit('Save route');
  await hit('Undo link');
  await hit('Save route');
  await hit('Saved routes (2)');
  const titles=modal.locator('.saved-walk .saved-title');
  await titles.first().click();
  await expect(modal.locator('[data-published]')).toHaveAttribute('data-published',first??'');
  await expect(button(page,'Next link')).toHaveAttribute('aria-disabled','true');
  await page.keyboard.press('Escape');
  await titles.last().click();
  await hit('Next link');
  await expect(modal.locator('[data-published]')).toHaveAttribute('data-published',second??'');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(steps).toHaveCount(1);
  await hit('Redo link');
  await expect(steps).toHaveCount(2);
  await expect(button(page,'Route saved')).toHaveAttribute('aria-disabled','true');
  await page.keyboard.press('Escape');
  await expect(draft).toHaveValue('unrelated draft');
});
