import {startAtlas} from './navigation';
import {expect,test,type Page} from '@playwright/test';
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

async function home(page:Page,width:number,manual=false){
  test.setTimeout(65000);
  await page.setViewportSize({width,height:width>825?768:740});
  await page.emulateMedia({reducedMotion:manual?'reduce':'no-preference'});
  await page.addInitScript({path:axePath});
  await startAtlas(page);
  await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.windows',{timeout:15000});
  const lab=page.getByRole('dialog',{name:'Interactive experiments'});
  const action=(name:string)=>lab.getByRole('button',{name,exact:true});
  const option=(name:string)=>lab.getByRole('combobox',{name,exact:true});
  const status=lab.getByRole('status');
  return {lab,action,option,status};
}


for(const width of [1366,320]){
  test('branch a memory example and keep charge, working set and faults distinct at '+width,async({page})=>{
    const {lab,action,option,status}=await home(page,width,true);
    await page.locator('.shortcut-lab').click();
    await page.locator('.course-browser .experiment-open').click();
    await option('Experiment').selectOption('memory');
    await expect(lab.locator('.vp-cells button')).toHaveCount(4);
    await expect(action('Play')).toHaveCount(0);
    const history=option('Memory step');
    const totals=lab.locator('.vp-totals b');
    const from=lab.getByLabel('Start byte',{exact:true});
    const count=lab.getByLabel('Byte count',{exact:true});
    const cells=lab.locator('.vp-cells button');
    await expect(history).toHaveValue('2');
    await expect(status).toContainText('Bytes 4,095 – 4,096 · Pages 0, 1');
    await expect(totals).toHaveText(['16 KiB','8 KiB','0 KiB','0']);
    await action('Step').press('Enter');
    await expect(totals).toHaveText(['16 KiB','8 KiB','8 KiB','2']);
    await action('Previous step').press('Enter');
    await expect(totals).toHaveText(['16 KiB','8 KiB','0 KiB','0']);
    await cells.nth(3).press('Enter');
    await action('Use page 3').click();
    await expect(from).toHaveValue('12288');
    await action('Touch').click();
    await expect(status).toContainText('Access prevented');
    await expect(history.locator('option')).toHaveCount(4);
    await expect(totals).toHaveText(['16 KiB','8 KiB','0 KiB','0']);
    await action('Commit').click();
    await action('Touch').click();
    await expect(totals).toHaveText(['16 KiB','12 KiB','4 KiB','1']);
    await action('Trim').click();
    await expect(totals).toHaveText(['16 KiB','12 KiB','0 KiB','1']);
    await expect(cells.nth(3)).toHaveAttribute('data-page','Trimmed');
    await action('Touch').click();
    await expect(status).toContainText('without a disk read');
    await expect(totals).toHaveText(['16 KiB','12 KiB','4 KiB','2']);
    await count.fill('4097');
    await expect(count).toHaveAttribute('aria-invalid','true');
    await expect(action('Commit')).toBeDisabled();
    await expect(action('Query page')).toBeEnabled();
    await from.fill('-1');
    await expect(action('Query page')).toBeDisabled();
    await expect(action('Release all')).toBeEnabled();
    await action('Release all').click();
    await expect(totals).toHaveText(['0 KiB','0 KiB','0 KiB','2']);
    await action('Empty').click();
    await expect(action('Step')).toBeDisabled();
    await action('Reserve + commit').click();
    await expect(totals).toHaveText(['16 KiB','16 KiB','0 KiB','0']);
    await action('Residency').click();
    await expect(totals).toHaveText(['16 KiB','16 KiB','4 KiB','2']);
    await action('Query').click();
    await expect(cells).toHaveCount(8);
    await expect(status).toContainText('MEM_RESERVE · 2 pages');
    await expect(lab.locator('.vp-inspect')).toContainText('8,192 bytes');
    await cells.nth(4).click();
    await expect(lab.locator('.vp-inspect')).toContainText('4,096 bytes');
    await expect.poll(()=>lab.evaluate(el=>el.scrollWidth-el.clientWidth)).toBe(0);
    await audit(page);
    await action('Cleanup').click();
    await expect(status).toContainText('Decommit · 2 pages');
    await expect(totals).toHaveText(['16 KiB','8 KiB','8 KiB','4']);
    await action('Reset').click();
    await expect(history).toHaveValue('2');
    await expect(lab.locator('.vp-feedback')).toContainText('Commit · 2 pages');
    await option('Related example').selectOption({label:'VirtualAlloc · Commit a range'});
    await option('Example language').selectOption('csharp');
    await expect(lab.locator('.exp-example pre')).toContainText('VirtualAlloc');
    await action('Open in editor').click();
    await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.vm-commit');
    await expect(page.getByRole('tab',{name:'C#',exact:true})).toHaveAttribute('aria-selected','true');
    await page.getByRole('button',{name:'Past two',exact:true}).click();
    await page.locator('.lab-jumps .experiment-open').click();
    await expect(status).toContainText('Commit · 3 pages');
    await expect(count).toHaveValue('4098');
    await expect(totals).toHaveText(['16 KiB','12 KiB','0 KiB','0']);
    await page.keyboard.press('Escape');
    await expect(page.locator('.lab-jumps .experiment-open')).toBeFocused();
  });
}

test('a pending phone map update respects a newer range selection before text is typed',async({page})=>{
  const {lab,action,option}=await home(page,320,true);
  await page.locator('.shortcut-lab').click();
  await page.locator('.course-browser .experiment-open').click();
  await option('Experiment').selectOption('memory');
  await expect(lab.locator('.vp-cells button')).toHaveCount(4);
  await lab.locator('.vp-cells button').first().click();
  await action('Use page 0').click();
  const count=lab.getByLabel('Byte count',{exact:true});
  await expect(count).toHaveValue('4096');
  await action('Touch').click();
  await expect(lab.locator('.vp-scene')).toBeFocused();
  // One activation followed by a focus command with no intervening
  // keystroke or pointer event. The scheduled jump must yield to it.
  await action('Trim').evaluate(async el=>{
    const button=el as HTMLButtonElement;
    const input=button.closest('.vp-tools')?.querySelectorAll('input')[1];
    if(!input)throw Error('Missing byte count');
    button.focus();
    button.click();
    input.focus();
    input.select();
    await new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
  });
  await expect(count).toBeFocused();
  expect(await count.evaluate((el:HTMLInputElement)=>[el.selectionStart,el.selectionEnd])).toEqual([0,4]);
  await page.keyboard.insertText('4097');
  await expect(count).toHaveValue('4097');
  await expect(count).toHaveAttribute('aria-invalid','false');
  await expect(lab.locator('.vp-range')).toContainText('Pages 0, 1');
  await lab.locator('.vp-cells button').nth(3).click();
  await action('Use page 3').click();
  await count.fill('4097');
  await expect(count).toHaveAttribute('aria-invalid','true');
  await expect(action('Commit')).toBeDisabled();
});
