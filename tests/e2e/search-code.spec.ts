import {startAtlas} from './navigation';
import {expect,test} from '@playwright/test';

for(const width of [1366,320]){
  test('finds code by language, preserves the preview and reopens the matching call at '+width+'px',async({page})=>{
    await page.setViewportSize({width:1366,height:768});
    await startAtlas(page);
    const top=page.locator('#top');
    await expect(top).toHaveAttribute('data-topic-id','workflow.windows');
    const button=(name:string)=>page.getByRole('button',{name,exact:true});
    await button('Plain editor').click();
    const topic=page.locator('.plain-editor');
    await topic.fill('local example draft');
    await page.setViewportSize({width,height:768});
    const search=page.getByRole('combobox',{name:'Search the atlas'});
    async function find(query:string,label:string){
      await page.keyboard.press('Control+k');
      await search.fill(query);
      await expect(page.locator('#search-results [role=option]').first()).toContainText(label);
      await search.press('Enter');
    }
    await find('ReadFile in C++','Code preview · C/C++');
    await expect(page.locator('.dossier pre')).toContainText('ReadFile(');
    await button('Open simulator').click();
    await button('Cancel').click();
    await expect(topic).toHaveValue('local example draft');
    await find('C++ GetProcessId','Multi-call lab · C/C++ · GetProcessId');
    const dialog=page.getByRole('dialog',{name:'Multi-call labs'});
    const program=dialog.getByLabel('Program editor');
    const palette=dialog.getByLabel('Call palette');
    const language=dialog.getByLabel('Program language');
    await expect(palette).toHaveValue('readViewerPid');
    await expect(language).toHaveValue('c');
    await expect(program).toHaveValue(/PROCESS_QUERY_LIMITED_INFORMATION/);
    const initial=await program.inputValue();
    await program.fill('local program draft');
    await page.keyboard.press('Escape');
    await find('GetProcessId in C sharp','Multi-call lab · C# · GetProcessId');
    await expect(program).toHaveValue('local program draft');
    await expect(language).toBeDisabled();
    await expect(language).toHaveValue('c');
    await expect(dialog.locator('.program-palette')).toContainText('viewerId = Native.GetProcessId(h);');
    await button('Undo').click();
    await expect(program).toHaveValue(initial);
    await expect(language).toHaveValue('c');
    await button('Append call').click();
    await button('Simulate program').click();
    const answer=dialog.locator('.program-feedback');
    await expect(answer).toContainText('Program stopped on line 4.');
    await expect(answer).toContainText('already been closed');
    if(width<851)await button('Back to editor').click();
    await dialog.getByLabel('Selected line',{exact:true}).selectOption('4');
    await button('Move line up').click();
    await button('Simulate program').click();
    await expect(answer).toContainText('Goal reached on this run.');
    await expect(dialog.locator('.program-trace button')).toHaveCount(4);
    await expect(dialog.locator('.program-trace button').nth(2)).toContainText('2400');
    await expect(dialog.locator('.program-trace button').nth(3)).toContainText('0x40 closed');
    expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    await page.keyboard.press('Escape');
    await expect(top).toHaveAttribute('data-topic-id','workflow.windows');
    await expect(topic).toHaveValue('local example draft');
    expect(page.url()).not.toContain('draft');
  });
}
