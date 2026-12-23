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

async function diagram(page:Page){
  await page.getByRole('button',{name:'Read article',exact:true}).click();
  await expect(page.locator('#article')).toBeFocused();
  const menu=page.getByRole('combobox',{name:'Article section'});
  await menu.selectOption('diagram');
  await expect(page.locator('#reading-diagram')).toBeFocused();
  const chart=page.locator('.read-diagram');
  const action=(name:string)=>chart.getByRole('button',{name,exact:true});
  const menuGap=await chart.locator('.read-transport').evaluate(panel=>{
    const menu=document.querySelector('.read-place')?.getBoundingClientRect();
    return Math.min(...[...panel.querySelectorAll('button,select')].map(input=>input.getBoundingClientRect().top))-(menu?.bottom??0);
  });
  expect(menuGap).toBeGreaterThanOrEqual(0);
  const step=chart.locator('ol button[aria-pressed=true]');
  return {menu,chart,action,step};
}

for(const width of [320,1366]){
  test('follows layer changes in the article and preserves its reading place at '+width,async({page})=>{
    test.setTimeout(65_000);
    await page.setViewportSize({width,height:768});
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.addInitScript({path:axePath});
    await startAtlas(page,'file-open');
    const {menu,chart,action,step}=await diagram(page);
    await expect(action('Play path')).toHaveAttribute('aria-disabled','true');
    await expect(chart.locator('ol li')).toHaveCount(15);
    await expect(chart.locator('.read-wire')).toHaveCount(14);
    await expect(chart.locator('animateMotion')).toHaveCount(0);
    await expect(menu).toHaveValue('diagram');
    await audit(page);
    await step.focus();
    for(let i=1;i<=15;i++){
      if(i>1)await page.keyboard.press('ArrowRight');
      await expect(step).toHaveText(String(i));
      await expect(step).toBeFocused();
      await expect(page.locator('#article [aria-current=step]')).toHaveId('reading-step-'+(i-1));
      const good=await step.evaluate(el=>{
        const b=el.getBoundingClientRect();
        const frame=el.closest('.read-columns')?.getBoundingClientRect();
        return !!frame&&b.width>=44&&b.height>=44&&b.left>=frame.left-1&&b.right<=frame.right+1;
      });
      expect(good).toBe(true);
    }
    await expect(action('Next path step')).toHaveAttribute('aria-disabled','true');
    await page.keyboard.press('ArrowRight');
    await expect(step).toHaveText('15');
    await page.keyboard.press('Home');
    await expect(step).toHaveText('1');
    await page.keyboard.press('End');
    await expect(step).toHaveText('15');
    await action('Read step 15').click();
    await expect(page.locator('#reading-step-14')).toBeFocused();
    await menu.selectOption('diagram');
    await action('Reset path').click();
    await action('Next path step').click();
    await action('Previous path step').click();
    await expect(step).toHaveText('1');
    await chart.locator('ol button').nth(1).click();
    await expect(step).toHaveText('2');
    await action('Path conditions').click();
    await expect(page.getByRole('dialog',{name:'Modeled conditions'})).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(action('Path conditions')).toBeFocused();
    await action('Path evidence').click();
    await expect(page.getByRole('tab',{name:'Sources'})).toHaveAttribute('aria-selected','true');
    if(width===320)await page.locator('.pane-switcher button').first().click();
    await expect(step).toHaveText('2');
    await expect(page.locator('.read-caption')).toBeInViewport();
    await chart.getByRole('button',{name:/Open path connection/}).click();
    await expect(page.locator('#dossier-title')).toBeFocused();
    if(width===320)await page.locator('.pane-switcher button').first().click();
    await chart.getByRole('button',{name:/Open path component/}).click();
    await expect(page.locator('#dossier-title')).toBeFocused();
    await expect(page.locator('.trace-position')).toContainText('2/15');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test('runs, pauses and replays the shared path without changing the active pane',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await startAtlas(page);
  const {chart,action,step}=await diagram(page);
  await chart.getByLabel('Path playback speed').selectOption('2');
  await action('Play path').click();
  await expect(chart.locator('animateMotion')).toHaveCount(1);
  await expect(step).not.toHaveText('1');
  await action('Pause path').click();
  await expect(chart.locator('animateMotion')).toHaveCount(0);
  await step.focus();
  await page.keyboard.press('End');
  await expect(step).toHaveText('8');
  await action('Replay path').click();
  await expect(step).toHaveText('1');
  await action('Next path step').click();
  await expect(step).toHaveText('2');
  await expect(page.locator('#top')).toHaveAttribute('data-pane','architecture');
  await expect(page.locator('#dossier-title')).toContainText('Win32');
  await action('Play path').click();
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(action('Play path')).toHaveAttribute('aria-disabled','true');
  await expect(chart.locator('animateMotion')).toHaveCount(0);
});
