import {expect,test,type Page} from '@playwright/test';
import {startAtlas} from './navigation';
import {createRequire} from 'node:module';

const axePath=createRequire(import.meta.url).resolve('axe-core/axe.min.js');
async function audit(page:Page){
  const issues=await page.evaluate(async()=>{
    const {axe}=window as unknown as {axe:{run(root:Document,options:{runOnly:string[]}):Promise<{
      violations:{id:string;nodes:{target:string[];failureSummary:string}[]}[]
    }>}};
    const {violations}=await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']});
    return violations.map(v=>[v.id,v.nodes.slice(0,2).map(n=>[n.target,n.failureSummary])]);
  });
  expect(issues).toEqual([]);
}

const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const round=(page:Page)=>page.getByRole('dialog',{name:'Predict the output',exact:true});
const go=(page:Page)=>button(page,'Predict the output');
const back=(page:Page)=>button(page,'Return to investigation');
const choice=(page:Page,match:string)=>round(page).locator('fieldset button').filter({hasText:match});
const language=(page:Page)=>round(page).getByLabel('Language for prediction');
const input=(page:Page)=>round(page).getByLabel('Input for prediction');
const result=(page:Page)=>page.locator('.predict-result');

async function fits(page:Page){
  await expect.poll(()=>round(page).evaluate(node=>{
    const issues=Array.from(node.querySelectorAll<HTMLElement>('.predict,.predict-code pre,.predict-diagram,.predict-result,.predict-top,.trial-figure,button,select'))
      .filter(el=>el.getClientRects().length&&(el.scrollWidth-el.clientWidth>1||
        el.matches('button,select')&&Math.min(el.offsetWidth,el.offsetHeight)<44));
    return issues.map(n=>n.className||n.getAttribute('aria-label')||n.textContent?.slice(0,32));
  })).toEqual([]);
}

for(const width of [320,1366]){
  test('predict, compare across five languages, revisit a miss and inspect the correct layer at '+width,async({page})=>{
    test.setTimeout(90000);
    await page.setViewportSize({width,height:width===320?640:768});
    await page.addInitScript({path:axePath});
    await page.emulateMedia({reducedMotion:'reduce'});
    await startAtlas(page);
    await page.evaluate(()=>{location.hash='#/investigate/windows';});
    await go(page).press('Enter');
    await expect(input(page)).toHaveValue('256');
    await expect(round(page).locator('.predict-progress b')).toHaveText('0 of 3 correct');
    await expect(round(page).locator('.predict-code pre')).toContainText('requested = 256');
    await expect(round(page).locator('[data-current=true]')).toHaveCount(1);
    await fits(page);await audit(page);
    await choice(page,'32 bytes read').press('Enter');
    await expect(result(page)).toBeFocused();
    await expect(result(page)).toContainText('Your choice matches 32 bytes');
    await expect(result(page)).toContainText('Only the remaining 96 bytes');
    await expect(page.locator('.predict-diagram')).toHaveAttribute('data-motion','false');
    await expect(page.locator('.predict-diagram')).toContainText('Destination · 96 B');
    await fits(page);await audit(page);
    await button(page,'Try again').click();
    await expect(result(page)).toHaveCount(0);
    await choice(page,'32 bytes read').click();
    const programs=new Set<string>();
    for(const name of ['c','rust','powershell','csharp','python']){
      await language(page).selectOption(name);
      await expect(page.locator('.predict-choices [data-result=miss]')).toHaveText(/32 bytes read/);
      await expect(input(page)).toHaveValue('256');
      programs.add(await round(page).locator('pre').innerText());
      await fits(page);
    }
    expect(programs.size).toBe(5);
    await button(page,'Next input').click();
    await expect(input(page)).toHaveValue('32');
    await expect(round(page).locator(width<780?'.predict-sample':'.predict-choices h4').first()).toBeFocused();
    await choice(page,'32 bytes read').click();
    await expect(result(page)).toHaveAttribute('data-correct','true');
    await button(page,'Next input').click();
    await expect(input(page)).toHaveValue('96');
    await choice(page,'96 bytes read').click();
    await button(page,'Retry missed input').press('Enter');
    await expect(input(page)).toHaveValue('256');
    await expect(round(page).locator('.predict-progress b')).toHaveText('2 of 3 correct');
    await choice(page,'96 of 256 bytes').click();
    await expect(round(page).locator('.predict-progress b')).toHaveText('3 of 3 correct');
    await button(page,'New round').click();
    await expect(result(page)).toHaveCount(0);
    await expect(round(page).locator('.predict-progress b')).toHaveText('0 of 3 correct');
    await input(page).selectOption('96');
    await choice(page,'96 bytes read').click();
    await button(page,'Inspect I/O Manager').press('Enter');
    await expect(page.locator('#dossier-title')).toBeFocused();
    await expect(page.locator('#dossier-title')).toContainText('I/O Manager');
    await expect(back(page)).toHaveText(/0\/5/);
    await back(page).click();
    await go(page).click();
    await expect(input(page)).toHaveValue('256');
    await page.keyboard.press('Escape');
    await expect(go(page)).toBeFocused();
    await expect(page.locator('.inv-count')).toHaveText('0 / 5 goals');
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog[open]')).toHaveCount(0);
  });
}

test('an edit survives prediction, prompt cancellation and opening a draft until a replacement is chosen',async({page})=>{
  await startAtlas(page);
  await button(page,'Plain editor').click();
  const editor=page.locator('#workpad .plain-editor');
  const draft=(await editor.inputValue())+' private-draft';
  await editor.fill(draft);
  await button(page,'Read article').click();
  await button(page,'Investigate this question').click();
  await go(page).click();
  await choice(page,'96 of 256 bytes').click();
  await button(page,'Open in editor').press('Enter');
  const ask=page.getByRole('dialog',{name:'Keep your draft or load this example?'});
  await expect(ask).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button(page,'Open in editor')).toBeFocused();
  await expect(result(page)).toHaveAttribute('data-correct','true');
  await button(page,'Open in editor').click();
  await button(page,'Open my draft').click();
  await expect(editor).toBeFocused();
  await expect(editor).toHaveValue(draft);
  await back(page).click();
  await go(page).click();
  await language(page).selectOption('rust');
  await choice(page,'96 of 256 bytes').click();
  const lines=await round(page).locator('pre .guide-line code').allTextContents();
  await button(page,'Open in editor').click();
  await expect(ask).toContainText('Rust');
  await button(page,'Replace with 256 bytes').click();
  await expect(editor).toBeFocused();
  await expect(editor).toHaveValue(lines.join('\n'));
  await expect(back(page)).toHaveText(/0\/5/);
});

test('two-reader sharing uses its own picture, input and editable example on a narrow display',async({page})=>{
  await page.setViewportSize({width:320,height:420});
  await page.addInitScript({path:axePath});
  await startAtlas(page,'file-open');
  await page.evaluate(()=>{location.hash='#/investigate/file-open';});
  await go(page).click();
  await expect(input(page)).toHaveValue('none');
  await choice(page,'blocked').click();
  await expect(page.locator('.predict-diagram .share-scene')).toHaveAttribute('data-allows','false');
  await fits(page);await audit(page);
  await button(page,'Next input').click();
  await expect(input(page)).toHaveValue('read');
  await language(page).selectOption('powershell');
  await choice(page,'allowed').click();
  await expect(page.locator('.predict-diagram .share-scene')).toHaveAttribute('data-allows','true');
  await expect(round(page).locator('.predict-progress b')).toHaveText('2 of 2 correct');
  await fits(page);await audit(page);
  await button(page,'Open in editor').click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page.locator('#workpad .cm-content, #workpad .plain-editor').first()).toBeFocused();
});
