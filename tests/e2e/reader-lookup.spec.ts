import { expect, test, type Page, type Locator } from '@playwright/test';
import { createRequire } from 'node:module';

import {startAtlas} from './navigation';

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

async function selectWords(node:Locator,words:string){
  return node.evaluate((element,phrase)=>{
    const read=document.createTreeWalker(element,NodeFilter.SHOW_TEXT);
    while(read.nextNode()){
      const text=read.currentNode;
      const offset=text.textContent?.indexOf(phrase)??-1;
      if(offset<0)continue;
      const selection=window.getSelection();
      const range=document.createRange();
      range.setStart(text,offset);range.setEnd(text,offset+phrase.length);
      selection?.removeAllRanges();selection?.addRange(range);
      return selection?.toString();
    }
    return '';
  },words);
}

for(const width of [320,1366]){
  test('a selected phrase opens a sourced reader and returns to the same sentence at '+width,async({page})=>{
    test.setTimeout(71000);
    await page.setViewportSize({width,height:width===320?680:768});
    await page.addInitScript({path:axePath});
    await startAtlas(page);
    await action(page,'Read article').click();
    const control=action(page,'Look up in article');
    const menu=page.getByRole('combobox',{name:'Article section'});
    const reader=page.getByRole('dialog',{name:'Article lookup'});
    const find=reader.getByRole('searchbox');
    const word=reader.locator('#lookup-word');
    const selectors=reader.getByRole('combobox',{name:'Kinds of entries'});
    const position=()=>page.locator('#reading-step-3').evaluate(el=>el.getBoundingClientRect().top);
    await menu.selectOption('step-3');
    await expect(page.locator('#reading-step-3')).toBeInViewport();
    await fits(page);
    const before=await position();
    const url=page.url();
    expect(await selectWords(page.locator('.reading-path li').nth(3).locator('p'),'a request packet')).toBe('a request packet');
    // The sticky button is already in view. Locator.click can scroll before
    // dispatching pointerdown and clear the user's original selection.
    const box=await control.boundingBox();
    if(!box)throw new Error('Article toolbar unavailable');
    await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
    await expect(find).toHaveValue('a request packet');
    await expect(find).toBeFocused();
    await expect(reader.locator('.lookup-card')).toContainText('Step 4');
    await expect(reader.locator('.lookup-card p mark')).toHaveText('a request packet');
    await reader.locator('summary').click();
    await expect(reader.locator('.lookup-proof')).toContainText('source-linked');
    await expect(reader.locator('.lookup-proof')).toContainText('Independent review pending');
    const link=reader.locator('a').first();
    await expect(link).toHaveAttribute('href',/^https:\/\/learn.microsoft.com\//);
    await expect(link).toHaveAttribute('rel','noopener noreferrer');
    await expect(link).toHaveAttribute('referrerpolicy','no-referrer');
    await fits(page);
    await accessibility(page);
    await expect.poll(()=>reader.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
    await find.fill('ReadFile');
    await expect(word).toHaveText('ReadFile');
    await expect(reader.locator('.lookup-at')).toContainText('API · This article');
    await find.press('ArrowDown');
    await expect(reader.locator('.lookup-at')).toContainText('Term ·');
    await find.press('ArrowUp');
    await find.press('Enter');
    await expect(word).toBeFocused();
    await selectors.selectOption('Term');
    await expect(reader.locator('.lookup-at')).toContainText('Term');
    await action(page,'This article only').click();
    await expect(reader.getByRole('status')).toHaveText('No matches');
    await action(page,'Reset').click();
    await expect(find).toHaveValue('');
    await expect(find).toBeFocused();
    await action(page,'Next page of matches').click();
    await expect(reader.locator('ol')).toHaveAttribute('start','6');
    await action(page,'Previous page of matches').click();
    await expect(reader.locator('ol')).toHaveAttribute('start','1');
    await find.fill('CanUseDocument');
    await expect(reader.locator('.lookup-fiction')).toBeVisible();
    await find.fill('privatePhrase9421');
    await expect(reader.getByRole('status')).toHaveText('No matches');
    await expect(page).toHaveURL(url);
    await find.press('Escape');
    await expect(reader).toHaveCount(0);
    await expect(control).toBeFocused();
    await expect.poll(async()=>Math.abs(before-await position())).toBeLessThan(4);
    await expect(menu).toHaveValue('step-3');
    await expect(page.locator('#article [aria-current=step]')).toHaveId('reading-step-0');
    expect(await page.evaluate(()=>JSON.stringify(localStorage))).not.toContain('privatePhrase9421');
    await expect(page).toHaveURL(url);
  });
}

test('the article F2 shortcut resolves a named field, a glossary entry, and a shared component',async({page})=>{
  await page.setViewportSize({width:1366,height:800});
  await startAtlas(page);
  await action(page,'Read article').click();
  const read=page.locator('#article');
  const input=page.getByRole('dialog').getByRole('searchbox');
  const menu=page.getByRole('combobox',{name:'Article section'});
  await read.focus();
  expect(await selectWords(read.locator('.reading-answer'),'file cursor')).toBe('file cursor');
  await page.keyboard.press('F2');
  await expect(input).toHaveValue('file cursor');
  await expect(page.locator('#lookup-word')).toHaveText('hFile');
  await input.fill('nNumberOfBytesToRead');
  await action(page,'Call reference').click();
  const api=page.locator('#api-reference');
  await expect(api).toBeFocused();
  await expect(api.locator('.argument-title code')).toHaveText('nNumberOfBytesToRead');
  await page.goBack();
  await menu.selectOption('glossary');
  const term=page.locator('[data-term="glossary.windows.2"]');
  await term.press('F2');
  await expect(input).toHaveValue('System call');
  await expect(page.locator('#lookup-word')).toHaveText('System call');
  await page.keyboard.press('Escape');
  await expect(term).toBeFocused();
  await term.press('F2');
  await input.fill('byte_offset');
  await page.getByRole('dialog').getByRole('combobox').selectOption('Term');
  await action(page,'Read in context').click();
  const destination=page.locator('[data-term="glossary.io-buffers.2"]');
  await expect(destination).toBeFocused();
  await expect(destination).toBeInViewport();
  await expect.poll(()=>destination.evaluate(el=>el.getBoundingClientRect().top-
    (document.querySelector('.read-place')?.getBoundingClientRect().bottom??0))).toBeGreaterThan(0);
  await destination.press('F2');
  await input.fill('NTDLL.DLL');
  await action(page,'Show on map').click();
  await expect(page.locator('#architecture-workspace')).toBeFocused();
  await expect(page.locator('#dossier-title')).toHaveText('NTDLL.DLL');
});

test('the article shortcut ignores editors and unapproved text selections',async({page})=>{
  await page.setViewportSize({width:1366,height:768});
  await startAtlas(page);
  await action(page,'Read article').click();
  const control=action(page,'Look up in article');
  const search=page.locator('#global-search');
  await search.fill('privatePhrase93');
  await search.press('F2');
  await expect(page.getByRole('dialog',{name:'Article lookup'})).toHaveCount(0);
  await search.press('Escape');
  await control.focus();
  expect(await selectWords(page.locator('#article .reading-intro > small').first(),'Architecture Explorer')).toBe('Architecture Explorer');
  await control.click();
  await expect(page.getByRole('dialog').getByRole('searchbox')).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(control).toBeFocused();
});

test('a passage opens its actual article section without advancing the trace',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await startAtlas(page,'file-open');
  await action(page,'Read article').click();
  const lookup=action(page,'Look up in article');
  await lookup.press('Enter');
  const modal=page.getByRole('dialog',{name:'Article lookup'});
  await modal.getByRole('combobox').selectOption('Passage');
  await modal.getByRole('searchbox').fill('a request packet');
  await modal.getByRole('button',{name:'Read step 4',exact:true}).click();
  const step=page.locator('#reading-step-3');
  await expect(step).toBeFocused();
  await expect(step).toBeInViewport();
  await expect(page.locator('#article [aria-current=step]')).toHaveId('reading-step-0');
  await lookup.press('Enter');
  await modal.getByRole('combobox').selectOption('Passage');
  await modal.getByRole('searchbox').fill('Request 95');
  await modal.getByRole('button',{name:'Read experiment',exact:true}).click();
  await expect(page.locator('#reading-experiment')).toBeFocused();
  await expect(page.locator('#reading-experiment')).toBeInViewport();
  await expect(page.locator('#article [aria-current=step]')).toHaveId('reading-step-0');
});
