import {startAtlas} from './navigation';
import { expect, test, type Page } from '@playwright/test';
import { createRequire } from 'node:module';

const axePath=createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const action=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const home=async(page:Page)=>{
  await startAtlas(page);
  await expect(page.locator('#top')).toHaveAttribute('data-topic-id','workflow.windows');
};
async function accessibility(page:Page) {
  const issues=await page.evaluate(async()=>{
    const {axe}=window as unknown as {axe:{run(root:Document,options:{runOnly:string[]}):Promise<{
      violations:{id:string;nodes:{target:string[];failureSummary:string}[]}[]
    }>}};
    const {violations}=await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']});
    return violations.map(v=>[v.id,v.nodes.slice(0,3).map(n=>[n.target,n.failureSummary])]);
  });
  expect.soft(issues).toEqual([]);
}
async function fits(page:Page) {
  // A resize can swap the SVG-backed layer view for compact controls on the next frame.
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);
  await expect.poll(()=>page.locator('button:visible,a:visible').evaluateAll(list=>list.filter(el=>{
    const r=el.getBoundingClientRect();return Math.min(r.width,r.height)<43.99;
  }).map(el=>el.getAttribute('aria-label')??el.textContent))).toEqual([]);
}

for(const width of [320,1366]){
  test('story links choose the illustrated case and protect edits at '+width,async({page})=>{
    test.setTimeout(70000);
    await page.setViewportSize({width,height:width===320?640:768});
    await page.addInitScript({path:axePath});
    await home(page);
    const enter=async()=>action(page,'Windows stories').click();
    const d=page.getByRole('dialog',{name:'Windows stories'});
    const key=(name:string)=>d.getByRole('button',{name,exact:true});
    const check=async()=>{
      await expect(d.locator('.story-replace')).toBeVisible();
      await expect(key('Open my draft')).toBeFocused();
      await expect(d.locator('.story-replace code')).toContainText('VirtualQuantity');
    };
    await enter();
    await d.locator('[data-story="open"]').click();
    await key('Step evidence').click();
    await expect(d.locator('.story-basis')).toContainText('Display the picker');
    await key('All stories').click();
    await d.locator('[data-story="guest"]').click();
    await d.locator('.story-options button').first().click();
    await d.locator('.story-stop').filter({hasText:'Identify startup memory'}).click();
    await key('Step evidence').click();
    await expect(d.locator('.story-basis')).toContainText('2048 MiB');
    const open=key('Try Get · Startup');
    await open.click();
    const top=page.locator('#top');
    const result=page.locator('.lab-result');
    await expect(top).toHaveAttribute('data-topic-id','workflow.vm-memory');
    await expect(top).toHaveAttribute('data-pane','simulation');
    await expect(result).toHaveCount(0);
    await page.locator('.lab-actions .primary').click();
    await expect(result).toContainText('2048 MiB · startup');
    await action(page,'Plain editor').click();
    const editor=page.locator('#workpad .plain-editor');
    await editor.fill('my work in progress');
    await enter();
    await open.click();
    await check();
    await accessibility(page);
    await fits(page);
    expect(await d.evaluate(dialog=>dialog.scrollWidth-dialog.clientWidth)).toBeLessThanOrEqual(1);
    await key('Cancel').press('Enter');
    await expect(open).toBeFocused();
    await expect(d.locator('.story-replace')).toHaveCount(0);
    await open.press('Enter');
    await key('Open my draft').press('Enter');
    await expect(editor).toHaveValue('my work in progress');
    await enter();
    await key('All stories').click();
    await d.locator('[data-story="sensor"]').click();
    await d.locator('.story-options button').last().click();
    await d.locator('.story-stop').last().click();
    await key('Try WdfRequestGetInformation · Short read').click();
    await expect(top).toHaveAttribute('data-topic-id','workflow.request-completion');
    await page.locator('.lab-actions .primary').click();
    await expect(result).toContainText('5 B returned · 7 B unused');
    await enter();
    await key('All stories').click();
    await d.locator('[data-story="guest"]').click();
    await open.click();
    await check();
    await key('Replace with Startup').click();
    await expect(editor).toHaveValue(/VirtualQuantity/);
    await expect(result).toHaveCount(0);
    await page.locator('.lab-actions .primary').click();
    await expect(result).toContainText('2048 MiB · startup');
  });
}

test('a pager hands focus to its selector before the next filter input',async({page})=>{
  await home(page);
  await action(page,'Guided labs').click();
  const next=action(page,'Next labs').last();
  await next.focus();
  // Dispatch two discrete UI actions before another animation frame. The
  // page change must not overwrite the learner's more recent focus choice.
  await next.evaluate(button=>{
    if(!(button instanceof HTMLButtonElement))throw new Error('Expected a pager button');
    button.click();
    queueMicrotask(()=>document.querySelector<HTMLInputElement>('[aria-label="Find a topic or API"]')?.focus());
  });
  const search=page.getByLabel('Find a topic or API');
  await expect(page.getByLabel('Page of labs')).toHaveValue('1');
  await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  await expect(search).toBeFocused();
  await page.keyboard.type('EvtFormatMessage');
  await expect(page.locator('.course')).toHaveCount(1);
  await expect(page.locator('.course')).toHaveAttribute('data-destination','workflow.event-messages');
});

test('returning to Stories immediately after an article jump keeps the next keyboard target',async({page})=>{
  await page.setViewportSize({width:1366,height:768});
  await home(page);
  const opener=action(page,'Windows stories');
  await opener.press('Enter');
  const dialog=page.getByRole('dialog',{name:'Windows stories'});
  await dialog.locator('[data-story=open]').press('Enter');
  await expect(dialog.getByRole('button',{name:'All stories',exact:true})).toBeFocused();
  const article=dialog.getByRole('button',{name:'Article',exact:true});
  await article.click();
  await expect(page.locator('#article')).toBeFocused();
  await opener.press('Enter');
  // Pressing a button via assistive technology may refocus the opener
  // between the article commit and the next paint. Deliver focus and the
  // following Enter separately so a delayed jump cannot hide the race.
  await article.evaluate(async button=>{
    if(!(button instanceof HTMLButtonElement))throw new Error('Missing article action');
    button.click();
    await Promise.resolve();
    const controls=document.querySelectorAll<HTMLElement>('button[aria-label="Windows stories"]');
    const trigger=Array.from(controls).find(el=>el.getClientRects().length);
    if(!trigger||document.querySelector('dialog[open]'))throw new Error('Story did not close');
    trigger.focus({preventScroll:true});
    await new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
  });
  await expect(opener).toBeFocused({timeout:2000});
  await page.keyboard.press('Enter');
  await expect(dialog.getByRole('button',{name:'Step evidence',exact:true})).toBeVisible();
});
