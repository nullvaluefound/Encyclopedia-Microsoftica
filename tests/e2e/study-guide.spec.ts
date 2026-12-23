import {expect,test} from '@playwright/test';
import {openPublished} from './navigation';

test('the file-open print guide keeps the title with the lesson and separates the answer key',async({page,browserName})=>{
  await openPublished(page,'/#/article/workflow.file-open');
  await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.file-open');
  await page.locator('#article .guide-trigger:visible').first().click();
  const options=page.getByRole('dialog',{name:'Study guide'});
  const paper=page.locator('.paper-copy');
  const key=options.getByRole('checkbox',{name:'Answer key'});
  await options.getByLabel('Guide language').selectOption('rust');
  await expect(options.locator('.sheet-example h5')).toContainText('Rust');
  await expect(paper).toBeHidden();

  // A4 leaves about 665 CSS pixels of usable width at 100% with 16 mm side margins.
  await page.setViewportSize({width:665,height:957});
  await page.emulateMedia({media:'print'});
  await expect(page.locator('#root')).toBeHidden();
  await expect(paper.locator('header')).toBeVisible();
  await expect(paper.locator('article')).toHaveCount(1);
  await expect(paper.locator('.sheet-example h5')).toContainText('Rust');
  await expect(paper.locator('.sheet-questions section')).toHaveCount(1);
  await expect(paper.locator('.sheet-key p')).toHaveCount(1);
  await expect(paper.locator('.sheet-book header')).toHaveCSS('break-inside','avoid');
  await expect(paper.locator('.sheet-book article')).toHaveCSS('break-inside','auto');
  await expect(paper.locator('pre')).toHaveCSS('break-inside','avoid');
  await expect(paper.locator('.sheet-key')).toHaveCSS('break-before','page');
  expect(await paper.evaluate(root=>[...root.querySelectorAll('article,pre,p')].some(
    el=>el.scrollWidth>el.clientWidth+1,
  ))).toBe(false);

  if(browserName==='chromium'){
    // This lesson once printed the masthead by itself, followed by a half
    // empty page and a separate code page. Exercise the real paged renderer.
    for(const format of ['Letter','A4']){
      const pdf=await page.pdf({format});
      expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g),format).toHaveLength(2);
    }
  }
  await page.emulateMedia({media:'screen'});
  await key.uncheck();
  await expect(paper.locator('.sheet-key')).toHaveCount(0);
  await page.emulateMedia({media:'print'});
  await expect(paper.locator('.sheet-questions section')).toBeVisible();
  // Omitting solutions keeps the cited references in the handout.
  await expect(paper.locator('.sheet-references p')).toHaveCount(9);
  await expect(paper).not.toContainText('Answer key');
});
