import {openPublished,startAtlas} from './navigation';
import { test, expect, type Page } from '@playwright/test';
import { createRequire } from 'node:module';

const action=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const player=(page:Page)=>page.getByRole('dialog',{name:'Compare simulations'});
const B=(page:Page)=>player(page).locator('[data-trial=B]');
const speed=(page:Page)=>player(page).getByLabel('Animation speed');
const entry=(page:Page)=>player(page).getByLabel('Comparison value');
const axePath=createRequire(import.meta.url).resolve('axe-core/axe.min.js');

async function accessible(page:Page) {
  const issues=await page.evaluate(async()=>{
    const {axe}=window as unknown as {axe:{run(root:Document,options:{runOnly:string[]}):Promise<{
      violations:{id:string;nodes:{target:string[];failureSummary:string}[]}[]
    }>}};
    const {violations}=await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']});
    return violations.map(v=>[v.id,v.nodes.slice(0,3).map(n=>[n.target,n.failureSummary])]);
  });
  expect(issues).toEqual([]);
  expect(await player(page).evaluate(node=>node.scrollWidth<=node.clientWidth)).toBe(true);
}

test('paired inputs survive a language switch and let a comparison change just one value',async({page})=>{
  await page.addInitScript({path:axePath});
  await openPublished(page, '/#/explore/workflow.heaps');
  await page.locator('.cm-content').waitFor();
  await expect(page.locator('.cm-active-mapping')).toHaveText(['1','24']);
  await action(page,'Plain editor').click();
  const editor=page.locator('.plain-editor');
  const source=await editor.inputValue();
  await editor.fill(source.replace('1 * 24','171 * 48'));
  await action(page,'Edit bytes per record').click();
  expect(await editor.evaluate((el:HTMLTextAreaElement)=>el.value.slice(el.selectionStart,el.selectionEnd))).toBe('48');
  await page.locator('.result-title .compare-button').click();
  await expect(page.locator('.listings mark[data-mark=input]')).toHaveText(['171','48','171','48']);
  await action(page,'Edit in C/C++').click();
  await expect(editor).toHaveValue(/171 \* 48/);
  await page.locator('.lab-actions .primary').click();
  await expect(page.locator('.lab-result')).toContainText('8208 bytes');
  await action(page,'Animate result').click();
  await entry(page).fill('171');
  const factor=player(page).getByLabel('Comparison bytes per record',{exact:true});
  await expect(factor).toHaveValue('48');
  const apply=action(page,'Apply B and simulate');
  await expect(apply).toBeDisabled();
  await factor.fill('257');
  await expect(player(page).getByRole('alert')).toContainText('B still shows 48');
  await expect(apply).toBeDisabled();
  await factor.fill('16');
  await expect(B(page).locator('.trial-answer')).toContainText('2736 bytes');
  await expect(apply).toBeEnabled();
  await expect(editor).toHaveValue(/171 \* 48/);
  await accessible(page);
  await apply.click();
  await expect(editor).toHaveValue(/171 \* 16/);
  await action(page,'Code guide').click();
  await action(page,'Practice').click();
  const submit=action(page,'Simulate and check');
  await expect(submit).toBeDisabled();
  await action(page,'Restore bytes per record · 24').click();
  await submit.click();
  await expect(page.locator('.practice-check')).toContainText('Goal reached');
  await expect(page.locator('.practice-check')).toContainText('4104 bytes');
  await page.keyboard.press('Escape');
  await expect(editor).toHaveValue(/171 \* 24/);
});

test('paired controls fit the phone and change the virtual page diagram when the start changes',async({page})=>{
  await page.addInitScript({path:axePath});
  await page.setViewportSize({width:320,height:680});
  await openPublished(page, '/#/explore/workflow.io-buffers');
  await page.locator('.pane-switcher button').nth(3).click();
  await action(page,'Visual simulator').click();
  const offset=page.getByRole('textbox',{name:'page offset',exact:true});
  await offset.fill('4095');
  await page.getByRole('textbox',{name:'byte length'}).fill('2');
  await page.locator('.lab-actions .primary').click();
  await expect(page.locator('.span-figure .chip-readout')).toContainText('Page 2 · offset 0');
  await action(page,'Animate result').click();
  await entry(page).fill('2');
  await player(page).getByLabel('Comparison page offset',{exact:true}).fill('0');
  await expect(B(page).locator('.trial-answer')).toContainText('2 bytes · 1 page');
  await accessible(page);
  await action(page,'Apply B and simulate').click();
  await expect(page.locator('.span-figure .chip-readout')).toContainText('Page 1 · offset 1');
  await action(page,'Change inputs').click();
  await expect(offset).toHaveValue('0');
  await expect(page.getByRole('textbox',{name:'byte length'})).toHaveValue('2');
  await action(page,'Reference page offset · 4080').click();
  await expect(offset).toHaveValue('4080');
});

test('two simulations share a clock and compare exact byte counts without changing the draft',async({page})=>{
  await page.addInitScript({path:axePath});
  await startAtlas(page);
  await page.locator('.lab-actions .primary').click();
  const code=page.locator('.cm-content');
  const before=await code.innerText();
  const prior=page.url();
  await action(page,'Animate result').click();
  await action(page,'Pause').click();
  await expect(player(page).getByRole('button',{name:'Input'})).toHaveAttribute('aria-current','step');
  await action(page,'Next step').click();
  await expect(player(page).getByRole('button',{name:'Call'})).toHaveAttribute('aria-current','step');
  await speed(page).selectOption('2');
  await action(page,'Play').click();
  await expect(player(page).getByRole('button',{name:'Replay'})).toBeVisible();
  await expect(player(page).locator('[data-trial=A] .trial-answer')).toContainText('32 bytes read');
  await expect(B(page)).toContainText('96 of 256 bytes read');
  await accessible(page);
  await entry(page).fill('513');
  await expect(player(page).getByRole('alert')).toContainText('B still shows 256');
  await expect(action(page,'Apply B and simulate')).toBeDisabled();
  await entry(page).fill('95');
  await expect(B(page)).toContainText('95 bytes read · 1 remains');
  await expect(B(page).locator('.byte-slots [data-target=true][data-used=true]')).toHaveCount(12);
  await expect(player(page).locator('.trial-caption')).toContainText('Same status, different output');
  await expect(page).toHaveURL(prior);
  await page.keyboard.press('Escape');
  await expect(action(page,'Animate result')).toBeFocused();
  expect(await code.innerText()).toBe(before);
  await action(page,'Animate result').click();
  await entry(page).fill('97');
  await action(page,'Apply B and simulate').click();
  await expect(player(page)).not.toBeVisible();
  await expect(code).toContainText('requested = 97');
  await expect(page.locator('.lab-result')).toContainText('96 of 97 bytes read');
  await expect(page.locator('.lab-output')).toBeFocused();
  await page.locator('[data-action=model]').click();
  await expect(page.locator('.numeric-choice')).toHaveValue('97');
  await action(page,'Animate result').click();
  await player(page).getByRole('button',{name:'Result',exact:true}).click();
  await B(page).getByRole('button',{name:/Inspect/}).click();
  await expect(page.locator('#dossier-title')).toBeFocused();
  await expect(page.locator('.numeric-choice')).toHaveValue('97');
});

test('a manual comparison of sharing choices remains accessible at phone width',async({page})=>{
  await page.addInitScript({path:axePath});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width:320,height:720});
  await startAtlas(page,'file-open');
  await page.locator('.pane-switcher button').nth(3).click();
  await page.locator('.sim-actions .primary').click();
  await action(page,'Animate result').click();
  await expect(action(page,'Play')).toBeDisabled();
  await expect(speed(page)).toBeDisabled();
  await action(page,'Next step').click();
  await action(page,'Next step').click();
  await expect(B(page).locator('.readers')).toContainText('Blocked');
  await action(page,'Next step').click();
  await accessible(page);
  expect(await player(page).locator('.trial-figure').first().evaluate(figure=>figure.getAnimations({subtree:true}).length)).toBe(0);
  await player(page).getByRole('button',{name:'Share read'}).click();
  await expect(action(page,'Apply B and simulate')).toBeDisabled();
  await player(page).getByRole('button',{name:'Exclusive'}).click();
  await action(page,'Apply B and simulate').click();
  await expect(page.locator('.sim-status')).toContainText('blocked while open');
  await expect(page.locator('.sharing button').last()).toHaveAttribute('aria-pressed','true');
});

test('a model comparison lets a learner investigate either diagram and open the underlying evidence',async({page})=>{
  await page.addInitScript({path:axePath});
  await openPublished(page, '/#/explore/workflow.painting');
  await page.locator('[data-action=model]').click();
  await page.locator('.lab-actions .primary').click();
  await action(page,'Animate result').click();
  await player(page).getByRole('button',{name:'Result',exact:true}).click();
  const first=player(page).locator('[data-trial=A] .probe-result');
  const prior=await first.innerText();
  await B(page).getByLabel('Probe a pixel').focus();
  await page.keyboard.press('ArrowRight');
  await expect(B(page).locator('.probe-result')).toContainText('(101, 50)');
  expect(await first.innerText()).toBe(prior);
  await accessible(page);
  await player(page).getByRole('button',{name:'Example evidence'}).click();
  await expect(page.locator('.dossier .citation').first()).toContainText('Microsoft Learn');
});
