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
  const current=lab.locator('.cpu-track button[aria-current]');
  const status=lab.getByRole('status');
  return {lab,action,option,current,status};
}

for(const width of [1366,320]){
  test('compare two CPU schedules and follow a thread to its map at '+width,async({page})=>{
    const {lab,action,option,current,status}=await home(page,width,true);
    await page.locator('.shortcut-lab').click();
    await page.locator('.course-browser .experiment-open').click();
    await expect(page.locator('dialog[open]')).toHaveCount(1);
    await expect(action('Play')).toHaveCount(0);
    await expect(lab.locator('.cpu-time')).toContainText('14 CPU ticks14 elapsed');
    await expect(option('C wakes at tick')).toHaveValue('2');
    await expect(option('C wakes at tick').locator('option')).toHaveCount(9);
    await expect(option('Slice length').locator('option')).toHaveCount(3);
    await expect(lab.locator('.cpu-track button')).toHaveCount(14);
    await expect(status).toContainText('C cannot run until tick 2');
    if(width===320)await action('Show timeline').click();
    await current.press('ArrowRight');
    await current.press('ArrowRight');
    await expect(current).toBeFocused();
    await expect(current).toHaveAccessibleName('Tick 2 · CPU 0 · C');
    await expect(status).toContainText('C preempts A');
    await expect(lab.locator('.cpu-processes button').last()).toContainText('Base 8 · Now 10');
    await action('Pin schedule').click();
    await expect(action('Same assignments')).toBeDisabled();
    await option('C input boost').selectOption('0');
    await action('First change · 2').click();
    await expect(status).toContainText('Tick 2 → 3 · CPU 0 · A');
    await expect(status).toContainText('Pin · CPU 0 · C');
    await action('Swap').click();
    await expect(status).toContainText('C preempts A');
    await option('Logical CPUs').selectOption('2');
    await expect(lab.locator('.cpu-time')).toContainText('14 CPU ticks7 elapsed');
    await expect(action('First change · 0')).toBeEnabled();
    await current.press('End');
    await expect(current).toHaveAccessibleName(/Tick 6/);
    await expect(current).toBeInViewport({ratio:.95});
    await current.press('Home');
    await expect(current).toHaveAccessibleName(/Tick 0/);
    await option('C base').selectOption('16');
    await expect(option('C input boost')).toBeDisabled();
    await option('Slice length').selectOption('4');
    await option('C wakes at tick').selectOption('8');
    await action('End').click();
    await expect(status).toContainText('Tick 12 → 13');
    await expect(lab.locator('.cpu-track [aria-current]')).toBeInViewport({ratio:.9});
    await lab.locator('.exp-notes summary').click();
    await expect(lab.locator('.cpu-summary tbody tr')).toHaveCount(3);
    await expect.poll(()=>lab.evaluate(el=>el.scrollWidth-el.clientWidth)).toBe(0);
    await audit(page);
    await action('Reset').click();
    await action('Step').press('Enter');
    await action('Step').press('Enter');
    const link=action('Thread preemption');
    await expect(link).toBeVisible();
    await link.click();
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.priority-boost');
    await expect(page.locator('#dossier-title')).toHaveText('Thread preemption');
  });
}
test('inspect a schedule from the map, compare the related API in five languages and protect the live input',async({page})=>{
  const {lab,action,option,status}=await home(page,1440);
  await page.locator('#architecture-workspace [data-node-id="component.scheduler"]').first().click();
  const open=page.locator('#study-inspector .experiment-open');
  await open.press('Enter');
  await expect(status).toContainText('Tick 0');
  await option('Playback speed').selectOption('2');
  await action('Play').click();
  await expect(status).toContainText('Tick 1');
  await action('Pause').click();
  await action('Rotate').click();
  await expect(option('Slice length')).toHaveValue('2');
  await expect(status).toContainText('C is ready too');
  await action('Wait').click();
  await expect(option('C wakes at tick')).toHaveValue('4');
  await expect(status).toContainText('CPU 0 · B');
  const code=lab.locator('.exp-example');
  await option('A base').selectOption('9');
  for(const language of ['c','csharp','rust','python','powershell']){
    await option('Example language').selectOption(language);
    await expect(code.locator('pre')).toContainText('GetThreadPriority');
    await expect(code).toContainText('Example result · Above');
  }
  for(const call of ['GetThreadPriorityBoost','GetThreadTimes','GetProcessTimes']){
    await option('Related example').selectOption({label:call});
    await expect(code.locator('pre')).toContainText(call);
  }
  await option('Related example').selectOption('0');
  await action('Open in editor').click();
  await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.threads');
  await expect(page.getByRole('tab',{name:'PowerShell',exact:true})).toHaveAttribute('aria-selected','true');
  await expect(page.locator('.options button[aria-pressed=true]')).toHaveText('Above');
  await page.locator('.lab-actions .primary').click();
  await expect(page.locator('.lab-result')).toContainText('Base priority 9');
  await page.locator('.lab-jumps .experiment-open').click();
  await expect(option('A base')).toHaveValue('9');
  await option('A base').selectOption('7');
  await action('Open in editor').click();
  const prompt=page.getByRole('dialog',{name:'Keep your draft or load this example?'});
  await expect(prompt).toContainText('Below');
  await prompt.getByRole('button',{name:'Open my draft'}).click();
  await expect(page.locator('.lab-result')).toContainText('Base priority 9');
  await page.locator('.lab-jumps .experiment-open').click();
  await option('A base').selectOption('7');
  await action('Open in editor').click();
  await prompt.getByRole('button',{name:'Replace with Below'}).click();
  await expect(page.locator('.options button[aria-pressed=true]')).toHaveText('Below');
});
