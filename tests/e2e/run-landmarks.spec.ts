import { expect, test, type Page } from '@playwright/test';
import { createRequire } from 'node:module';

import {openPublished,startAtlas} from './navigation';

const axePath=createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const action=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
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

test('the selected ReadFile result links the two relevant reference stops, then returns to output',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.addInitScript({path:axePath});
  await startAtlas(page);
  await action(page,'256 bytes').click();
  await page.locator('.lab-actions .primary').click();
  await action(page,'Follow reference trace').click();
  const box=page.locator('.trace .run-landmarks');
  const buttons=box.locator('fieldset button');
  await expect(box).toContainText('bytes requested 256');
  await expect(box).toContainText('Short read · 96 of 256 bytes read');
  await expect(buttons).toHaveCount(2);
  await buttons.last().click();
  await expect(buttons.last()).toHaveAttribute('aria-current','step');
  await expect(page.locator('.narration h3')).toContainText('Reference · 06');
  await expect(page.locator('.timeline [aria-current=step]')).toHaveAttribute('data-event-id',/file-system/);
  await buttons.first().focus();
  await page.keyboard.press('Enter');
  await expect(buttons.first()).toHaveAttribute('aria-current','step');
  await expect(page.locator('.code-preview mark')).toContainText('ReadFile');
  await expect(page.locator('.narration h3')).toContainText('Reference · 02');
  await fits(page);
  await accessibility(page);
  await page.locator('.shortcut-play').click();
  const walk=page.getByRole('dialog',{name:'Animation timeline'});
  await walk.getByRole('button',{name:'Sequence'}).click();
  await walk.locator('.run-landmarks fieldset button').last().click();
  await expect(walk.locator('.seq-count')).toContainText('6 of 8');
  await expect(walk.locator('.saved-result')).toContainText('96 of 256 bytes read');
  await walk.locator('.saved-result').click();
  await expect(page.locator('.model-readout')).toBeFocused();
  await expect(page.locator('.outcome-summary')).toContainText('Short read');
});

test('a second value recalculates the relevant component and is removed on the next edit',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await openPublished(page, '/#/explore/workflow.io-buffers');
  await page.locator('#workpad [data-action=model]').click();
  const value=page.getByRole('textbox',{name:'byte length'});
  const offset=page.getByRole('textbox',{name:'page offset'});
  await value.fill('4113');
  await offset.fill('0');
  await page.locator('.lab-actions .primary').click();
  await action(page,'Trace request').click();
  const trace=page.locator('.trace .run-landmarks');
  await expect(trace).toContainText('byte length 4113 · page offset 0');
  await expect(trace).toContainText('4113 bytes · 2 pages');
  await trace.locator('.saved-result').click();
  await expect(offset).toHaveValue('0');
  await value.fill('4112');
  await offset.fill('4080');
  await page.locator('#workpad [data-action=trace]').click();
  await expect(trace).toHaveCount(0);
  await page.locator('#workpad [data-action=model]').click();
  await page.locator('.lab-actions .primary').click();
  await action(page,'Trace request').click();
  await expect(trace.locator('fieldset button')).toHaveCount(1);
  await expect(trace).toContainText('Call & result focus');
});

for(const width of [1440,320]){
  test('both file sharing outcomes remain reachable at '+width,async({page})=>{
    test.setTimeout(65000);
    await page.setViewportSize({width,height:width===320?650:900});
    await page.addInitScript({path:axePath});
    await startAtlas(page,'file-open');
    if(width<1200)await page.locator('.pane-switcher').getByRole('button',{name:'Simulator'}).click();
    else await page.locator('#workpad [data-action=simulation]').click();
    for(const [label,result] of [['Exclusive','blocked'],['Share read','allowed']] as const){
      await action(page,label).click();
      await action(page,'Simulate file open').click();
      await action(page,'Follow this request').click();
      const box=page.locator('.trace .run-landmarks');
      await expect(box).toContainText(label);
      await expect(box).toContainText('Compatible reader '+result);
      await expect(box).not.toContainText('notes.txt');
      await box.locator('fieldset button').last().click();
      await expect(page.locator('.narration h3')).toContainText('Reference · 14');
      await fits(page);
      if(result==='blocked'){
        await accessibility(page);
        await action(page,'Open walkthrough').click();
        const walk=page.getByRole('dialog',{name:'Animation timeline'});
        await walk.locator('.run-landmarks fieldset button').first().click();
        await expect(walk.locator('.walk-caption h3')).toContainText('CreateFileW');
        await expect(walk.locator('.saved-result')).toContainText('Compatible reader blocked');
        await fits(page);
        await accessibility(page);
        await walk.locator('.saved-result').click();
      }else await box.locator('.saved-result').click();
      await expect(page.locator('#workpad .result')).toBeFocused();
      await expect(page.locator('.sim-status')).toContainText(result);
    }
  });
}

test('compact laptop trace puts both shortcuts in the numbered strip and keeps the read explanation visible',async({page})=>{
  test.setTimeout(60000);
  await page.setViewportSize({width:1366,height:768});
  await page.addInitScript({path:axePath});
  await startAtlas(page);
  await action(page,'256 bytes').click();
  await page.locator('.lab-actions .primary').click();
  await action(page,'Follow reference trace').click();
  await page.mouse.move(0,0);
  const caption=page.locator('.trace .narration p').first();
  for(const [width,height] of [[1366,768],[1200,720],[1200,800]] as const){
    await page.setViewportSize({width,height});
    await expect(page.locator('.timeline .run-cue').first()).toBeVisible();
    await expect(page.locator('.trace .run-landmarks fieldset')).toBeHidden();
    await page.locator('.timeline button').nth(1).click();
    await expect(page.locator('.code-preview mark')).toContainText('ReadFile');
    await page.locator('.timeline button').nth(5).click();
    await expect(page.locator('.timeline button').nth(5)).toContainText('Focus');
    await expect(caption).toContainText('storage drivers');
    await expect.poll(()=>page.locator('.timeline').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    await expect.poll(()=>caption.evaluate(el=>el.getBoundingClientRect().bottom-(el.closest('#workpad')?.getBoundingClientRect().bottom??0))).toBeLessThanOrEqual(0);
    await expect(page.locator('.trace .saved-result')).toContainText('96 of 256');
    await fits(page);
  }
  await accessibility(page);
  await action(page,'Expand workbench').click();
  await expect(page.locator('.trace .run-landmarks fieldset')).toBeVisible();
  await page.locator('.trace .run-landmarks fieldset button').first().click();
  await expect(page.locator('.timeline button').nth(1)).toBeFocused();
});
