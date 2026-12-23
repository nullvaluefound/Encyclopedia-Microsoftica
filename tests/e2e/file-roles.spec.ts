import {startAtlas} from './navigation';
import { test, expect, type Page } from '@playwright/test';
import { createRequire } from 'node:module';

const axePath=createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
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

async function fits(page:Page){
  await expect(button(page,'Close')).toBeInViewport();
  await expect.poll(()=>page.locator('dialog[open]').evaluate(dialog=>{
    const controls=dialog.querySelectorAll('button,summary,select,input,a');
    return {
      overflow:dialog.scrollWidth-dialog.clientWidth,
      small:[...controls].filter(control=>{
        const {width,height}=control.getBoundingClientRect();
        return control.getClientRects().length&&Math.min(width,height)<43.9;
      }).map(control=>control.textContent?.slice(0,20)),
    };
  })).toEqual({overflow:0,small:[]});
}

for(const width of [1366,320]){
  test('follows a header to the exact call and returns to the search and draft at '+width+'px',async({page})=>{
    await page.addInitScript({path:axePath});
    await page.setViewportSize({width:1366,height:768});
    await startAtlas(page);
    await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.windows');
    await button(page,'Plain editor').click();
    const editor=page.locator('.plain-editor');
    await editor.fill((await editor.inputValue()).replace('32\n','113\n'));
    await page.setViewportSize({width,height:768});
    const input=page.locator('#global-search');
    await input.fill('"C:\\SampleOnly\\Include\\FileAPI.H"');
    await input.press('Enter');
    const detail=page.locator('.module-detail');
    await expect(detail.locator('h3')).toHaveText('fileapi.h');
    await expect(detail.locator('h3')).toBeFocused();
    const filter=detail.getByLabel('Filter file examples');
    await filter.fill('ReadFile');
    await detail.getByLabel('Example type').selectOption('api');
    const read=detail.locator('.module-call[data-call="ReadFile"][data-topic="workflow.windows"]:not([data-operation])');
    const path=read.locator('.requirement-path');
    await path.locator('summary').press('Enter');
    await expect(path.locator('b')).toHaveText(['windows.h','fileapi.h','kernel32.lib','kernel32.dll']);
    await expect(path.locator('[aria-current] b')).toHaveText('fileapi.h');
    await fits(page);
    await accessibility(page);
    await path.getByRole('button',{name:/Include windows.h/i}).press('Enter');
    await expect(detail.locator('h3')).toHaveText('windows.h');
    await expect(detail.locator('.module-call').first()).toHaveAttribute('data-origin','true');
    await expect(detail.locator('.module-call').first()).toHaveAttribute('data-key','workflow.windows.');
    await button(page,'Back to fileapi.h').press('Enter');
    await expect(filter).toHaveValue('ReadFile');
    await expect(detail.getByLabel('Example type')).toHaveValue('api');
    await expect(path.locator('summary')).toBeFocused();
    await expect(path.locator('ol')).toBeVisible();
    await read.locator('.open-call').press('Enter');
    const api=page.locator('#api-reference');
    await expect(api).toBeFocused();
    await api.locator('.requirement-path summary').click();
    await api.locator('.requirement-path').getByRole('button',{name:/Link kernel32.lib/i}).press('Enter');
    await expect(detail.locator('.module-call').first()).toHaveAttribute('data-call','ReadFile');
    await expect(detail.locator('h3')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(api.locator('.requirement-path').getByRole('button',{name:/Link kernel32.lib/i})).toBeFocused();
    await page.setViewportSize({width:1366,height:768});
    await expect(editor).toHaveValue(/requested = 113/);
    expect(page.url()).not.toContain('SampleOnly');
    expect(await page.evaluate(()=>JSON.stringify(localStorage))).not.toContain('SampleOnly');
  });

  test('finds an operation in local file results and returns from its requirements to the same palette at '+width+'px',async({page})=>{
    await page.setViewportSize({width:1366,height:768});
    await startAtlas(page);
    await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.windows');
    await button(page,'Plain editor').click();
    await page.setViewportSize({width,height:768});
    const input=page.locator('#global-search');
    await input.fill('SetFilePointerEx');
    await input.press('Alt+ArrowDown');
    await page.getByRole('button',{name:/This topic only/}).click();
    await page.getByRole('button',{name:/^Files · 4/}).click();
    const item=page.getByRole('option').filter({hasText:'windows.h'});
    await expect(item).toContainText('Lab call');
    await item.click();
    const active=page.locator('.module-call[data-origin]');
    await expect(active).toHaveAttribute('data-operation','seek');
    await active.locator('.open-call').click();
    await expect(page.getByLabel('Call palette')).toHaveValue('seek');
    await expect(page.getByLabel('Call palette')).toBeFocused();
    const program=page.getByLabel('Program editor',{exact:true});
    await program.fill('unsaved seek draft');
    const path=page.locator('.program-palette + .program-sources .requirement-path');
    await path.locator('summary').click();
    await expect(path.locator('b')).toHaveText(['windows.h','fileapi.h','kernel32.lib','kernel32.dll']);
    await fits(page);
    await path.getByRole('button',{name:/Declaration fileapi.h/}).click();
    await expect(page.locator('.module-detail h3')).toBeFocused();
    await expect(active).toHaveAttribute('data-operation','seek');
    await fits(page);
    await active.locator('.open-call').click();
    await expect(page.getByLabel('Call palette')).toHaveValue('seek');
    await expect(program).toHaveValue('unsaved seek draft');
  });
}

test('separates system data and installation images from drivers and follows the original link',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await startAtlas(page);
  const input=page.locator('#global-search');
  await input.fill('C:/sample-only/Winre.wim');
  await input.press('Enter');
  const detail=page.locator('.module-detail');
  await expect(detail.locator('h3')).toHaveText('Winre.wim');
  await expect(detail).toContainText('Windows image');
  await expect(detail.locator('.module-examples')).toHaveCount(0);
  await button(page,'install.wim').click();
  await expect(detail.locator('h3')).toHaveText('install.wim');
  await page.keyboard.press('Escape');
  await input.fill('Pagefile.sys');
  await input.press('Enter');
  await expect(detail.locator('h3')).toHaveText('pagefile.sys');
  await expect(detail).toContainText('System data');
  await button(page,'hiberfil.sys').click();
  await button(page,'Back to pagefile.sys').press('Enter');
  await expect(detail.locator('h3')).toBeFocused();
  await detail.locator('.file-edge').first().click();
  await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.vm-charge');
  await expect(page.locator('#dossier-title')).toHaveText('Compare system files');
  await expect(page.locator('#dossier-title')).toBeFocused();
});

test('opens the first matching API from its exact file use in a reference',async({page})=>{
  await startAtlas(page);
  await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.windows');
  await button(page,'Encyclopedia index').click();
  const index=page.getByRole('dialog');
  await index.getByRole('button',{name:'Sources',exact:true}).click();
  await index.getByLabel('Find a source').fill('ReadFile');
  await index.getByLabel('Cited by').selectOption('file');
  await index.getByRole('button',{name:'Current topic',exact:true}).click();
  await index.locator('[data-source="source.atlas.read"] button').first().press('Enter');
  const file=index.locator('[data-use="file.windows.h"] button');
  await expect(file).toContainText('Files for ReadFile');
  await file.press('Enter');
  await expect(index.locator('.module-detail h3')).toHaveText('windows.h');
  await expect(index.locator('.module-call').first()).toHaveAttribute('data-key','workflow.windows.');
  await index.locator('.module-call[data-origin] .open-call').click();
  await expect(page.locator('#api-reference')).toBeFocused();
});
