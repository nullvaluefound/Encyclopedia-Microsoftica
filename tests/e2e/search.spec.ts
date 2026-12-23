import {startAtlas} from './navigation';
import { expect, test } from '@playwright/test';

test.describe('Search pointer and keyboard activation', () => {
  test.use({hasTouch:true, viewport:{width:390,height:844}});

  test('small viewport follows the highlighted result and fits a manual trace', async ({page})=>{
    await page.setViewportSize({width:320,height:240});
    await startAtlas(page,'file-open');
    const input = page.getByRole('combobox',{name:'Search the atlas'});
    await input.fill('ntdll');
    const matches = page.getByRole('listbox',{name:'Atlas results'}).getByRole('option');
    const count = await matches.count();
    expect(count).toBeGreaterThan(1);
    for(let i=1;i<count;i++) await input.press('ArrowDown');
    await expect(matches.last()).toHaveAttribute('aria-selected','true');
    await expect(matches.last()).toBeInViewport();
    await input.press('Escape');
    await page.locator('.pane-switcher').getByRole('button',{name:'Trace'}).click();
    await page.getByRole('button',{name:'Text trace'}).click();
    await page.locator('.ordered [data-event-id]').last().press('Enter');
    await expect(page.getByRole('button',{name:'Knowledge check'})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });

  test('tap, mouse and keyboard open the glossary even when there are no search results', async ({page}) => {
    await startAtlas(page,'file-open');
    const box=page.getByRole('combobox',{name:'Search the atlas'});
    const glossary=page.getByRole('button',{name:'Browse glossary'});
    const first=page.getByRole('listbox',{name:'Atlas results'}).getByRole('option').first();
    for(const gesture of ['tap','click','keyboard'] as const) {
      await box.fill('absent-example-q8x7zz');
      await expect(glossary).toBeVisible();
      if(gesture==='keyboard'){
        await box.press('Tab');
        await expect(page.getByRole('button',{name:'Clear search'})).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(glossary).toBeFocused();
        await page.keyboard.press('Enter');
      } else await glossary[gesture]();
      await expect(page.getByRole('dialog',{name:'Glossary'})).toBeVisible();
      await page.getByRole('button',{name:'Close',exact:true}).click();
      await expect(box).toBeFocused();
      await box.fill('ntdll');
      if(gesture==='keyboard') await box.press('Enter');
      else await first[gesture]();
      await expect(page.locator('.dossier h2')).toHaveText('Ntdll');
      await expect(page.locator('.dossier')).toBeVisible();
      await expect(box).toHaveValue('');
      await expect(box).toHaveAttribute('aria-expanded','false');
    }
  });
});
