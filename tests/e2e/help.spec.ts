import {startAtlas} from './navigation';
import { expect, test, type Page } from '@playwright/test';
import { createRequire } from 'node:module';

const axePath=createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const action=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const home=async(page:Page)=>{
  await startAtlas(page);
  await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.windows');
};
async function accessibility(page:Page) {
  const issues=await page.evaluate(async()=>{
    const {axe}=window as unknown as {axe:{run(root:Document,options:{runOnly:string[]}):Promise<{
      violations:{id:string;nodes:{target:string[];failureSummary:string}[]}[]
    }>}};
    const {violations}=await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']});
    return violations.map(v=>[v.id,v.nodes.slice(0,3).map(n=>[n.target,n.failureSummary])]);
  });
  expect.soft(issues).toEqual([]);
}
async function fits(page:Page) {
  // A resize can swap the SVG-backed layer view for compact controls on the next frame.
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);
  await expect.poll(()=>page.locator('button:visible,a:visible').evaluateAll(list=>list.filter(el=>{
    const r=el.getBoundingClientRect();return Math.min(r.width,r.height)<43.99;
  }).map(el=>el.getAttribute('aria-label')??el.textContent))).toEqual([]);
}
for(const width of [320,1366]){
  test('help filters instructions, exposes shortcuts and opens real destinations at '+width,async({page})=>{
    test.setTimeout(65000);
    await page.setViewportSize({width,height:width===320?640:768});
    await page.addInitScript({path:axePath});
    await home(page);
    const open=action(page,'Help');
    await open.press('Enter');
    const dialog=page.getByRole('dialog',{name:'Workbench help'});
    const filter=dialog.getByRole('textbox',{name:'Filter help'});
    const sections=dialog.locator('.help-options details');
    const status=dialog.getByRole('status');
    await expect(sections).toHaveCount(8);
    await expect(dialog.locator('details[open]')).toHaveCount(0);
    await expect(dialog.getByRole('button',{name:'Start workbench tour'})).toBeVisible();
    await fits(page);
    await accessibility(page);
    await dialog.locator('summary').filter({hasText:'Keyboard shortcuts'}).press('Enter');
    await expect(dialog.getByText('Ctrl Enter',{exact:true})).toBeVisible();
    await filter.fill('Shift + F2');
    await expect(status).toContainText('1 matching tip');
    await expect(dialog.getByText('Shift F2',{exact:true})).toBeVisible();
    await filter.fill('multi-call suggestions');
    await expect(dialog.getByText('Use editor suggestions',{exact:true})).toBeVisible();
    await expect(dialog.locator('.help-options')).not.toContainText('Keep a backup');
    await filter.fill('Interactive path');
    await expect(dialog.getByText('Read an article',{exact:true})).toBeVisible();
    await filter.fill('portable fragment');
    await expect(dialog.getByText('Link to an activity',{exact:true})).toBeVisible();
    await filter.fill('Qzz8297noresults');
    await expect(status).toContainText('No matching tips');
    await filter.press('Escape');
    await expect(filter).toHaveValue('');
    await expect(filter).toBeFocused();
    await expect(sections).toHaveCount(8);
    await filter.fill('export');
    await expect(dialog.getByText('Keep a backup',{exact:true})).toBeVisible();
    await accessibility(page);
    await fits(page);
    await expect.poll(()=>dialog.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
    await action(page,'Clear help filter').click();
    await expect(filter).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(open).toBeFocused();
    for(const [name,title] of [['Windows stories','Windows stories'],['All topics','Encyclopedia index'],
      ['Guided labs','Guided labs'],['Investigations','Investigations'],['Learning state','Learning state']] as const){
      await open.press('Enter');
      await dialog.getByRole('button',{name,exact:true}).press('Enter');
      await expect(page.getByRole('dialog',{name:title})).toBeVisible();
      await expect(page.locator('dialog[open]')).toHaveCount(1);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(open).toBeFocused();
    }
  });
}
