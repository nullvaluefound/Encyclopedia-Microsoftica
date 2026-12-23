import {openPublished,startAtlas} from './navigation';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { ContentManifest } from '../../src/domain/content/schemas';

const manifest: ContentManifest = JSON.parse(readFileSync(new URL('../../src/generated/content/file-open.manifest.json', import.meta.url), 'utf8'));
const { records } = manifest;
const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const active = (page: Page) => page.locator('[data-event-id][aria-current="step"]');
const propertyList = (page: Page, selector: string, key: string) =>
  page.locator(selector).evaluateAll((elements, attr) => elements.map((el) => el.getAttribute(attr)), key);
const problems = async (page: Page) => page.evaluate(async () => {
  const axe = (window as unknown as {
    axe: { run(root: Document, options: {runOnly:string[]}): Promise<{ violations: Array<{id:string;nodes:{target:string[]}[]}> }> };
  }).axe;
  return (await axe.run(document, {runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']})).violations
    .map(({id,nodes}) => [id,nodes.map((n) => n.target)]);
});

test('every component and connection resolves its published sources in two keyboard actions', async({page})=>{
  await startAtlas(page,'file-open');
  for(const record of [...records.components,...records.relationships]){
    const attr=record.kind==='component' ? 'data-node-id' : 'data-edge-id';
    const item=page.locator(`[data-view="layer"] [${attr}="${record.id}"]`);
    await item.press('Enter');
    await expect(item).toHaveAttribute('aria-pressed','true');
    await page.getByRole('tab',{name:'Sources'}).press('Enter');
    const expected = record.sourceIds.map(id=>records.sources.find((s)=>s.id===id)?.url);
    expect(expected.length).toBeGreaterThan(0);
    await expect(page.locator('.citation a')).toHaveCount(expected.length);
    expect(await propertyList(page,'.citation a','href')).toEqual(expected);
    await expect(page.locator('.citation').first()).toContainText('Reviewed');
  }
});

test('semantic layer and one-hop graph match visual membership, direction, selection and trace', async ({page}) => {
  await page.addInitScript({path:axePath});
  await openPublished(page, '/#/explore/component.io-manager');
  await expect(page.locator('.dossier h2')).toHaveText('I/O Manager');
  await page.getByRole('tab',{name:'Overview'}).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab',{name:'Overview'})).toHaveAttribute('aria-selected','true');
  await page.keyboard.press('Enter');
  await expect(page.locator('.citation a').first()).toHaveAttribute('rel','noopener noreferrer');
  await expect(page.locator('.citation a').first()).toHaveAttribute('href',/^https:\/\/learn\.microsoft\.com\//);
  await expect(page.locator('.citation').first()).toContainText('Reviewed');
  const read = async (view: string) => page.locator(`[data-view="${view}"]`).evaluate((root) => ({
    nodes: [...root.querySelectorAll('[data-node-id]')].map((e) => [e.getAttribute('data-node-id'),e.getAttribute('aria-pressed'),e.getAttribute('data-trace')]),
    edges: [...root.querySelectorAll('[data-edge-id]')].map((e) => ['data-edge-id','data-from','data-to','aria-pressed','data-trace'].map((attr) => e.getAttribute(attr))),
  }));
  const layer = await read('layer');
  expect(layer.nodes.length).toBe(records.components.length);
  expect(layer.edges.length).toBe(records.relationships.length);
  await button(page,'Outline').click();
  expect(await read('outline')).toEqual(layer);
  await page.locator('[data-action=graph]').click();
  await expect(page.locator('[data-view=graph] [data-node-id]')).toHaveCount(5);
  await button(page,'Collapse').click();
  await expect(page.locator('[data-view=graph] [data-node-id]')).toHaveCount(1);
  // Edge labels are mounted in a separate portal after measuring the
  // nodes. Wait for the collapsed portal before expanding it again.
  await expect(page.locator('[data-view=graph] [data-edge-id]')).toHaveCount(0);
  await button(page,'Expand one hop').click();
  // The Object Manager links directly to access checks as well as the four center links.
  let graph = await read('graph');
  await expect.poll(async () => {
    graph = await read('graph');
    return [graph.nodes.length,graph.edges.length];
  }).toEqual([5,5]);
  // A portal can have five children before WebKit paints the positioned
  // labels. Require all five to pass actual hit testing in the same frame.
  await expect.poll(()=>page.locator('[data-view=graph] [data-edge-id]').evaluateAll((buttons) => ({
    count:buttons.length,
    covered:buttons.filter((button) => {
      const rect = button.getBoundingClientRect();
      return !button.contains(document.elementFromPoint(rect.left + rect.width/2, rect.top + rect.height/2));
    }).map((button)=>button.getAttribute('data-edge-id')),
  }))).toEqual({count:5,covered:[]});
  await button(page,'Outline').click();
  expect(await read('outline')).toEqual(graph);
  await button(page,'Outline').click();
  await page.locator('[data-view=graph] [data-edge-id="relationship.io-manager-object-manager"]').click();
  await expect(page.locator('.dossier')).toContainText('I/O Manager → Object Manager');
  await page.locator('.dossier').getByRole('button',{name:'Bookmark',exact:true}).click();
  await button(page,'Back through selection trail').click();
  await expect(page.locator('.dossier h2')).toHaveText('I/O Manager');
  await page.locator('[data-action=pan-right]').click();
  await button(page,'Zoom in').click();
  await button(page,'Fit').click();
  await page.locator('[data-view=graph] [data-node-id="component.object-manager"]').click();
  await expect(page.locator('.dossier h2')).toHaveText('Object Manager');
  expect(await problems(page)).toEqual([]);
});

test('search, conditional filtering, explicit selection recovery and stale links', async ({ page }) => {
  await startAtlas(page,'file-open');
  await page.locator('.dossier').waitFor();
  await page.keyboard.press('/');
  const search = page.getByRole('combobox',{name:'Search the atlas'});
  await expect(search).toBeFocused();
  await search.fill('missing-private-search');
  await expect(page.getByRole('status')).toContainText('No matches');
  await search.fill('x'.repeat(101));
  await expect(page.getByRole('status')).toContainText('100 characters');
  await search.fill('ntdll.dll');
  await search.press('Enter');
  await expect(page.locator('.dossier h2')).toHaveText('Ntdll');
  expect(page.url()).not.toContain('missing-private-search');
  await search.fill('access');
  await search.press('Escape');
  await expect(search).toBeFocused();
  await button(page,'Filters').click();
  await page.getByRole('combobox',{name:'Condition',exact:true}).selectOption('lower-stack=required');
  await expect(page.getByRole('dialog')).toContainText('2 components · 1 relationship');
  await button(page,'Apply filters').click();
  await button(page,'Keep selection').click();
  await expect(page.locator('[data-view=layer] [data-edge-id]')).toHaveCount(1);
  await expect(page.locator('.dossier h2')).toHaveText('Ntdll');
  await button(page,'Reveal selection').click();
  await expect(page.locator('[data-view=layer] [data-node-id="component.ntdll"]')).toBeVisible();
  await page.goto('/#/explore/component.gone');
  await expect(page.getByRole('alert')).toContainText(/Unknown or retired atlas item/);
  await button(page,'Open file-open workflow').click();
  await expect(page.locator('.dossier h2')).toHaveText(records.workflows[0].title);
});

test('trace preserves keyboard focus, supports repeated participants, branches, replay and reduced motion', async ({page}) => {
  await startAtlas(page,'file-open');
  await page.locator('[data-action=trace]').click();
  const next = page.locator('[data-action=next]');
  await expect(active(page)).toHaveAttribute('data-event-id',records.traceEvents[0].id);
  await next.focus();
  for(let n=1;n<=9;n++){
    await next.press('Enter');
    await expect(next).toBeFocused();
    await expect(active(page)).toHaveAttribute('data-event-id',records.traceEvents[n].id);
    await expect(page.locator('[data-view=layer] [data-trace=true][data-node-id]')).toHaveAttribute('data-node-id',records.traceEvents[n].componentId);
    await expect(page.locator('.dossier .trace-note')).toContainText(records.traceEvents[n].summary);
  }
  await button(page,'Conditions').click();
  await expect(page.getByRole('dialog')).toContainText('Reparse processing');
  await page.keyboard.press('Escape');
  await button(page,'Reset').click();
  await page.getByLabel('Playback speed').selectOption('2');
  await button(page,'Start trace').focus();
  await page.keyboard.press('Enter');
  await expect(button(page,'Pause')).toBeFocused();
  await expect(active(page)).toHaveAttribute('data-event-id',records.traceEvents[1].id);
  await button(page,'Pause').press('Enter');
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(button(page,'Play')).toHaveAttribute('aria-disabled','true');
  await expect(page.locator('.traveler')).toHaveCount(0);
  const membership = await propertyList(page, '[data-event-id]','data-event-id');
  await button(page,'Text trace').click();
  expect(await propertyList(page,'.ordered [data-event-id]','data-event-id')).toEqual(membership);
  expect(membership).toEqual(records.workflows[0].eventIds);
  await page.locator('[data-event-id]').last().press('Enter');
  await expect(button(page,'Knowledge check')).toBeVisible();
  await expect(next).toHaveAttribute('aria-disabled','true');
  await button(page,'Previous').click();
  await expect(active(page)).toHaveAttribute('data-event-id',records.traceEvents.at(-2)?.id ?? '');
});

test('playback travels along the active edge, pauses and follows the same connection on a phone', async ({page}) => {
  await page.setViewportSize({width:1366,height:768});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await startAtlas(page,'file-open');
  await page.getByLabel('Playback speed').selectOption('0.5');
  await button(page,'Start trace').press('Enter');
  const marker = page.locator('.layer-map .traveler');
  await expect(marker).toBeVisible();
  const travel = await marker.evaluate(async (el) => {
    const circle = el as SVGCircleElement;
    const line = circle.previousElementSibling as SVGPathElement;
    const origin = line.getPointAtLength(0);
    const target = line.getPointAtLength(line.getTotalLength());
    const start = circle.getCTM()?.e ?? -1;
    for (let i=0; i<20; i++) {
      await new Promise<void>((r) => requestAnimationFrame(() => r()));
      const matrix = circle.getCTM();
      if (matrix && matrix.e > start+0.5 && start >= origin.x && matrix.e <= target.x
        && Math.abs(matrix.f-origin.y)<1) return true;
    }
    return false;
  });
  expect(travel).toBe(true);
  await expect(button(page,'Pause')).toBeFocused();
  await button(page,'Pause').press('Enter');
  await expect(marker).toHaveCount(0);
  await page.setViewportSize({width:390,height:844});
  await page.locator('.pane-switcher').getByRole('button',{name:'Trace'}).click();
  const handoff = page.locator('.handoff');
  await expect(handoff).toBeVisible();
  await expect(handoff).toContainText('Application');
  await expect(handoff).toContainText('CreateFileW');
  await button(page,'Start trace').click();
  await expect(handoff.locator('circle')).toBeVisible();
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(handoff.locator('circle')).toHaveCount(0);
  await page.locator('[data-action=next]').click();
  await expect(handoff).toContainText('Kernel32');
  await handoff.locator('.transfer').click();
  await expect(page.locator('.direction')).toContainText('CreateFileW → Kernel32');
  await expect(page.locator('.meta')).toContainText('Trace 2/15');
  await page.locator('.pane-switcher').getByRole('button',{name:'Trace'}).click();
  expect(await problemsWithOverflow(page)).toBe(false);
});

function problemsWithOverflow(page:Page) {
  return page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
}

test('all language families normalize to the same result and private drafts never leave the tab', async ({page,baseURL}) => {
  const requests:string[] = [];
  const errors:string[] = [];
  page.on('request',(req)=>requests.push(JSON.stringify([req.method(),req.url(),req.postData(),req.headers()])));
  page.on('pageerror',(error)=>errors.push(error.message));
  page.on('console',(msg)=>{if(msg.type()==='error') errors.push(msg.text());});
  await page.addInitScript({path:axePath});
  await startAtlas(page,'file-open');
  await page.locator('[data-action=simulation]').click();
  await expect(page.locator('.cm-content')).toBeVisible();
  await expect(page.locator('.cm-content')).toHaveAttribute('aria-label','C/C++ simulation editor');
  await page.locator('.cm-content').focus();
  await page.keyboard.press('Tab');
  await expect(page.locator('.cm-content')).not.toBeFocused();
  await button(page,'Plain editor').click();
  const editor = page.locator('.plain-editor');
  const original = await editor.inputValue();
  await editor.fill(original.replace('notes.txt','privateABC.txt').replace('FILE_SHARE_READ','0'));
  const results = new Set<string>();
  for (const entry of records.languageExamples) {
    await page.getByRole('tab',{name:entry.title,exact:true}).click();
    await expect(editor).toHaveValue(/privateABC/);
    await button(page,'Simulate file open').click();
    await expect(page.locator('.simulator [role=status]')).toContainText('blocked while open');
    const key = await page.locator('[data-key]').textContent();
    expect(key).toContain(manifest.digest);
    results.add(key ?? '');
    expect(await propertyList(page,'[data-result-event]','data-result-event')).toEqual(records.workflows[0].eventIds);
  }
  expect(results.size).toBe(1);
  await editor.fill('PRIVATE INPUT <img src=x onerror=alert(1)>');
  await editor.press('End');
  await editor.press('/');
  await expect(editor).toBeFocused();
  await button(page,'Simulate file open').click();
  await expect(page.locator('#diagnostic')).toContainText('Line 1, column 1');
  await expect(page.locator('[data-key]')).toHaveCount(0);
  await expect(page.locator('.simulator')).toContainText('stale');
  await page.getByRole('tab',{name:'C#'}).click();
  await button(page,'Cancel').click();
  await expect(editor).toHaveValue(/PRIVATE INPUT/);
  await page.getByRole('tab',{name:'C#'}).click();
  await button(page,'Replace edits').click();
  await expect(editor).not.toHaveValue(/PRIVATE INPUT/);
  await button(page,'Validate').click();
  await expect(page.locator('.simulator [role=status]')).toContainText('Valid teaching form');
  expect(page.url()).not.toMatch(/PRIVATE|privateABC/i);
  expect(requests.every((r)=>r.startsWith(`["GET","${baseURL}/`) && !/privateABC|PRIVATE INPUT/.test(r))).toBe(true);
  expect(errors).toEqual([]);
  expect(await problems(page)).toEqual([]);
});

test('missing enhancement chunks retain equivalent, keyboard-operable editing and graph outline', async ({page}) => {
  await page.route(/\/assets\/(?:Graph|Editor)-.*\.js/,route=>route.abort('failed'));
  await startAtlas(page,'file-open');
  await page.locator('[data-action=graph]').click();
  await button(page,'Collapse').click();
  await button(page,'Expand one hop').click();
  await expect(page.getByText(/Graph unavailable/)).toBeVisible();
  const outline = page.locator('[data-view=outline]');
  await expect(outline.locator('[data-node-id]')).toHaveCount(3);
  await outline.locator('[data-edge-id]').first().press('Enter');
  await expect(page.locator('.direction')).toBeVisible();
  await page.locator('[data-action=simulation]').click();
  await expect(page.getByText(/Enhanced editor unavailable/)).toBeVisible();
  await page.getByRole('textbox',{name:'C/C++ simulation editor'}).fill('bad');
  await button(page,'Validate').click();
  await button(page,'Focus issue').click();
  await expect(page.locator('.plain-editor')).toBeFocused();
});
