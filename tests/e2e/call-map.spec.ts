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

for(const width of [320,851,1366]){
  test('match a statement to the topic that owns its call and inspect a neighbor at '+width,async({page})=>{
    test.setTimeout(60000);
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.addInitScript({path:axePath});
    await open(page);
    const lab=page.getByRole('dialog',{name:'Multi-call labs'});
    const act=(name:string)=>button(page,name);
    await lab.getByLabel('Multi-call lab',{exact:true}).selectOption('windows-ui');
    await page.setViewportSize({width,height:width===320?660:804});
    await lab.locator('summary').filter({hasText:'Worked solution'}).press('Enter');
    await act('Load solution').press('Enter');
    await lab.getByLabel('Program language').selectOption('c');
    await act('Call map').click();
    const board=lab.getByRole('region',{name:'Architecture by line'});
    const status=board.getByRole('status');
    const arrows=board.locator('.call-map-part');
    const lines=board.getByRole('group',{name:'Program lines'});
    const edit=lab.getByLabel('Program editor');
    const select=lab.getByLabel('Selected line',{exact:true});
    await expect(lines.getByRole('button')).toHaveCount(8);
    await expect(act('Play')).toHaveCount(0);
    await expect(act('Call map')).toHaveAttribute('aria-pressed','true');
    await expect(lab.locator('.program-goal')).not.toContainText('Goal met');
    await act('Next call').press('Enter');
    await expect(status).toContainText('RegisterClassExW');
    await lines.getByRole('button',{name:/^Line 3 /}).press('Enter');
    await expect(status).toContainText('Preview · Line 3');
    await expect(status).toContainText('SetWindowTextW');
    await expect(arrows.first()).toContainText('Window class');
    await expect(arrows.last()).toContainText('Window procedure');
    await expect(board).toContainText('Outside the trace');
    await expect(select).toHaveValue('3');
    await expect(lab.locator('.call-map-state')).toContainText('line 1');
    await act('Follow step').press('Enter');
    await expect(lines.getByRole('button').first()).toBeFocused();
    await select.selectOption('3');
    await expect(status).toContainText('SetWindowTextW');
    await act('Edit line 3').press('Enter');
    await expect(edit).toBeFocused();
    await act('Step to line 3').press('Enter');
    await expect(status).toContainText('TRUE · Atlas');
    await expect(lab.locator('.program-run')).toBeFocused();
    await lab.getByLabel('Program language').selectOption('rust');
    await expect(status).toContainText('SetWindowTextW');
    await expect(status).toContainText('Step 3');
    await act('Next reference link').press('Enter');
    await expect(arrows.first()).toContainText('CreateWindowExW');
    await expect(board.locator('.call-map-condition')).toContainText('Deliver creation messages');
    await act('Other end').press('Enter');
    await expect(board.locator('.call-map-detail strong')).toHaveText('CreateWindowExW');
    await board.locator('summary').filter({hasText:'Call sources'}).press('Enter');
    await expect(board.getByRole('link').first()).toHaveAttribute('href',/nf-winuser-setwindowtextw/);
    expect(await lab.evaluate(d=>d.scrollWidth-d.clientWidth)).toBe(0);
    await audit(page);
    await act('Show state').press('Enter');
    await expect(lab.locator('.sample-window')).toContainText('Atlas');
    await expect(act('Call map')).toHaveAttribute('aria-pressed','false');
    await act('Call map').press('Enter');
    await act('Next reference link').press('Enter');
    await act('Other end').press('Enter');
    await act('Open on map').press('Enter');
    await expect(lab).toBeHidden();
    await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.windows-ui');
    await expect(page.locator('#architecture-workspace')).toBeFocused();
    await expect(page).toHaveURL(/component\.new-window/);
  });
}
test('distinguishes a simulated stop from unvisited lines and clears stale mappings after an invalid edit',async({page})=>{
  await open(page);
  const lab=page.getByRole('dialog',{name:'Multi-call labs'});
  const act=(name:string)=>button(page,name);
  await lab.getByLabel('Multi-call lab',{exact:true}).selectOption('com');
  const chooser=lab.getByRole('combobox',{name:'Call palette'});
  await chooser.selectOption('leave');
  await lab.getByLabel('Selected line',{exact:true}).selectOption('1');
  await act('Replace line').click();
  await act('Call map').click();
  await act('Simulate program').click();
  const map=lab.locator('.call-map');
  await expect(map.getByRole('status')).toContainText('Stopped');
  await expect(map.locator('.call-map-strip [data-used=false]')).toHaveCount(3);
  await map.locator('.call-map-strip button').last().press('Enter');
  await expect(map.getByRole('status')).toContainText('Unreached');
  await expect(map.getByRole('status')).toContainText('This call has no result.');
  await expect(act('Step to line 4')).toHaveCount(0);
  await act('Edit line 4').press('Enter');
  await page.keyboard.insertText('unrecognized');
  await expect(map).toHaveCount(0);
  await expect(lab.locator('.program-trace button')).toHaveCount(0);
  await act('Undo').click();
  await expect(map).toBeVisible();
  await act('Starter').click();
  await expect(map.locator('.call-map-strip [data-used=false]')).toHaveCount(0);
});

for(const width of [320,1366]){
  test('compare a pending process with the worker result and inspect their ownership at '+width,async({page})=>{
    test.setTimeout(60000);
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.setViewportSize({width,height:width===320?660:800});
    await page.addInitScript({path:axePath});
    await startAtlas(page);
    await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.windows');
    const ask=async(query:string,alias:string)=>{
      const box=page.getByRole('combobox',{name:'Search the atlas'});
      await page.keyboard.press('Control+k');
      await box.fill(query);
      await expect(page.locator('#search-results [role=option]').first()).toContainText(alias);
      await box.press('Enter');
    };
    const lab=page.getByRole('dialog',{name:'Multi-call labs'});
    const clock=lab.locator('.job-board');
    const output=lab.locator('.program-feedback');
    const lines=lab.locator('.program-trace button');
    const act=async(name:string)=>button(page,name).press('Enter');
    const solve=async()=>{
      await lab.locator('summary').filter({hasText:'Worked solution'}).press('Enter');
      await act('Load solution');
      await act('Simulate program');
      await expect(output).toContainText('Goal reached on this run.');
      await expect(clock).toContainText('0 open handles');
    };
    const fits=async()=>{
      const clipped=await clock.evaluate(el=>{
        const edge=el.getBoundingClientRect();
        return [...el.querySelectorAll<HTMLElement>('*')].filter(e=>{
          if(e.closest('svg'))return false;
          const rect=e.getBoundingClientRect();
          // The round knob straddles the line at both ends. Check the
          // physical extent of every element, and text in its own box.
          return rect.left<edge.left-1||rect.right>edge.right+1||
            (!!e.textContent&&e.clientWidth>0&&e.scrollWidth>e.clientWidth+1);
        }).map(e=>[e.tagName,e.className,e.clientWidth,e.scrollWidth]);
      });
      expect(clipped).toEqual([]);
      expect(await lab.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    };
    await ask('I need to start a child process in Rust','Rust · CreateProcessW');
    await expect(lab.getByLabel('Call palette')).toHaveValue('startChild');
    await act('Simulate program');
    await expect(output).toContainText('Try another sequence');
    await lines.nth(1).click();
    await expect(output).toContainText('WAIT_TIMEOUT · 2 ms');
    await act('Next call');
    await expect(output).toContainText('TRUE · 259 · STILL_ACTIVE');
    await expect(clock).toContainText('2 open handles');
    await expect(clock).toContainText('Running');
    if(width===320){
      await expect(button(page,'Next call')).toBeFocused();
      await expect.poll(()=>output.locator('code').evaluate(el=>{
        const top=el.closest('dialog')?.querySelector('.bar')?.getBoundingClientRect().bottom??0;
        const rect=el.getBoundingClientRect();
        return rect.top>=top&&rect.bottom<=innerHeight;
      })).toBe(true);
    }
    await fits();
    await audit(page);
    await solve();
    await lines.nth(2).click();
    await expect(clock).toContainText('1 open handle');
    await expect(clock).toContainText('Signal · 8 ms');
    await act('Next call');
    await expect(clock).toContainText('Signaled');
    await expect(clock).toContainText('No result read');
    await act('Next call');
    await expect(output).toContainText('5 · input declined');
    await page.keyboard.press('Escape');
    await expect(lab).toBeHidden();
    await ask('I’d like to create a thread using C#','C# · CreateThread');
    await expect(lab.getByLabel('Call palette')).toHaveValue('startWorker');
    await solve();
    await lines.nth(4).click();
    for(const label of ['TID6104','PID4200','Last read · 12 · twelve tiles','1 open handle'])
      await expect(clock).toContainText(label);
    await expect(output).toContainText('TRUE · 12');
    await fits();
    await audit(page);
    await act('Call map');
    await lab.locator('.call-map-strip button').nth(2).click();
    await act('Step to line 3');
    await expect(lab.locator('.call-map-binding')).toContainText('GetProcessIdOfThread');
    await expect(clock).toContainText('PID4200');
    await expect(clock).toContainText('Running');
    await act('Open on map');
    await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.thread-owner');
    await expect(lab).toBeHidden();
  });
}
