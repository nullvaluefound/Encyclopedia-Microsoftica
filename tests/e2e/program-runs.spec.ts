import {startAtlas} from './navigation';
import {expect,test,type Page} from '@playwright/test';
import {createRequire} from 'node:module';

const axePath=createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
async function open(page:Page){
  page.setDefaultTimeout(5000);
  await startAtlas(page);
  await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.windows',{timeout:15000});
  await page.locator('#workpad .program-open').press('Enter');
}
async function audit(page:Page) {
  const issues=await page.evaluate(async()=>{
    const {axe}=window as unknown as {axe:{run(root:Document,options:{runOnly:string[]}):Promise<{
      violations:{id:string;nodes:{target:string[];failureSummary:string}[]}[]
    }>}};
    const {violations}=await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']});
    return violations.map(v=>[v.id,v.nodes.slice(0,3).map(n=>[n.target,n.failureSummary])]);
  });
  expect(issues).toEqual([]);
}
for(const width of [1366,390,320]){
  test('compares the effect of an earlier edit on an unchanged read at '+width+'px',async({page})=>{
    test.setTimeout(60000);
    await page.setViewportSize({width:1366,height:768});
    await page.addInitScript({path:axePath});
    await open(page);
    await page.setViewportSize({width,height:width>850?768:844});
    const action=(name:string)=>button(page,name);
    await action('Simulate program').press('Enter');
    await action('Compare runs').press('Enter');
    const dialog=page.getByRole('dialog',{name:'Compare runs'});
    await expect(dialog).toBeVisible();
    await expect(page.locator('dialog[open]')).toHaveCount(1);
    await expect(dialog.getByLabel('Program A',{exact:true})).toHaveValue('Starter');
    await expect(dialog.getByLabel('Program B',{exact:true})).toHaveValue('Editor');
    await expect(action('No differences')).toBeDisabled();
    if(width<850)await action('Change B').click();
    await dialog.getByRole('combobox',{name:'Bytes',exact:true}).selectOption('3');
    if(width<850){
      await action('See results').click();
      await expect(action('Next pair')).toBeInViewport();
    }
    await expect(dialog.getByRole('status')).toContainText('Bytes changes from 5 to 3');
    await action('Next pair').press('Enter');
    await expect(dialog.getByRole('status')).toContainText('Same call and inputs');
    await expect(dialog.getByRole('region',{name:'Run A'})).toContainText('SOFT');
    await expect(dialog.getByRole('region',{name:'Run B'})).toContainText('ROSO');
    if(width<850){
      await expect(dialog.locator('.runs-quick')).toBeInViewport({ratio:0.95});
      await expect(dialog.locator('.runs-quick')).toContainText('ROSO');
    }
    await expect(dialog.locator('button[aria-current=step]')).toContainText('Result');
    expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBe(0);
    if(width!==320)await audit(page);
    await action('First change · 1').press('Enter');
    await expect(dialog.getByRole('status')).toContainText('Input');
    await action('Swap runs').press('Enter');
    await expect(dialog.getByRole('status')).toContainText('from 3 to 5');
    await action('Swap runs').press('Enter');
    await action('Load B').press('Enter');
    await expect(page.getByRole('dialog',{name:'Load B in editor'})).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(action('Load B')).toBeFocused();
    await action('Load B').press('Enter');
    await action('Load B in editor').press('Enter');
    await expect(dialog).toBeHidden();
    await expect(action('Simulate program')).toBeVisible();
    await expect(page.locator('.program-goal')).not.toContainText('Goal met');
    await action('Simulate program').press('Enter');
    await expect(page.locator('.program-trace')).toContainText('ROSO');
    await action('Undo').press('Enter');
    await action('Compare runs').press('Enter');
    await expect(dialog.getByLabel('Program A',{exact:true})).toHaveValue('Last run');
    await expect(dialog.getByLabel('Program B',{exact:true})).toHaveValue('Editor');
    await action('Clear recent runs · 2').press('Enter');
    await action('Clear recent runs').press('Enter');
    await expect(action('Compare runs')).toBeFocused();
    await action('Compare runs').press('Enter');
    await expect(dialog.getByLabel('Program A',{exact:true})).toHaveValue('Starter');
    await expect(dialog.getByText(/Clear recent runs/)).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(action('Compare runs')).toBeFocused();
  });
}
test('inspects stopped and extra calls and returns to an editor line in manual playback',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await open(page);
  const action=(name:string)=>button(page,name);
  const lab=page.getByRole('dialog',{name:'Multi-call labs'});
  await lab.getByLabel('Multi-call lab',{exact:true}).selectOption('com');
  await action('Compare runs').click();
  const dialog=page.getByRole('dialog',{name:'Compare runs'});
  await expect(action('Play')).toHaveCount(0);
  await dialog.locator('.runs-change select').first().selectOption('leave');
  await action('Next change').click();
  await expect(dialog.getByRole('status')).toContainText('Only A reached');
  await expect(dialog.locator('.runs-board[data-side=B]')).toContainText('Unreached call');
  await dialog.getByLabel('Program B',{exact:true}).selectOption('Worked solution');
  await dialog.locator('.runs-strip button').last().click();
  await expect(dialog.locator('.runs-board[data-side=A]')).toContainText('No call here');
  await dialog.getByLabel('Program B',{exact:true}).selectOption('Editor');
  await action('Next pair').click();
  await action('Go to line 2').click();
  await expect(lab.getByRole('combobox',{name:'Selected line',exact:true})).toHaveValue('2');
  await expect(lab.getByLabel('Program editor')).toBeFocused();
  await expect(lab.locator('.program-goal')).not.toContainText('Goal met');
});

for(const width of [320,851,1366]){
  test('create, show, measure and close an instance in the desktop lab at '+width+'px',async({page})=>{
    test.setTimeout(65000);
    await page.setViewportSize({width,height:width===320?640:768});
    await page.addInitScript({path:axePath});
    await startAtlas(page);
    await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.windows',{timeout:15000});
    const ask=page.locator('#global-search');
    await page.keyboard.press('Control+k');
    await ask.fill('How do I create a window in C++?');
    await expect(page.locator('#search-results [role=option]').first()).toContainText('CreateWindowExW');
    await ask.press('Enter');
    const desk=page.getByRole('dialog',{name:'Multi-call labs'});
    const control=(name:string)=>button(page,name);
    const choice=desk.getByRole('combobox',{name:'Call palette',exact:true});
    await expect(choice).toHaveValue('newView');
    await expect(choice).toBeFocused();
    await expect(desk.getByLabel('Program language')).toHaveValue('c');
    const files=desk.locator('.program-write .program-sources');
    await files.locator('summary').filter({hasText:'Call files'}).press('Enter');
    await expect(files).toContainText('user32.dll',{ignoreCase:true});
    await expect(files).toContainText('winuser.h',{ignoreCase:true});
    const open=control('Compare runs');
    await open.scrollIntoViewIfNeeded();
    await expect(open).toBeInViewport({ratio:0.95});
    await expect.poll(()=>desk.evaluate(el=>el.scrollWidth-el.clientWidth)).toBe(0);
    await open.click();
    await page.getByLabel('Program B',{exact:true}).selectOption('Worked solution');
    await page.locator('.runs-strip button').nth(1).press('Enter');
    const a=page.locator('.runs-board[data-side=A] .sample-window');
    const b=page.locator('.runs-board[data-side=B] .sample-window');
    await expect(a).toContainText('320 × 180');
    await expect(b).toContainText('640 × 360');
    const size=async(selector:'A'|'B')=>page.locator('.runs-board[data-side='+selector+'] .sample-window svg g > rect').first()
      .evaluate(node=>Number(node.getAttribute('width')));
    expect(await size('B')).toBeGreaterThan(await size('A'));
    await control('Load B').press('Enter');
    await control('Load B in editor').press('Enter');
    await expect(desk.getByLabel('Program editor')).toBeFocused();
    const sample=desk.locator('.sample-window');
    const feedback=desk.locator('.program-feedback');
    await control('Simulate program').press('Enter');
    await expect(feedback).toContainText('Goal reached on this run');
    await expect(sample).toContainText('Class released');
    await expect(desk.locator('.program-goal')).toContainText('Goal met');
    await desk.locator('.program-trace button').nth(1).press('Enter');
    await expect(sample).toHaveAttribute('data-visible','false');
    await expect(sample).toContainText('Untitled');
    await control('Next call').press('Enter');
    await expect(sample).toContainText('Atlas');
    await control('Next call').press('Enter');
    await expect(sample).toHaveAttribute('data-visible','true');
    await expect(feedback).toContainText('0 · was hidden → visible');
    await control('Next call').press('Enter');
    await control('Next call').press('Enter');
    await expect(sample).toContainText('Last pixel · 639, 359');
    await expect(feedback).toContainText('right and bottom edges are exclusive');
    expect(await desk.evaluate(el=>el.scrollWidth-el.clientWidth)).toBe(0);
    if(width!==851)await audit(page);
    await control('Next call').press('Enter');
    await expect(sample).toContainText('Instance destroyed');
    await expect(desk.locator('.sample-lifetime')).toContainText('Expired');
    await control('Next call').press('Enter');
    await expect(sample).toContainText('Class released');
    await choice.selectOption('measureView');
    await control('Append call').press('Enter');
    await control('Simulate program').press('Enter');
    await expect(feedback).toContainText('Sequence stopped');
    await expect(desk.locator('.program-goal')).toContainText('Goal met');
    await control('Undo').press('Enter');
    await choice.selectOption('newView');
    await files.getByRole('button',{name:'Inspect component'}).press('Enter');
    await expect(desk).toBeHidden();
    await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.windows-ui');
  });
}
