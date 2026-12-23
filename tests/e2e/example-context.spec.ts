import {expect,test,type Page} from '@playwright/test';
import {openPublished,startAtlas} from './navigation';

const code=(page:Page)=>page.locator('#study-inspector').getByRole('tab',{name:'Code',exact:true});
const pane=(page:Page)=>page.locator('#dossier-tab');
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});

for(const width of [1366,320]){
  test('compares calls for one component, keeps both drafts and follows the current role at '+width+'px',async({page})=>{
    await page.setViewportSize({width:1366,height:768});
    await startAtlas(page);
    const top=page.locator('#top');
    await expect(top).toHaveAttribute('data-topic-id','workflow.windows');
    await button(page,'Plain editor').click();
    const draft=page.locator('#workpad .plain-editor');
    await draft.fill('private unfinished read');
    await page.setViewportSize({width,height:768});
    if(width<1200)await button(page,'Dossier').click();
    await code(page).press('Enter');
    const block=pane(page).locator('.example-context');
    const related=pane(page).locator('.other-examples');
    const filter=related.getByRole('searchbox');
    const select=(topic:string)=>related.locator('[data-code-topic="workflow.'+topic+'"]');
    await expect(block).toContainText('ReadFile');
    await expect(block).toContainText('In trace');
    await expect(block).toContainText('An Ntdll service entry');
    await expect(pane(page).locator('pre')).toHaveText('private unfinished read');
    await related.locator('summary').press('Enter');
    await filter.fill('absent call');
    await expect(related.getByRole('status')).toContainText('No matching example');
    await filter.fill('querysystemtime');
    await expect(select('native')).toContainText('In trace');
    await select('native').press('Enter');
    await expect(top).toHaveAttribute('data-topic-id','workflow.native');
    await expect(page.locator('#dossier-title')).toBeFocused();
    await expect(page.locator('#dossier-title')).toBeInViewport();
    await expect(page.locator('#dossier-title')).toHaveText('NTDLL.DLL');
    await expect(block).toContainText('NtQuerySystemTime');
    await expect(block).toContainText('Ntdll provides the native routine');
    await expect(pane(page).locator('pre')).toContainText('NtQuerySystemTime');
    await button(page,'Open simulator').click();
    await draft.fill('private native draft');
    if(width<1200)await button(page,'Dossier').click();
    await code(page).click();
    await related.locator('summary').press('Enter');
    await expect(select('windows')).toContainText('Edited');
    await select('windows').press('Enter');
    await expect(pane(page).locator('pre')).toHaveText('private unfinished read');
    await related.locator('summary').press('Enter');
    await expect(select('native')).toContainText('Edited');
    await filter.fill('map wait');
    await expect(select('native-wait')).toContainText('Map only');
    await select('native-wait').press('Enter');
    await expect(block).toContainText('outside its reference trace');
    await expect(block.getByRole('button',{name:/Trace step/})).toHaveCount(0);
    await expect(block.getByRole('button').last()).toHaveText(/→/);
    await related.locator('summary').press('Enter');
    await select('native').click();
    await expect(pane(page).locator('pre')).toHaveText('private native draft');
    await block.getByRole('button',{name:'Trace step 3'}).press('Enter');
    await expect(top).toHaveAttribute('data-pane','trace');
    await expect(page.locator('#workpad [data-action=trace]')).toBeFocused();
    expect(page.url()).not.toContain('private');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(0);
  });
}

test('revisits two distinct I/O manager events from the code explanation and opens the matching evidence',async({page})=>{
  await page.setViewportSize({width:1366,height:768});
  await openPublished(page, '/#/explore/component.io-manager?workflow=workflow.file-open&view=layer.overview');
  await expect(page.locator('#dossier-title')).toHaveText('I/O Manager');
  await code(page).click();
  const box=page.getByRole('region',{name:'Component in this example'});
  const visits=box.getByRole('combobox',{name:'Visit in this example'});
  await expect(visits.locator('option')).toHaveCount(2);
  await visits.selectOption('0');
  await expect(box).toContainText('object handling');
  await visits.selectOption('1');
  await expect(box).toContainText('on the device');
  await box.getByRole('button',{name:'Step evidence'}).click();
  await expect(page.getByRole('tab',{name:'Sources',exact:true})).toHaveAttribute('aria-selected','true');
  await expect(page.locator('#dossier-title')).toBeFocused();
  await expect(pane(page)).toContainText('Sources and evidence');
});

for(const width of [1366,320]){
  test('previews the edited value in another language and selects exactly that range at '+width+'px',async({page})=>{
    await page.setViewportSize({width:1366,height:768});
    await startAtlas(page);
    const top=page.locator('#top');
    await expect(top).toHaveAttribute('data-topic-id','workflow.windows');
    await button(page,'Plain editor').click();
    const draft=page.locator('#workpad .plain-editor');
    const original=await draft.inputValue();
    const edited=original.replace('requested = 32','requested = 117');
    expect(edited).not.toBe(original);
    await draft.fill(edited);
    await page.setViewportSize({width,height:768});
    await page.keyboard.press('Control+k');
    const search=page.getByRole('combobox',{name:'Search the atlas'});
    await search.fill('ReadFile in Rust');
    await expect(page.locator('#search-results [role=option]').first()).toContainText('Code preview · Rust');
    await search.press('Enter');
    const snippet=pane(page).locator('.example-snippet');
    await expect(snippet).toContainText('Mapped from your Python editor');
    await expect(snippet.locator('[data-mark=input]')).toHaveText('117');
    await expect(snippet.locator('[data-mark=call]')).toHaveText('ReadFile');
    await expect(draft).toHaveValue(edited);
    await snippet.getByRole('button',{name:'Select bytes requested in the Rust editor, line 4'}).press('Enter');
    await expect(top).toHaveAttribute('data-pane','simulation');
    await expect(draft).toBeFocused();
    await expect(draft).toHaveValue(/let mut buf/);
    const selection=()=>draft.evaluate((e:HTMLTextAreaElement)=>e.value.slice(e.selectionStart,e.selectionEnd));
    await expect.poll(selection).toBe('117');
    await page.keyboard.type('83');
    if(width<1200)await button(page,'Dossier').click();
    await expect(snippet.locator('[data-mark=input]')).toHaveText('83');
    await snippet.locator('[data-jump=call]').click();
    await expect.poll(selection).toBe('ReadFile');
    await expect(draft).toHaveValue(/as_mut_ptr\(\), 83,/);
    await draft.fill('unfinished Rust code');
    await page.keyboard.press('Control+k');
    await search.fill('ReadFile in C#');
    await search.press('Enter');
    await expect(snippet).toContainText('Starter only');
    await expect(snippet.locator('[data-jump]')).toHaveCount(0);
    await button(page,'Open simulator').click();
    await button(page,'Cancel').click();
    await expect(draft).toHaveValue('unfinished Rust code');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(0);
  });
}

test('a new focus in a related example survives the first paint and activates its own trace',async({page})=>{
  await page.setViewportSize({width:1366,height:768});
  await startAtlas(page);
  await code(page).press('Enter');
  const related=pane(page).locator('.other-examples');
  await related.locator('summary').press('Enter');
  await related.getByRole('searchbox').fill('native');
  await related.locator('[data-code-topic="workflow.native"]').evaluate(async choice=>{
    (choice as HTMLButtonElement).click();
    await Promise.resolve();
    // A screen reader can move straight to a newly mounted control before
    // the next paint without a pointer event or a keydown in the document.
    const trace=document.querySelector<HTMLButtonElement>('.example-context .actions button');
    if(!trace?.textContent?.includes('Trace step 3'))throw Error('Missing step');
    trace.focus();
    await new Promise(resolve=>requestAnimationFrame(resolve));
  });
  const step=pane(page).getByRole('button',{name:'Trace step 3',exact:true});
  await expect(step).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#top')).toHaveAttribute('data-pane','trace');
  await expect(page.locator('#workpad [data-action=trace]')).toBeFocused();
});
