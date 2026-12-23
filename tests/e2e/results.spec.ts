import {startAtlas} from './navigation';
import { expect, test, type Page } from '@playwright/test';
import { createRequire } from 'node:module';

const axePath=createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const action=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const home=async(page:Page)=>{
  // A committed navigation plus the actual topic and search box is
  // our readiness signal, including when a browser misses a load event.
  await startAtlas(page);
  await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.windows',{timeout:15000});
  await expect(page.getByRole('combobox',{name:'Search the atlas'})).toBeVisible();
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

async function code(page:Page,name:string){
  const search=page.getByRole('combobox',{name:'Search the atlas'});
  await search.fill(name);
  await expect(page.getByRole('option').first()).toContainText('Lab results');
  await search.press('Enter');
  await expect(page.getByRole('searchbox',{name:'Find a result'})).toHaveValue(name.toUpperCase());
}
async function dialogFits(page:Page){
  await fits(page);
  expect(await page.locator('dialog[open]').evaluateAll(nodes=>nodes.map(node=>node.scrollWidth-node.clientWidth).filter(x=>x>1))).toEqual([]);
  expect(await page.locator('dialog[open] button:visible').evaluateAll(nodes=>nodes.filter(node=>node.scrollWidth-node.clientWidth>1)
    .map(n=>n.textContent))).toEqual([]);
}
for(const width of [320,1366]){
  test('search an outcome, compare, try, protect a draft and inspect sources at '+width,async({page})=>{
    test.setTimeout(90000);
    await page.setViewportSize({width,height:width===320?640:768});
    await page.addInitScript({path:axePath});
    await home(page);
    await code(page,'error_more_data');
    const top=page.locator('#top');
    const cases=page.locator('.result-case');
    await expect(cases).toHaveCount(3);
    await dialogFits(page);
    await accessibility(page);
    const registry=page.locator('.result-case[data-topic="workflow.registry"]');
    const compare=registry.getByRole('button',{name:'Compare inputs'});
    await compare.click();
    await expect(cases).toHaveCount(2);
    await expect(action(page,'Back to results')).toBeFocused();
    await expect(cases.first()).toContainText('ERROR_SUCCESS');
    await dialogFits(page);
    await action(page,'Back to results').press('Enter');
    await expect(compare).toBeFocused();
    const open=registry.getByRole('button',{name:'Try 2 bytes'});
    await open.click();
    await expect(top).toHaveAttribute('data-topic-id','workflow.registry');
    await expect(top).toHaveAttribute('data-pane','simulation');
    const run=page.locator('.lab-actions .primary');
    const output=page.locator('.lab-result');
    await expect(output).toHaveCount(0);
    await run.click();
    await expect(output).toContainText('ERROR_MORE_DATA');
    await expect(output).toContainText('Required size = 4 bytes');
    await action(page,'Compare outcomes').click();
    await expect(cases).toHaveCount(2);
    const replace=action(page,'Try 4 bytes');
    await replace.click();
    const confirm=page.getByRole('dialog',{name:/Keep your draft/});
    await expect(confirm.locator('pre')).toContainText('RegGetValueW');
    await dialogFits(page);
    await accessibility(page);
    await page.keyboard.press('Escape');
    await expect(confirm).toHaveCount(0);
    await expect(replace).toBeFocused();
    await replace.press('Enter');
    await action(page,'Open my draft').click();
    await expect(output).toContainText('ERROR_MORE_DATA');
    await action(page,'Compare outcomes').click();
    await replace.click();
    await action(page,'Replace with 4 bytes').click();
    await expect(output).toHaveCount(0);
    await run.click();
    await expect(output).toContainText('ERROR_SUCCESS');
    await action(page,'Compare outcomes').click();
    await cases.first().getByRole('button',{name:'Sources'}).click();
    await expect(top).toHaveAttribute('data-pane','context');
    await expect(page.locator('#dossier-title')).toHaveText(/Python/);
    await expect(page.locator('a[href*="reggetvaluew"]').first()).toBeVisible();
  });
}

test('results can be located by call, paged and compared without losing the query',async({page})=>{
  await home(page);
  await action(page,'Encyclopedia index').click();
  const panel=page.getByRole('dialog');
  await panel.getByRole('button',{name:'Results',exact:true}).click();
  await expect(panel.getByRole('status')).toHaveText(/1119 worked examples/);
  const box=panel.getByRole('searchbox',{name:'Find a result'});
  await box.fill('s_ok');
  await panel.getByLabel('Page of worked examples').selectOption('4');
  const current=panel.locator('.case-list');
  const text=await current.innerText();
  const choice=panel.getByRole('button',{name:'Compare inputs'}).nth(3);
  await choice.click();
  await action(page,'Back to results').click();
  await expect(choice).toBeFocused();
  await expect(box).toHaveValue('s_ok');
  await expect(panel.getByLabel('Page of worked examples')).toHaveValue('4');
  expect(await current.innerText()).toBe(text);
  await box.fill('createfilew');
  await expect(panel.locator('.result-case[data-topic="workflow.file-open"]')).toHaveCount(2);
  await panel.locator('.result-case[data-topic="workflow.file-open"]').getByRole('button',{name:'Try Exclusive'}).click();
  await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.file-open');
  await expect(action(page,'Exclusive')).toHaveAttribute('aria-pressed','true');
  await action(page,'Simulate file open').click();
  await expect(page.locator('.sim-status')).toContainText('blocked while open');
  await action(page,'Compare outcomes').click();
  await expect(panel.locator('.result-case')).toHaveCount(2);
  await panel.locator('.result-case').first().getByRole('button',{name:'Reference'}).click();
  await expect(page.locator('#api-reference')).toContainText('CreateFileW');
});
