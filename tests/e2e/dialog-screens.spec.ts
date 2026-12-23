import {startAtlas} from './navigation';
import { expect, test, type Page } from '@playwright/test';

async function single(page:Page){
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await expect(page.locator('dialog dialog')).toHaveCount(0);
  await expect.poll(()=>page.evaluate(()=>{
    const active=document.activeElement;
    return !!active?.closest('dialog[open]');
  })).toBe(true);
}
for(const mode of ['plain','enhanced']){
  test('open the lab finder and preview calls with one dialog and return to the '+mode+' editor',async({page})=>{
    test.setTimeout(60000);
    await page.setViewportSize({width:1366,height:768});
    await startAtlas(page);
    const top=page.locator('#top');
    await expect(top).toHaveAttribute('data-topic-id','workflow.windows',{timeout:15000});
    if(mode==='plain')await page.getByRole('button',{name:'Plain editor'}).click();
    const opener=page.locator('#workpad .program-open');
    await opener.press('Enter');
    const lab=page.locator('.program-lab');
    await expect(lab).toBeVisible();
    await single(page);
    const finder=page.getByRole('button',{name:'Browse labs'});
    await finder.press('Enter');
    await expect(page.getByLabel('Find a multi-call lab')).toBeFocused();
    await single(page);
    await expect(lab).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(finder).toBeFocused();
    const code=page.getByLabel('Program editor');
    const draft=async()=>mode==='plain'?code.inputValue():code.innerText();
    if(mode==='enhanced')await expect(lab.locator('.cm-content')).toBeVisible();
    const original=await draft();
    if(mode==='plain')await page.setViewportSize({width:320,height:640});
    await code.focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('F2');
    const preview=page.getByRole('dialog',{name:'Preview a call'});
    await expect(preview).toBeVisible();
    await single(page);
    await expect(lab).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(code).toBeFocused();
    await expect.poll(draft).toBe(original);
    await single(page);
    const trigger=page.getByRole('button',{name:'Preview selected line'});
    await trigger.click();
    await expect(preview).toBeVisible();
    await single(page);
    await preview.getByRole('button',{name:'Close',exact:true}).click();
    await expect(trigger).toBeFocused();
    await expect(trigger).toBeInViewport();
    await expect.poll(draft).toBe(original);
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    if(mode==='plain'){
      const active=page.locator('.pane-switcher button[aria-pressed=true]');
      await expect(active).toBeFocused();
      await expect(active).toBeInViewport();
    }else await expect(opener).toBeFocused();
  });
}
