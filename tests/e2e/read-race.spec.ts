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
  test('compare timeouts, late cancellation, byte ranges and tied completions at '+width,async({page})=>{
    const {lab,action,option,status}=await home(page,width,true);
    await page.locator('.shortcut-lab').click();
    await page.locator('.course-browser .experiment-open').click();
    await option('Experiment').selectOption('io');
    const facts=lab.locator('.rr-counters b');
    const offset=option('File offset');
    const length=option('Bytes requested');
    const wait=option('First wait (ms)');
    await expect(action('Play')).toHaveCount(0);
    await expect(status).toContainText('WAIT_TIMEOUT');
    await action('Poll').press('Enter');
    await expect(status).toContainText('ERROR_IO_INCOMPLETE');
    await action('Cancel wins').click();
    await expect(status).toContainText('TRUE · request accepted');
    await expect(facts).toHaveText(['Pending','○ Clear','Unknown','Held']);
    await action('Step').click();
    await expect(facts).toHaveText(['Aborted','✓ Set','Unknown','Held']);
    await action('Step').click();
    await expect(status).toContainText('ERROR_OPERATION_ABORTED');
    await action('Read wins').click();
    await expect(status).toContainText('TRUE · request accepted');
    await action('Signal at 18 ms').click();
    await expect(facts).toHaveText(['Success','✓ Set','Unknown','Held']);
    await action('Result at 18 ms').click();
    await expect(facts).toHaveText(['Success','✓ Set','8 B','Held']);
    await action('End').click();
    await expect(facts).toHaveText(['Success','Closed','8 B','Reusable']);
    await action('Too late').click();
    await expect(status).toContainText('ERROR_NOT_FOUND');
    await expect(facts).toHaveText(['Success','✓ Set','8 B','Held']);
    await option('Cancel at (ms)').selectOption('10');
    await option('Cancel delay (ms)').selectOption('8');
    await wait.selectOption('18');
    await expect(status).toContainText('8 B transferred');
    await expect(status).toContainText('GetOverlappedResultEx');
    await expect(lab.locator('.rr-ticks')).not.toContainText('Return');
    await offset.selectOption('32');
    await expect(wait).toBeDisabled();
    await expect(lab.locator('.rr-ticks button')).toHaveCount(3);
    await expect(status).toContainText('ERROR_HANDLE_EOF');
    await offset.selectOption('28');
    await length.selectOption('17');
    await action('Result at 18 ms').click();
    await expect(status).toContainText('4 B transferred');
    await expect(lab.locator('[data-read=true]')).toHaveCount(4);
    await expect(lab.locator('.exp-example')).toContainText('4 of 17 B · offset 28');
    if(width===320){
      await action('Back to timeline').click();
      await expect(lab.locator('.rr-stage')).toBeFocused();
      const clearance=()=>lab.evaluate(el=>{
        const header=el.querySelector('.bar')?.getBoundingClientRect().bottom??Infinity;
        const timeline=el.querySelector('.rr-stage')?.getBoundingClientRect().top??0;
        return timeline-header;
      });
      await expect.poll(clearance).toBeGreaterThanOrEqual(4);
    }
    await expect.poll(()=>lab.evaluate(el=>el.scrollWidth-el.clientWidth)).toBe(0);
    await audit(page);
    await option('Example language').selectOption('rust');
    await action('Open in editor').click();
    await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.overlapped-read');
    await expect(page.getByRole('tab',{name:'Rust',exact:true})).toHaveAttribute('aria-selected','true');
    await page.locator('.lab-actions .primary').click();
    await expect(page.locator('.lab-result')).toContainText('4 of 17 B · offset 28');
    await page.locator('.lab-jumps .experiment-open').click();
    await expect(offset).toHaveValue('28');
    await expect(length).toHaveValue('17');
    await offset.selectOption('21');
    await action('Open in editor').click();
    const prompt=page.getByRole('dialog',{name:'Keep your draft or load this example?'});
    await expect(prompt).toContainText('17 B at 21');
    await prompt.getByRole('button',{name:'Open my draft'}).click();
    await expect(page.locator('.lab-result')).toContainText('4 of 17 B · offset 28');
  });
}
test('start at the I/O Manager and link the wait with a custom duration to five languages',async({page})=>{
  const {lab,action,option,status}=await home(page,1366);
  await page.locator('#architecture-workspace [data-node-id="component.io-manager"]').first().click();
  await page.locator('#study-inspector .experiment-open').click();
  await expect(option('Experiment')).toHaveValue('io');
  await option('First wait (ms)').selectOption('17');
  await expect(status).toContainText('WAIT_TIMEOUT');
  await option('Related example').selectOption({label:'GetOverlappedResultEx'});
  for(const language of ['c','csharp','rust','python','powershell']){
    await option('Example language').selectOption(language);
    await expect(lab.locator('.exp-example pre')).toContainText('17');
    await expect(lab.locator('.exp-example')).toContainText('WAIT_TIMEOUT · 17 ms waited');
  }
  await action('Open in editor').click();
  await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.overlapped-timeout');
  await page.locator('.lab-jumps .experiment-open').click();
  await expect(option('First wait (ms)')).toHaveValue('17');
  await expect(status).toContainText('WAIT_TIMEOUT');
  await action('Play').click();
  await expect(action('Pause')).toBeVisible();
  await action('Pause').click();
  await action('End').click();
  await expect(status).toContainText('Retire this request');
  await expect(action('Replay')).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(page.locator('.lab-jumps .experiment-open')).toBeFocused();
});
