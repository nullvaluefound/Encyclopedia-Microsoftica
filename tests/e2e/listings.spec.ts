import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { Listing } from '../../src/domain/content/catalog-schema.ts';
import { createRequire } from 'node:module';
import { startAtlas as home } from './navigation';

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

async function dialogFits(page:Page){
  await fits(page);
  expect(await page.locator('dialog[open]').evaluateAll(nodes=>nodes.map(node=>node.scrollWidth-node.clientWidth).filter(x=>x>1))).toEqual([]);
  expect(await page.locator('dialog[open] button:visible').evaluateAll(nodes=>nodes.filter(node=>node.scrollWidth-node.clientWidth>1)
    .map(n=>n.textContent))).toEqual([]);
}

const listings:Listing[]=JSON.parse(readFileSync(new URL('../../content/packs/windows/listings.json',import.meta.url),'utf8'));
const languages={c:'C++',csharp:'C#',rust:'Rust',python:'Python',powershell:'PowerShell'};
async function find(page:Page,query:string){
  const input=page.getByRole('combobox',{name:'Search the atlas'});
  await input.fill(query);
  await expect(page.getByRole('option').first()).toContainText('Complete example');
  await input.press('Enter');
  await expect(page.locator('.listing-reader')).toBeVisible();
}

test('a new keyboard search takes priority over queued editor focus',async({page})=>{
  await home(page);
  await action(page,'Plain editor').click();
  await page.locator('.plain-editor').fill('local example draft');
  await find(page,'complete ReadFile example in Rust');
  await page.getByRole('button',{name:/Try 256 bytes/}).click();
  await action(page,'Open my draft').evaluate(async button=>{
    // Deliver the shortcut between React closing the dialog and the next paint.
    (button as HTMLButtonElement).click();
    await Promise.resolve();
    document.dispatchEvent(new KeyboardEvent('keydown',{key:'k',ctrlKey:true,bubbles:true}));
    await new Promise(resolve=>requestAnimationFrame(resolve));
  });
  const input=page.getByRole('combobox',{name:'Search the atlas'});
  await expect(input).toBeFocused();
  await page.keyboard.type('ReadFile');
  await expect(input).toHaveValue('ReadFile');
  await expect(page.getByRole('option').first()).toBeVisible();
  await expect(page.locator('.plain-editor')).toHaveValue('local example draft');
});

for(const width of [1366,320]){
  test('compare a Windows program with a simulated run without losing edits at '+width,async({page})=>{
    test.setTimeout(90000);
    await page.addInitScript({path:axePath});
    await page.setViewportSize({width:1366,height:768});
    await home(page);
    await action(page,'Plain editor').click();
    const draft=page.locator('.plain-editor');
    await draft.fill('local example draft');
    await page.setViewportSize({width,height:width===320?640:768});
    await find(page,'C++ complete ReadFile example');
    const reader=page.locator('.listing-reader');
    await expect(reader.locator('.listing-file')).toContainText('windows.cpp');
    await expect(reader.locator('.listing-steps button').first()).toHaveAttribute('aria-current','step');
    await dialogFits(page);
    await accessibility(page);
    const step=reader.getByRole('button',{name:'Next step'});
    await step.click();
    await expect(reader.locator('.listing-narration')).toContainText('Create the pipe');
    await reader.locator('.listing-steps button').last().click();
    await expect(reader.locator('.listing-narration')).toContainText('Read and close');
    await expect(reader.locator('[data-active=true]')).toContainText('ReadFile');
    await reader.locator('.listing-citations summary').click();
    await expect(reader.locator('a[href*="nf-fileapi-readfile"]')).toBeVisible();
    await reader.getByRole('button',{name:'Rust',exact:true}).click();
    await expect(reader.locator('.listing-file')).toContainText('windows.rs');
    await expect(reader.locator('[data-active=true]')).toContainText('ReadFile');
    const wrap=reader.getByRole('button',{name:'Wrap'});
    await wrap.click();
    await expect(wrap).toHaveAttribute('aria-pressed','false');
    await dialogFits(page);
    const take=reader.getByRole('button',{name:/Try 256 bytes/});
    await take.click();
    const confirm=page.getByRole('dialog',{name:/Keep your draft/});
    await expect(page.locator('dialog[open]')).toHaveCount(1);
    await expect(page.locator('dialog dialog')).toHaveCount(0);
    await expect(confirm).toContainText('Python draft');
    await expect(confirm.locator('pre')).toContainText('256');
    await dialogFits(page);
    await accessibility(page);
    await page.keyboard.press('Escape');
    await expect(take).toBeFocused();
    await take.press('Enter');
    await action(page,'Open my draft').click();
    await expect(draft).toHaveValue('local example draft');
    await expect(draft).toBeFocused();
    await find(page,'complete ReadFile example in Rust');
    await expect(reader.locator('.listing-file')).toContainText('windows.rs');
    await take.click();
    await action(page,'Replace with 256 bytes').click();
    await expect(draft).toHaveValue(/256/);
    await expect(page.locator('#workpad').getByRole('tab',{name:'Rust'})).toHaveAttribute('aria-selected','true');
    await expect(page.locator('.lab-result')).toHaveCount(0);
    await page.locator('.lab-actions .primary').click();
    await expect(page.locator('.lab-result')).toContainText('96');
    const recording=page.locator('.recorded-result');
    await expect(recording).toContainText('256 -> 96');
    await recording.click();
    await expect(reader.locator('.listing-file')).toContainText('windows.rs');
    await expect(reader.locator('[data-match=true] code')).toHaveText('256 -> 96');
    await page.keyboard.press('Escape');
    await expect(recording).toBeFocused();
    await find(page,'complete ReadFile example in Python');
    await take.click();
    await expect(confirm).toContainText('Rust draft');
    await action(page,'Open my draft').click();
    await expect(page.locator('.lab-result')).toContainText('96');
    await draft.fill((await draft.inputValue()).replace('256','123'));
    await expect(recording).toHaveCount(0);
    await page.locator('.lab-actions .primary').click();
    await expect(page.locator('.lab-result')).toContainText('96');
    await expect(recording).toHaveCount(0);
  });
}

for(let first=0;first<listings.length;first+=6){
test('verify complete source lines and recorded outputs, group '+(1+first/6),async({page})=>{
  test.setTimeout(110000);
  await page.setViewportSize({width:1366,height:768});
  await home(page);
  await action(page,'Guided labs').first().click();
  await page.locator('.browse-listings').click();
  const reader=page.locator('.listing-reader');
  const field=reader.getByRole('searchbox',{name:'Find a complete example'});
  await expect(reader.locator('[data-listing]')).toHaveCount(listings.length);
  await field.fill('anonymous matches none');
  await expect(reader.locator('[data-listing]')).toHaveCount(0);
  await reader.getByRole('button',{name:'Clear search'}).click();
  await field.fill('ReadFile');
  await expect(reader.locator('[data-listing]')).toHaveCount(1);
  await field.fill('');
  const source=reader.locator('.listing-code pre');
  for(const item of listings.slice(first,first+6)){
    const opener=reader.locator('[data-listing="workflow.'+item.topic+'"]');
    await opener.click();
    await expect(reader.locator('.listing-head h3')).toContainText(item.title);
    await expect(reader.locator('.listing-results li code')).toHaveText(item.results.map(r=>r.text));
    for(const [key,name] of Object.entries(languages)){
      const blocks=item.code[key as keyof typeof languages];
      await reader.getByRole('button',{name,exact:true}).click();
      const text=blocks.join('\n')+'\n';
      expect(await source.textContent()).toBe(text);
      await reader.getByRole('button',{name:'Select all'}).click();
      // Chromium and WebKit can omit the final LF when converting a selection to plain text.
      const selected=await page.evaluate(()=>getSelection()?.toString().replaceAll('\r\n','\n'));
      expect([text,text.slice(0,-1)]).toContain(selected);
      expect(await page.evaluate(()=>getSelection()?.getRangeAt(0).cloneContents().textContent)).toBe(text);
    }
    await reader.getByRole('button',{name:'All examples'}).click();
    await expect(opener).toBeFocused();
  }
});
}

test('launch the current listing from the inspector, API, guide and reference index',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await home(page);
  const reader=page.locator('.listing-reader');
  await page.locator('.dossier').getByRole('tab',{name:'Code'}).click();
  await page.locator('.dossier .open-listing').click();
  await expect(reader.locator('.listing-file')).toContainText('windows.py');
  await reader.getByRole('button',{name:'API reference'}).click();
  await page.locator('#api-reference .open-listing').click();
  await expect(reader.locator('.listing-file')).toContainText('windows.py');
  await reader.getByRole('button',{name:'Show on map'}).click();
  await expect(page.locator('[data-region=main] .architecture')).toBeVisible();
  await action(page,'Code guide').click();
  await page.locator('dialog').getByRole('button',{name:'Call',exact:true}).click();
  await page.locator('dialog .open-listing').click();
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await expect(reader.locator('.listing-file')).toContainText('windows.py');
  await page.keyboard.press('Escape');
  await action(page,'Encyclopedia index').click();
  const index=page.getByRole('dialog');
  await index.getByRole('button',{name:'Sources',exact:true}).click();
  await index.getByLabel('Find a source').fill('ReadFile');
  await index.getByLabel('Cited by').selectOption('listing');
  await index.getByRole('button',{name:'Current topic',exact:true}).click();
  await index.locator('[data-source="source.atlas.read"] button').first().click();
  await index.getByRole('button',{name:/Complete example · Read program/}).first().click();
  await expect(reader.locator('.listing-file')).toContainText('windows.py');
});

for(const width of [1366,320]){
  test('compare two program stages, swap the simulator language and return at '+width,async({page})=>{
    test.setTimeout(80000);
    await page.addInitScript({path:axePath});
    await page.setViewportSize({width,height:width===320?620:768});
    await home(page);
    await find(page,'complete ReadFile example in Rust');
    const dialog=page.locator('.listing-reader');
    const pairing=dialog.getByRole('button',{name:'Compare languages'});
    const control=(name:string)=>dialog.getByRole('button',{name,exact:true});
    const pane=(key:string)=>dialog.locator('.listing-code[data-language="'+key+'"]');
    await pairing.press('Enter');
    const select=dialog.getByRole('combobox',{name:'Comparison language'});
    await expect(select).toHaveValue('c');
    await select.selectOption('python');
    await expect(dialog.locator('.listing-code')).toHaveCount(2);
    await control('Find call').press('Enter');
    await expect(dialog.locator('.listing-narration')).toContainText('Read and close');
    const item=listings.find(row=>row.topic==='windows');
    if(!item)throw Error('ReadFile program is missing.');
    for(const key of ['rust','python'] as const) {
      const a=pane(key);
      expect(await a.locator('pre').textContent()).toBe(item.code[key].at(-1)+'\n');
      await expect(a.locator('[data-invocation]')).toContainText('ReadFile(');
      expect(await a.locator('[data-invocation]').evaluate(line=>{
        const box=line.closest('.listing-scroll')?.getBoundingClientRect();
        const top=line.getBoundingClientRect().top;
        return !!box&&top>=box.top-1&&top<box.bottom;
      })).toBe(true);
    }
    await dialogFits(page);
    await accessibility(page);
    await control('Select step · Python').click();
    expect(await page.evaluate(()=>getSelection()?.getRangeAt(0).cloneContents().textContent)).toBe(item.code.python.at(-1)+'\n');
    await control('Full programs').click();
    await expect(control('Full programs')).toHaveAttribute('aria-pressed','true');
    await control('Previous step').press('Enter');
    await expect(dialog.locator('.listing-narration')).toContainText('Write the message');
    await control('Swap languages').press('Enter');
    await expect(dialog.locator('.listing-code').first()).toHaveAttribute('data-language','python');
    await expect(select).toHaveValue('rust');
    expect(await pane('python').locator('pre').textContent()).toBe(item.code.python.join('\n')+'\n');
    await control('Rust').click();
    await expect(select).toHaveValue('python');
    await expect(dialog.locator('.listing-code').first()).toHaveAttribute('data-language','rust');
    await expect(pane('rust').locator('[data-active=true]')).toContainText('WriteFile');
    await control('Wrap Rust').click();
    await expect(pane('rust').locator('.listing-scroll')).toHaveAttribute('data-wrap','false');
    await expect(pane('python').locator('.listing-scroll')).toHaveAttribute('data-wrap','true');
    await dialogFits(page);
    await control('Find call').click();
    await dialog.getByRole('button',{name:/Try 256 bytes/}).click();
    await expect(page.locator('#workpad').getByRole('tab',{name:'Rust'})).toHaveAttribute('aria-selected','true');
    await page.locator('.lab-actions .primary').click();
    await expect(page.locator('.recorded-result')).toContainText('256 -> 96');
  });
}

for(const width of [1366,320]){
  test('filters complete examples and explains a real difference with the reference at '+width,async({page})=>{
    test.setTimeout(90000);
    await page.addInitScript({path:axePath});
    await page.setViewportSize({width,height:width===320?640:768});
    await home(page);
    // Direct lookup also proves that the desired language survives an example change.
    await find(page,'complete PathIsSameRootW example in Python');
    const reader=page.locator('.listing-reader');
    const filter=reader.getByRole('combobox',{name:'Subject'});
    await action(page,'All examples').click();
    await expect(filter.locator('option')).toHaveCount(11);
    await filter.selectOption('devices');
    await expect(reader.locator('[data-listing]')).toHaveCount(1);
    await reader.locator('[data-listing="workflow.io-buffers"]').click();
    await expect(reader.locator('.listing-caption')).toContainText('local page calculation');
    await dialogFits(page);
    await action(page,'All examples').click();
    await expect(filter).toHaveValue('devices');
    await filter.selectOption('infrastructure');
    await reader.getByRole('searchbox').fill('UNC roots');
    await expect(reader.locator('[data-listing]')).toHaveCount(2);
    await reader.getByRole('searchbox').fill('UNC root comparison');
    const opener=reader.locator('[data-listing="workflow.unc-compare"]');
    await expect(reader.locator('[data-listing]')).toHaveCount(1);
    await opener.click();
    await expect(reader.locator('.listing-results')).toContainText('2 -> TRUE');
    await expect(reader.locator('.listing-difference')).toContainText('Simulator differs · 2 -> FALSE');
    const proof=reader.locator('.listing-proof');
    await proof.locator('summary').click();
    await expect(proof).toContainText('Windows x64 build 10.0.26300');
    await expect(proof).toContainText('CPython');
    await expect(proof.locator('code')).toHaveText(/^[a-f0-9]{64}$/);
    await reader.getByRole('button',{name:'Compare languages',exact:true}).click();
    await expect(proof.locator('code')).toHaveCount(2);
    await accessibility(page);
    await dialogFits(page);
    await reader.getByRole('button',{name:/Try Bare first/}).click();
    await page.locator('.lab-actions .primary').click();
    await expect(page.locator('.lab-result')).toContainText('FALSE · bare first share');
    const record=page.locator('.recorded-result');
    await expect(record).toContainText('2 -> TRUE');
    await expect(record).toContainText('Simulator differs · 2 -> FALSE');
    await fits(page);
    await record.click();
    await expect(reader.locator('[data-match=true] .listing-difference')).toContainText('tested build');
    await dialogFits(page);
  });
}
