import { expect, test, type Page } from '@playwright/test';
import { startAtlas } from './navigation';

const menu=(page:Page)=>page.getByRole('dialog',{name:'Jump to pane'});
async function choose(page:Page,number:number){
  await page.keyboard.press('Alt+j');
  await expect(menu(page)).toBeVisible();
  await page.keyboard.press(String(number));
  await expect(menu(page)).toHaveCount(0);
}
async function visibleFocus(page:Page,selector:string){
  const control=page.locator(selector);
  await expect(control).toBeFocused();
  // Focus alone cannot tell whether a sticky bar or another panel hides
  // the control. Check its first line and allow taller output sections.
  await expect.poll(()=>control.evaluate(el=>{
    const root=el.getRootNode();
    const host=root instanceof ShadowRoot?root.host:el;
    const rect=el.getBoundingClientRect();
    const hit=document.elementFromPoint(rect.left+rect.width/2,rect.top+Math.min(14,rect.height/2));
    return !!hit&&host.contains(hit)&&document.documentElement.scrollWidth<=innerWidth+1;
  })).toBe(true);
}

for(const [width,height] of [[1366,768],[390,844],[320,240]]){
  test('eight direct panel destinations at '+width+' × '+height,async({page})=>{
    await page.setViewportSize({width,height});
    await page.emulateMedia({reducedMotion:'reduce'});
    await startAtlas(page);
    await choose(page,3);
    await visibleFocus(page,'.cm-content,.plain-editor');
    await choose(page,4);
    await visibleFocus(page,'.timeline [aria-current=step]');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await expect(page.locator('.timeline button').nth(1)).toHaveAttribute('aria-current','step');
    await choose(page,1);
    await visibleFocus(page,'.atlas-toolbar .button-tabs [aria-pressed=true]');
    await choose(page,2);
    await visibleFocus(page,'#dossier-title');
    await choose(page,5);
    await visibleFocus(page,'#study-inspector [role=tab][aria-selected=true]');
    await expect(page.locator('#study-inspector [role=tab][aria-selected=true]')).toHaveAccessibleName('Sources');
    await choose(page,7);
    await visibleFocus(page,'.read-place select');
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('.read-place select')).toHaveValue('diagram');
    await choose(page,8);
    await visibleFocus(page,'.roadmap [aria-current=step]');
    await choose(page,6);
    await visibleFocus(page,'#workpad .result');
    await choose(page,7);
    await visibleFocus(page,'.read-place select');
    await choose(page,4);
    await expect(page.locator('.timeline button').nth(1)).toBeFocused();
  });
}

test('escape preserves an editor selection and a change of pane keeps the draft',async({page})=>{
  await startAtlas(page,'file-open');
  await choose(page,3);
  await visibleFocus(page,'.cm-content,.plain-editor');
  // A first jump during lazy loading intentionally keeps the native text
  // field intact until the learner explicitly chooses enhanced editing.
  if(await page.locator('.plain-editor').isVisible()){
    await page.getByRole('button',{name:'Enhanced editor'}).click();
    await expect(page.locator('.cm-content')).toBeVisible();
    await choose(page,3);
  }
  await expect(page.locator('.cm-content')).toBeFocused();
  await page.keyboard.press('Alt+j');
  await expect(menu(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.cm-content')).toBeFocused();
  await page.getByRole('button',{name:'Plain editor'}).click();
  const area=page.locator('.plain-editor');
  const draft='// my local edit\n'+await area.inputValue();
  await area.fill(draft);
  await area.evaluate((el:HTMLTextAreaElement)=>el.setSelectionRange(3,5));
  await page.keyboard.press('Alt+j');
  await expect(menu(page).getByRole('button')).toHaveCount(9);
  await page.keyboard.press('Escape');
  await expect(area).toBeFocused();
  expect(await area.evaluate((el:HTMLTextAreaElement)=>[el.selectionStart,el.selectionEnd])).toEqual([3,5]);
  await choose(page,8);
  await choose(page,3);
  await visibleFocus(page,'.plain-editor');
  await expect(area).toHaveValue(draft);
});

test('the skip control, grid and help entry work without the global shortcut',async({page})=>{
  await startAtlas(page);
  const skip=page.locator('.jump-skip');
  await skip.focus();
  await page.keyboard.press('Enter');
  const grid=menu(page);
  await expect(grid.getByRole('button',{name:'Map'})).toBeFocused();
  for(const [key,button] of [['ArrowDown','Code editor'],['End','Lesson'],['Home','Map'],['ArrowLeft','Lesson']]){
    await page.keyboard.press(key);
    await expect(grid.getByRole('button',{name:button})).toBeFocused();
  }
  await page.keyboard.press('Escape');
  await expect(skip).toBeFocused();
  const help=page.getByRole('button',{name:'Help',exact:true});
  await help.click();
  const jump=page.locator('dialog[open]').getByRole('button',{name:'Jump to pane'});
  await expect(jump).toBeVisible();
  await page.keyboard.press('Alt+j');
  await expect(grid).toHaveCount(0);
  await jump.click();
  await expect(grid).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
});

test('one column follows vertical arrows and a full map can return to code',async({page})=>{
  await startAtlas(page);
  await page.getByRole('button',{name:'Focus on the map'}).click();
  await page.keyboard.press('Alt+j');
  await expect(menu(page).getByRole('button',{name:'Map'})).toBeFocused();
  await page.setViewportSize({width:390,height:844});
  await page.keyboard.press('ArrowDown');
  await expect(menu(page).getByRole('button',{name:'Dossier'})).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await visibleFocus(page,'.cm-content,.plain-editor');
  await expect(page.locator('#top')).toHaveAttribute('data-pane','simulation');
});
