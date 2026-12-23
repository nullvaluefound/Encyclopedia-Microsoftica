import { expect, test } from '@playwright/test';
import {startAtlas} from './navigation';

test('recognized parameters connect the editor, diagram, dossier and event in both directions', async({page})=>{
  await startAtlas(page,'file-open');
  await page.locator('[data-action=simulation]').click();
  await expect(page.locator('.cm-content')).toBeVisible();
  await page.getByRole('button',{name:'Simulate file open'}).click();
  for (const [key,component,step] of [
    ['call','createfilew',2], ['share','createfilew',2], ['disposition','createfilew',2],
    ['path','object-manager',8], ['read','access-checks',9],
  ] as const) {
    await page.locator(`.mappings [data-mapping="${key}"]`).click();
    await expect(page.locator('.meta')).toContainText(`Trace ${step}/15`);
    await expect(page.locator('.map-node[aria-pressed=true]')).toHaveAttribute('data-node-id',`component.${component}`);
    await expect(page.locator('.map-node[aria-pressed=true]')).toHaveAttribute('data-trace','true');
    await expect(page.locator('.cm-active-mapping').first()).toBeVisible();
    await expect(page.locator('.cm-content')).toBeFocused();
  }
  await page.getByRole('button',{name:'Inspect the returned handle'}).click();
  await expect(page.locator('.dossier')).toContainText('no system handle');
  await expect(page.locator('.meta')).toContainText('Trace 14/15');
  await page.getByRole('button',{name:'Back through selection trail'}).click();
  await expect(page.locator('.meta')).toContainText('Trace 9/15');
  await page.locator('[data-action=trace]').click();
  await expect(page.locator('.code-preview [data-mapping=read]')).toContainText('GENERIC_READ');
  await page.locator('.timeline button').nth(7).click();
  await expect(page.locator('.code-preview [data-mapping=path] mark')).toContainText('notes.txt');
  await page.locator('.code-preview').click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect.poll(()=>page.evaluate(()=>getSelection()?.toString())).toContain('notes.txt');
  await expect(page.locator('.sim-status')).toContainText('opened-existing');
  await expect(page.locator('.cm-active-mapping')).toContainText('notes.txt');
  await page.locator('[data-action=graph]').click();
  await expect(page.locator('[data-view=graph] .map-node[aria-pressed=true]')).toHaveAttribute('data-node-id','component.object-manager');
});

for (const plain of [false, true]) {
  test(`sharing comparison edits the ${plain ? 'plain' : 'enhanced'} editor and invalidates the previous result`, async ({page}) => {
    await startAtlas(page,'file-open');
    await page.locator('[data-action=simulation]').click();
    const action = (name:string) => page.getByRole('button',{name,exact:true});
    if (plain) await action('Plain editor').click();
    const visible = page.locator(plain ? '.plain-editor' : '.cm-content');
    const text = () => plain ? visible.inputValue() : visible.textContent();
    const status = page.locator('.simulator [role=status]');
    await expect(visible).toBeVisible();
    await action('Simulate file open').click();
    await expect(status).toContainText('allowed by sharing');
    await action('Exclusive').click();
    await expect(action('Exclusive')).toHaveAttribute('aria-pressed','true');
    await expect.poll(text).not.toContain('FILE_SHARE_READ');
    await expect(page.locator('.result')).toContainText('stale');
    await expect(status).toHaveCount(0);
    await action('Simulate file open').click();
    await expect(status).toContainText('blocked while open');
    if (!plain) {
      await visible.press('Control+z');
      await expect.poll(text).toContain('FILE_SHARE_READ');
      await expect(status).toHaveCount(0);
      await action('Exclusive').click();
    }
    for (const language of ['C#','Rust','Python','PowerShell','C/C++']) {
      await page.getByRole('tab',{name:language,exact:true}).click();
      await expect(action('Exclusive')).toHaveAttribute('aria-pressed','true');
      await action('Share read').click();
      await action('Simulate file open').click();
      await expect(status).toContainText('allowed by sharing');
      await action('Exclusive').click();
      await action('Simulate file open').click();
      await expect(status).toContainText('blocked while open');
    }
    await action('Share read').click();
    await expect.poll(text).toContain('FILE_SHARE_READ');
  });
}

test('enhanced editor supports undo, keyboard exit and linked diagnostic focus under the deployment CSP', async ({page}) => {
  const violations: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error') violations.push(message.text()); });
  await startAtlas(page,'file-open');
  await page.locator('[data-action=simulation]').click();
  const editor = page.locator('.cm-content');
  await expect(editor).toBeVisible();
  expect(await editor.evaluate((field) => field.getRootNode() instanceof ShadowRoot)).toBe(true);
  await editor.focus();
  await page.keyboard.press('Control+Home');
  await page.keyboard.insertText('B');
  await expect(editor).toContainText('B#include');
  await page.keyboard.press('Control+z');
  await expect(editor).not.toContainText('B#include');
  await page.keyboard.press('Control+Home');
  await page.keyboard.insertText('x'.repeat(16_385));
  await expect(page.getByRole('alert')).toContainText('16 KiB');
  await expect(editor).not.toContainText('xxx');
  await page.keyboard.press('Control+Home');
  await page.keyboard.insertText('B');
  await page.getByRole('button',{name:'Validate',exact:true}).click();
  await expect(page.locator('#diagnostic')).toContainText('Line 1, column 1');
  await expect(editor).toHaveAttribute('aria-invalid','true');
  await page.getByRole('button',{name:'Focus issue'}).click();
  await expect(editor).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(editor).not.toBeFocused();
  await page.getByRole('button',{name:'Reset example'}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Reset example'}).click();
  await expect(page.locator('#diagnostic')).toHaveCount(0);
  await page.getByRole('button',{name:'Simulate file open'}).click();
  await expect(page.locator('.simulator [role="status"]')).toContainText('opened-existing');
  expect(violations).toEqual([]);
});

test('phone reflow and the plain editor preserve mapped values without leaking code or losing trace position',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await startAtlas(page,'file-open');
  const panes=page.locator('.pane-switcher');
  await panes.getByRole('button',{name:'Trace'}).click();
  await page.locator('[data-action=next]').click();
  await panes.getByRole('button',{name:'Simulator'}).click();
  await page.getByRole('button',{name:'Plain editor'}).click();
  const editor=page.locator('.plain-editor');
  await editor.fill((await editor.inputValue()).replace('notes.txt','study123.txt'));
  await expect(page.locator('.meta')).toContainText('Edited');
  await page.setViewportSize({width:768,height:1024});
  await expect(editor).toHaveValue(/study123/);
  await page.setViewportSize({width:320,height:800});
  await expect(editor).toHaveValue(/study123/);
  await expect(page.locator('.meta')).toContainText('Trace 2/15');
  await panes.getByRole('button',{name:'Trace'}).click();
  await page.locator('.timeline button').nth(7).click();
  await page.locator('.preview-jump').click();
  await expect(editor).toBeFocused();
  expect(await editor.evaluate((e:HTMLTextAreaElement)=>e.value.slice(e.selectionStart,e.selectionEnd))).toContain('study123.txt');
  await page.getByRole('tab',{name:'Rust',exact:true}).click();
  await expect(editor).toHaveValue(/study123/);
  await page.getByRole('button',{name:'Simulate file open'}).click();
  await expect(page.locator('.simulator [role="status"]')).toContainText('opened-existing');
  expect(page.url()).not.toContain('study123');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);
});

test('composition, fast consecutive lines and undo preserve the draft and never start a simulation',async({page,browserName})=>{
  await startAtlas(page);
  const editor=page.locator('#example .cm-content');
  const lines=editor.locator('.cm-line');
  await editor.press('Control+a');
  await page.keyboard.insertText('start');
  await expect(lines).toHaveText(['start']);
  const ime=browserName==='chromium'?await page.context().newCDPSession(page):null;
  if(ime){
    await ime.send('Input.imeSetComposition',{text:'日',selectionStart:1,selectionEnd:1});
    await expect(lines).toHaveText(['start日']);
    await ime.send('Input.imeSetComposition',{text:'日本',selectionStart:2,selectionEnd:2});
    await expect(lines).toHaveText(['start日本']);
  }
  // An input-method confirmation key can bubble through the shadow
  // root. The workbench must leave that event to the editor.
  const accepted=await editor.evaluate(element=>
    ['F2',' ','Enter'].map(key=>element.dispatchEvent(new KeyboardEvent('keydown',{
      key,ctrlKey:key!=='F2',bubbles:true,composed:true,cancelable:true,isComposing:true,keyCode:229,
    }))));
  expect(accepted).toEqual([true,true,true]);
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  if(ime){
    await ime.send('Input.insertText',{text:'日本'});
    await ime.detach();
  }else await page.keyboard.insertText('日本');
  await expect(lines).toHaveText(['start日本']);
  await page.keyboard.press('Control+z');
  await expect(lines).toHaveText(['start']);
  await page.keyboard.press('Control+y');
  await expect(lines).toHaveText(['start日本']);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Shift+Enter');
  await page.keyboard.insertText('end');
  await expect(lines).toHaveText(['start日本','','end']);
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await expect(lines).toHaveText(['start日本','']);
  await expect(editor).toBeFocused();
});
