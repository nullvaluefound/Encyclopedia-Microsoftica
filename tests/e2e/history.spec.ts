import {openPublished,startAtlas} from './navigation';
import { expect, test } from '@playwright/test';

test('phone inspection opens the selected dossier and preserves the map and trace on return', async({page}) => {
  await page.setViewportSize({width:390,height:844});
  await startAtlas(page,'file-open');
  const outline = page.locator('[data-view=outline]');
  await expect(page.getByRole('button',{name:'Outline',exact:true})).toHaveAttribute('aria-pressed','true');
  await outline.locator('[data-node-id="component.io-manager"]').press('Enter');
  await expect(page.locator('#dossier-title')).toBeFocused();
  await expect(page.locator('#dossier-title')).toHaveText('I/O Manager');
  await page.goBack();
  await expect(outline).toBeVisible();
  await outline.locator('[data-edge-id]').last().press('Enter');
  await expect(page.locator('#dossier-title')).toBeFocused();
  await expect(page.locator('.dossier')).toContainText('relationship');
  await expect(page.locator('.meta')).toContainText('Trace 1/15');
  await expect(page.locator('.pane-switcher')).toBeInViewport();
});

test('browser Back and Forward restore the view while keeping the live draft separate', async ({ page }) => {
  await startAtlas(page,'file-open');
  const map = page.locator('[data-view=layer]');
  await map.locator('[data-node-id="component.ntdll"]').click();
  await expect(page.locator('aside h2')).toHaveText('Ntdll');
  await page.getByRole('tab',{name:'Sources'}).click();
  await expect(page).toHaveURL(/layer\.sources/);
  await page.locator('[data-action=simulation]').click();
  await page.getByRole('button',{name:'Plain editor',exact:true}).click();
  const input = page.locator('.plain-editor');
  const draft = (await input.inputValue()).replace('notes.txt','navigation42.txt');
  await input.fill(draft);
  await page.locator('[data-action=graph]').click();
  await expect(page.locator('[data-view=graph]')).toBeVisible();
  await expect(page).toHaveURL(/graph\.sources/);
  await page.goBack();
  await expect(map).toBeVisible();
  await expect(page.getByRole('tab',{name:'Sources'})).toHaveAttribute('aria-selected','true');
  await expect(input).toHaveValue(draft);
  await page.goBack();
  await expect(page.locator('[data-action=trace]')).toHaveAttribute('aria-pressed','true');
  await page.goBack();
  await expect(page.getByRole('tab',{name:'Overview'})).toHaveAttribute('aria-selected','true');
  await page.goBack();
  await expect(page.locator('aside h2')).toHaveText('CreateFileW');
  await page.goForward();
  await expect(page.locator('aside h2')).toHaveText('Ntdll');
  await page.goForward();
  await page.goForward();
  await expect(page.locator('[data-action=simulation]')).toHaveAttribute('aria-pressed','true');
  await expect(input).toHaveValue(draft);
  await page.getByRole('button',{name:'Enhanced editor',exact:true}).click();
  await expect(page.locator('.cm-content')).toContainText('navigation42.txt');
  expect(page.url()).not.toContain('navigation42');
  expect(await page.evaluate(() => Object.keys(history.state))).toEqual(['atlasEntry']);
  await expect(page.locator('[data-result-event]')).toHaveCount(0);
});

test('step changes do not flood undo history and returning cancels playback', async ({ page }) => {
  await startAtlas(page,'file-open');
  await page.locator('[data-view=layer] [data-node-id="component.ntdll"]').click();
  await expect(page).toHaveURL(/component\.ntdll/);
  const count = await page.evaluate(() => history.length);
  for (let n=0; n<3; n++) await page.locator('[data-action=next]').click();
  await expect(page).toHaveURL(/step=4/);
  expect(await page.evaluate(() => history.length)).toBe(count);
  await page.getByRole('button',{name:'Play',exact:true}).click();
  await expect(page.getByRole('button',{name:'Pause',exact:true})).toBeVisible();
  await page.goBack();
  await expect(page.locator('aside h2')).toHaveText('CreateFileW');
  await expect(page.getByRole('button',{name:'Pause',exact:true})).toHaveCount(0);
  await expect(page.locator('[data-event-id]').first()).toHaveAttribute('aria-current','step');
});

test('legacy and canonical deep links recover on a narrow screen without private input', async ({ page }) => {
  await page.setViewportSize({width:390,height:844});
  await openPublished(page, '/#learning-preview');
  await expect(page.locator('#learning-preview')).toBeVisible();
  await expect(page).toHaveURL(/#\/learn\//);
  await page.reload();
  await expect(page.locator('#learning-preview')).toBeVisible();
  await page.goto('/#/explore/component.ntdll?view=layer.sources');
  await expect(page.getByRole('tab',{name:'Sources'})).toHaveAttribute('aria-selected','true');
  await expect(page.locator('aside h2')).toHaveText('Ntdll');
  await page.goto('/#/explore/component.untrusted?step=3');
  await expect(page.getByRole('alert')).toContainText('Unavailable');
  await expect(page.locator('aside h2')).toHaveText('Ntdll');
  await page.getByRole('button',{name:'Open file-open workflow'}).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page).toHaveURL(/workflow\.file-open/);
});

test('history write denial leaves the workbench interactive and notes durable', async ({page}) => {
  await page.addInitScript(() => {
    history.pushState = history.replaceState = () => { throw new DOMException('Denied','SecurityError'); };
  });
  await startAtlas(page,'file-open');
  await expect(page.locator('.alerts')).toContainText('Browser history is unavailable');
  await page.locator('[data-view=layer] [data-node-id="component.ntdll"]').click();
  await expect(page.locator('#dossier-title')).toHaveText('Ntdll');
  await page.locator('.dossier').getByRole('button',{name:'Add note'}).click();
  await page.locator('.dossier textarea').fill('Kept despite the history error');
  await expect(page.locator('.dossier')).toContainText('Saved locally');
  await page.reload();
  await page.getByRole('button',{name:'Bookmarks',exact:true}).click();
  await expect(page.getByRole('dialog')).toContainText('Kept despite the history error');
});

test('Back returns to a deliberately selected trace dossier and its prior step',async({page})=>{
  await openPublished(page, '/#/explore/trace.file-open.01-application');
  const prior = await page.locator('#dossier-title').textContent();
  const search = page.getByRole('combobox',{name:'Search the atlas'});
  await search.fill('trace.file-open.02-createfilew');
  await page.getByRole('option').first().click();
  await expect(page).toHaveURL(/trace\.file-open\.02-createfilew/);
  await expect(page.locator('.meta')).toContainText('Trace 2/15');
  await page.goBack();
  await expect(page.locator('#dossier-title')).toHaveText(prior ?? '');
  await expect(page.locator('.meta')).toContainText('Trace 1/15');
});

test('opening filters or a note pauses the live trace, and a neighbor can become the new graph center', async ({page})=>{
  await startAtlas(page,'file-open');
  const button = (name:string) => page.getByRole('button',{name,exact:true});
  await button('Start trace').click();
  await button('Filters').click();
  await expect(button('Pause')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(button('Pause')).toHaveCount(0);
  await button('Start trace').click();
  await page.locator('.trace').getByRole('button',{name:'Add note'}).click();
  await expect(button('Pause')).toHaveCount(0);
  await expect(page.locator('.trace textarea')).toBeVisible();
  await page.locator('[data-view=layer] [data-node-id="component.createfilew"]').click();
  await page.locator('[data-action=graph]').click();
  const graph = page.locator('[data-view=graph]');
  await graph.locator('[data-node-id="component.kernel32"]').click();
  await expect(page.locator('.graph-tools')).toContainText('Near CreateFileW');
  await button('Center on selection').click();
  await expect(page.locator('.graph-tools')).toContainText('Near Kernel32');
  await expect(graph.locator('[data-node-id="component.ntdll"]')).toBeVisible();
});

test('the chosen language dossier previews the reviewed example and protects an incompatible draft',async({page})=>{
  await startAtlas(page,'file-open');
  const button = (name:string) => page.getByRole('button',{name,exact:true});
  await page.locator('[data-action=simulation]').click();
  await button('Plain editor').click();
  await page.locator('.plain-editor').fill('unsupported draft');
  const search = page.getByRole('combobox',{name:'Search the atlas'});
  await search.fill('example.file-open.python');
  await page.getByRole('option').first().click();
  await page.getByRole('tab',{name:'Code',exact:true}).click();
  await expect(page.locator('.dossier pre')).toContainText('open_file');
  await expect(page.locator('.dossier pre')).not.toContainText('unsupported draft');
  await button('Open simulator').click();
  await button('Cancel').click();
  await expect(page.locator('.plain-editor')).toHaveValue('unsupported draft');
  await button('Open simulator').click();
  await button('Replace edits').click();
  await expect(page.locator('.plain-editor')).toHaveValue(/open_file/);
  await expect(page.getByRole('tab',{name:'Python',exact:true})).toHaveAttribute('aria-selected','true');
});
