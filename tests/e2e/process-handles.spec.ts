import {startAtlas} from './navigation';
import {expect,test} from '@playwright/test';

for(const width of [1366,320]){
  test('opens a process by ID, compares both failures and inspects handle cleanup at '+width+'px',async({page})=>{
    await page.setViewportSize({width,height:768});
    await startAtlas(page);
    const top=page.locator('#top');
    await expect(top).toHaveAttribute('data-topic-id','workflow.windows');
    await page.keyboard.press('Control+k');
    const search=page.getByRole('combobox',{name:'Search the atlas'});
    await search.fill('OpenProcess');
    await expect(page.getByRole('option').first()).toContainText('OpenProcess');
    await search.press('Enter');
    await expect(top).toHaveAttribute('data-topic-id','workflow.process-handles');
    await expect(top).toHaveAttribute('data-pane','simulation');
    const button=(name:string)=>page.getByRole('button',{name,exact:true});
    const output=page.locator('.lab-result');
    const view=page.locator('.launch-figure');
    const summary=view.getByRole('status');
    const run=page.locator('.lab-actions .primary');
    for(const [label,result,returned,cleanup] of [
      ['Viewer · 2400','0x40 · closed once','OpenProcess returned 0x40','CloseHandle(0x40)'],
      ['Idle · 0','NULL · error 87','ERROR_INVALID_PARAMETER · 87','Skip CloseHandle'],
      ['Helper · 7600','NULL · error 5','ERROR_ACCESS_DENIED · 5','Skip CloseHandle'],
    ] as const){
      if(label.startsWith('Helper')){
        await button(label).focus();
        await button(label).press('Enter');
        await run.focus();
        await run.press('Enter');
      }else{
        await button(label).click();
        await run.click();
      }
      await expect(output).toContainText(result);
      if(width<1200)await expect(page.getByText('No code runs',{exact:true})).toBeInViewport();
      await button('Visualize result').click();
      await expect(summary).toContainText(returned);
      if(width<1200)await expect(page.getByText('No code runs',{exact:true})).toBeInViewport();
      await view.getByRole('button',{name:'Cleanup'}).click();
      await expect(summary).toContainText(cleanup);
      await expect(summary).toContainText(label.startsWith('Viewer')?'Table entry · closed':'Table entry · empty');
      await view.getByRole('button',{name:'Request'}).click();
      await expect(summary).toContainText('0x1000 without inheritance');
      expect(await view.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(0);
      await button(width<1200?'Code':'Edit Python').click();
    }
  });
}
