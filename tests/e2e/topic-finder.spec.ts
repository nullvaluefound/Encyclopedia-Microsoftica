import {expect,test,type Page} from '@playwright/test';
import {startAtlas} from './navigation';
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

const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});

const net=(page:Page)=>page.locator('.topic-network');
const finder=(page:Page)=>page.locator('.topic-finder');
const box=(page:Page)=>finder(page).getByRole('searchbox');
const origin=(page:Page)=>net(page).getByLabel('Starting topic',{exact:true});
const end=(page:Page)=>net(page).getByLabel('Destination topic',{exact:true});
async function open(page:Page,width:number){
  test.setTimeout(55000);
  page.setDefaultTimeout(8000);
  await page.addInitScript({path:axePath});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width,height:width===320?640:768});
  await startAtlas(page);
  if(width<1200){
    await page.locator('#global-search').click();
    await page.locator('.search-guide').getByText('Browse encyclopedia index').click();
  }else await button(page,'Encyclopedia index').click();
  await button(page,'Atlas').click();
  await expect(end(page)).toHaveValue('workflow.file-open');
}
async function fits(page:Page){
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await expect.poll(()=>finder(page).evaluate(root=>{
    const dialog=root.closest('dialog');
    const issues:string[]=[];
    if(!dialog||dialog.scrollWidth>dialog.clientWidth+1)issues.push('dialog');
    for(const el of root.querySelectorAll<HTMLElement>('button,input,select,b,code,small')){
      if(!el.offsetWidth)continue;
      if(el.scrollWidth>el.clientWidth+1||el.matches('button,input,select')&&Math.min(el.offsetWidth,el.offsetHeight)<44){
        issues.push(el.getAttribute('aria-label')??el.textContent??el.tagName);
      }
    }
    return issues;
  })).toEqual([]);
}
for(const width of [1366,320]){
  test('topic finder filters destinations by component and route, keeps a choice per stop and prints the path at '+width,async({page})=>{
    await open(page,width);
    const prompt=button(page,'Find a destination');
    await prompt.press('Enter');
    await expect(box(page)).toBeFocused();
    const find=finder(page);
    await expect(find.getByRole('status')).toContainText('375 matches');
    const group=find.getByRole('combobox',{name:'Group',exact:true});
    const routes=find.getByRole('combobox',{name:'Route',exact:true});
    await routes.selectOption('direct');
    await expect(find.getByRole('status')).toHaveText('1–5 of 136 matches');
    await box(page).fill('usb');
    await fits(page);
    await group.selectOption('Devices');
    await expect(find.locator('[data-place="workflow.usb"]')).toContainText('Direct');
    await expect(find.locator('[data-place="workflow.pipes"]')).toHaveCount(0);
    await routes.selectOption('indirect');
    await expect(find.locator('[data-place="workflow.pipes"]')).toContainText('2 stops');
    await expect(find.locator('[data-place="workflow.usb"]')).toHaveCount(0);
    await box(page).fill('WinUSB_QueryPipe');
    await audit(page);
    await box(page).press('Enter');
    await expect(net(page).locator('.destination-summary h3')).toBeFocused();
    await expect(end(page)).toHaveValue('workflow.pipes');
    await button(page,'Swap topics').click();
    await expect(origin(page)).toHaveValue('workflow.pipes');
    await expect(end(page)).toHaveValue('workflow.windows');
    await prompt.click();
    await box(page).fill('GetClusterGroupState');
    await find.locator('[data-place="workflow.failover"]').click();
    await expect(net(page).locator('.topic-hop')).toContainText('Stop 1 of 3');
    await expect(net(page).locator('.route-bridge')).toContainText('USB alternate setting');
    const bridge=net(page).getByLabel('Shared component',{exact:true});
    await bridge.selectOption({index:1});
    const selected=await bridge.inputValue();
    const chosen=await bridge.locator('option:checked').getAttribute('title');
    expect(chosen).toBeTruthy();
    const list=net(page).locator('.route-overview');
    await list.locator('summary').press('Enter');
    await expect(list.locator('button')).toHaveCount(3);
    await expect(list.locator('button').first()).toContainText('via '+chosen);
    await list.locator('button').last().click();
    await expect(net(page).locator('.topic-hop')).toContainText('Failover clusters');
    await list.locator('button').first().press('Enter');
    await expect(bridge).toHaveValue(selected);
    await button(page,'Route guide').press('Enter');
    const guide=page.getByRole('dialog',{name:'Study guide'});
    await expect(guide.locator('.guide-preview .sheet-caption')).toHaveCount(4);
    expect(await guide.locator('.guide-preview .sheet-caption').allTextContents()).toEqual(
      ['USB pipes','USB interfaces','Audio & WASAPI','Failover clusters'].map(label=>expect.stringContaining(label)));
    const links=guide.locator('.guide-preview [data-connection]');
    await expect(links).toHaveCount(3);
    await expect(links.first()).toContainText('Shared with USB pipes · '+chosen);
    await expect(links.last().locator('.sheet-cite')).toContainText('[');
    await expect(guide.getByRole('status')).toContainText('No personal notes');
    await page.keyboard.press('Escape');
    await expect(button(page,'Route guide')).toBeFocused();
    await expect(bridge).toHaveValue(selected);
    await button(page,'Previous starting topic').click();
    await expect(origin(page)).toHaveValue('workflow.windows');
    await expect(end(page)).toHaveValue('workflow.pipes');
  });
}

test('topic finder matches start by call, restores keyboard origin, handles empty results and six connections',async({page})=>{
  await open(page,320);
  await end(page).selectOption('workflow.range-state');
  const prompt=button(page,'Find a starting topic');
  await prompt.press('Enter');
  await expect(box(page)).toBeFocused();
  await fits(page);
  await expect(finder(page).getByRole('status')).toHaveText('1–5 of 376 matches');
  await box(page).fill('alternate setting');
  await expect(finder(page).locator('[data-place="workflow.pipes"]')).toBeVisible();
  await box(page).clear();
  await finder(page).getByRole('button',{name:'Next matching topics'}).last().click();
  await expect(finder(page).getByRole('combobox',{name:'Page of matching topics'})).toBeFocused();
  await box(page).fill('zzzzzz');
  await expect(finder(page)).toContainText('No matching maps');
  await box(page).press('Enter');
  await expect(box(page)).toBeVisible();
  await box(page).press('Escape');
  await expect(box(page)).toHaveValue('');
  await box(page).press('Escape');
  await expect(prompt).toBeFocused();
  await prompt.click();
  await box(page).fill('understanding');
  await button(page,'Clear').click();
  await expect(box(page)).toBeFocused();
  await box(page).fill('  PdhComputeCounterStatistics ');
  await fits(page);
  await box(page).press('Enter');
  await expect(origin(page)).toHaveValue('workflow.counter-stats');
  await expect(end(page)).toHaveValue('workflow.range-state');
  await expect(net(page).locator('.route-stops button').first()).toBeDisabled();
  await net(page).locator('.route-overview summary').click();
  await expect(net(page).locator('.route-overview button')).toHaveCount(6);
  await expect(net(page).locator('.route-overview button').last()).toContainText('UI Automation element');
  await audit(page);
  await net(page).locator('.route-overview button').last().click();
  await expect(net(page).locator('.topic-hop')).toContainText('Stop 6 of 6');
  await net(page).locator('.route-bridge .actions button').last().click();
  await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.range-state');
  await expect(page.locator('#dossier-title')).toBeFocused();
});
