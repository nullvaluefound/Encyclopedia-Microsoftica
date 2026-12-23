import {expect,test} from '@playwright/test';
import {createRequire} from 'node:module';
import {startAtlas} from './navigation';

for(const width of [320,1366]){
  test('paste an atlas link into search, preview it and return within the same session at '+width,async({page})=>{
    test.setTimeout(90_000);
    await page.setViewportSize({width,height:width===320?640:768});
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.addInitScript({path:createRequire(import.meta.url).resolve('axe-core/axe.min.js')});
    const requests:string[]=[];
    page.on('request',req=>{if(/elsewhere|school-marker|draft-test/.test(req.url()))requests.push(req.url());});
    await startAtlas(page);
    const box=page.getByRole('combobox',{name:'Search the atlas',exact:true});
    const preview=page.locator('.lookup-link');
    const choose=async(text:string)=>{
      await page.keyboard.press('Control+k');
      await box.fill(text);
    };
    const before=page.url();
    const base=before.split('#')[0];
    for(const bad of ['https://elsewhere.invalid/#/article/workflow.windows',
      '#/story/open.unavailable','file:///names/school-marker.html#/program/windows.rust',
      '#/program/text.python?value=school-marker','#/article/workflow.windows?step=9']){
      await choose(bad);
      await expect(preview).toHaveCount(0);
      await expect(page.locator('.lookup-head [role=status]')).toHaveText(/Unknown atlas link|Paste the part/);
      await box.press('Enter');
      expect(page.url()).toBe(before);
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    await choose('#/program/text.rust');
    await expect(preview).toContainText('Multi-call lab');
    await expect(preview).toContainText('Rust');
    await expect(preview).toHaveAttribute('aria-selected','true');
    await expect(box).toHaveAttribute('aria-activedescendant','match-0');
    await expect(box).toBeFocused();
    expect(await page.evaluate(async()=>{
      const {axe}=window as unknown as {axe:{run(root:Document,opts:{runOnly:string[]}):Promise<{
        violations:{id:string;nodes:{target:string[]}[]}[]
      }>}};
      return (await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']})).violations
        .map(v=>[v.id,v.nodes.slice(0,2).map(n=>n.target)]);
    })).toEqual([]);
    expect(page.url()).toBe(before);
    await box.press('Enter');
    const language=page.getByLabel('Program language',{exact:true});
    await expect(language).toHaveValue('rust');
    const editor=page.locator('.program-code .cm-content');
    await editor.click();
    await page.keyboard.press('Control+a');
    await page.keyboard.insertText('draft-test');
    await expect(editor).toContainText('draft-test');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(box).toHaveValue('');
    await expect(box).toHaveAttribute('aria-expanded','false');
    await choose(base+'#/article/workflow.windows?step=3');
    await expect(preview).toContainText('Step 3 of 8');
    await preview.click();
    await expect(page.locator('#article')).toBeFocused();
    await expect(page.locator('.read-range [aria-pressed=true]')).toHaveText('3');
    const article=page.url();
    await page.getByRole('button',{name:'Local link',exact:true}).click();
    const field=page.locator('.local-link input');
    const full=await field.inputValue();
    expect(full.length).toBeGreaterThan(100);
    await choose('#/timeline/windows.ntdll.handoff');
    await box.press('Enter');
    await expect(page.locator('.walk-stage')).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(article);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await choose('#/program/text.python');
    await preview.click();
    await expect(language).toHaveValue('rust');
    await expect(editor).toContainText('draft-test');
    await page.keyboard.press('Escape');
    await choose(full);
    await expect(preview).toContainText('Article');
    await box.press('Enter');
    await expect(page.locator('#article')).toBeFocused();
    await expect(page).toHaveURL(article);
    await choose('#/api/workflow.windows?part=1');
    await box.press('Enter');
    await expect(page.locator('#api-reference')).toBeFocused();
    await page.goBack();
    await expect(page).toHaveURL(article);
    expect(await page.evaluate(()=>JSON.stringify(history.state))).not.toMatch(/draft-test|school-marker|elsewhere/);
    expect(requests).toEqual([]);
  });
}
