import {openPublished,startAtlas} from './navigation';
import { expect, test, type Locator } from '@playwright/test';

async function visibleInPane(target:Locator){
  await expect(target).toBeVisible();
  await expect.poll(()=>target.evaluate(button=>{
    const matrix=button.closest('.matrix-scroll');
    const viewport=matrix??button.closest('.map-viewport');
    if(!viewport)return false;
    const rect=button.getBoundingClientRect(), frame=viewport.getBoundingClientRect();
    const head=matrix?.querySelector('thead')?.getBoundingClientRect();
    const corner=matrix?.querySelector('thead th')?.getBoundingClientRect();
    return rect.top>=(!button.closest('thead')&&head?head.bottom:frame.top)-1 &&
      rect.bottom<=frame.top+viewport.clientHeight+1 &&
      rect.left>=(!button.closest('th[scope="row"]')&&corner?corner.right:frame.left)-1 &&
      rect.right<=frame.left+viewport.clientWidth+1;
  })).toBe(true);
}

test('search opens an off-trace Windows component and keeps it in view through a resize',async({page})=>{
  await page.setViewportSize({width:1366,height:768});
  await openPublished(page, '/#/explore/component.tcp-ip?workflow=workflow.network&view=layer.overview');
  const pane=page.locator('.architecture');
  const selected=pane.locator('[data-node-id][aria-pressed=true]');
  await expect(page.locator('.dossier h2')).toHaveText('Windows TCP/IP stack');
  await visibleInPane(selected);
  const box=page.getByRole('combobox',{name:'Search the atlas'});
  await box.fill('WFP');
  await expect(page.getByRole('option').first()).toContainText('Windows Filtering Platform');
  await box.press('Enter');
  await expect(selected).toHaveAttribute('data-node-id','component.wfp');
  await expect(page.locator('.dossier')).toContainText('Outside this trace');
  await visibleInPane(selected);
  await page.setViewportSize({width:1200,height:690});
  await visibleInPane(selected);
  await pane.locator('[data-action=matrix]').press('Enter');
  await expect(pane.locator('.matrix')).toBeVisible();
  await visibleInPane(selected);
  await pane.locator('[data-action=layer]').press('Enter');
  await visibleInPane(selected);
  await page.locator('.dossier .open-component').click();
  await expect(page.locator('#component-entry')).toContainText('Windows Filtering Platform');
  await expect(page.locator('#component-entry')).toContainText('Network');
});

test('a link stays visible past both pinned headers in the matrix on desktop and mobile',async({page})=>{
  await page.setViewportSize({width:1200,height:690});
  const key='relationship.network.bfe.wfp';
  await openPublished(page, '/#/explore/'+key+'?workflow=workflow.network&view=matrix.overview');
  const grid=page.locator('.matrix-scroll');
  const selected=grid.locator('[data-edge-id="'+key+'"]');
  await expect(selected).toHaveAttribute('aria-pressed','true');
  await visibleInPane(selected);
  await page.setViewportSize({width:320,height:640});
  await page.locator('.pane-switcher').getByRole('button',{name:'Map',exact:true}).click();
  await visibleInPane(selected);
  await selected.focus();
  await page.keyboard.press('ArrowUp');
  const sibling=grid.locator('[data-from="component.tcp-ip"][data-to="component.wfp"]');
  await expect(sibling).toBeFocused();
  await visibleInPane(sibling);
  await page.keyboard.press('ArrowLeft');
  const neighbor=grid.locator('[data-from="component.tcp-ip"][data-to="component.routes"]');
  await expect(neighbor).toBeFocused();
  await visibleInPane(neighbor);
  await page.keyboard.press('Enter');
  await expect(page.locator('.dossier .direction')).toContainText('IP routing table');
  await page.locator('.pane-switcher').getByRole('button',{name:'Map',exact:true}).click();
  await expect(neighbor).toHaveAttribute('aria-pressed','true');
  await visibleInPane(neighbor);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('a Windows file resolves to its specific subsystem and long identifiers stay readable',async({page})=>{
  await page.setViewportSize({width:1366,height:768});
  await openPublished(page, '/#/explore/component.power-broadcast?workflow=workflow.power-events&view=layer.overview');
  const node=page.locator('.diagram-node[aria-pressed=true]');
  await visibleInPane(node);
  await expect(node).toContainText('Power broadcast');
  expect(await node.evaluate(el=>el.scrollHeight-el.clientHeight)).toBeLessThanOrEqual(1);
  const search=page.getByRole('combobox',{name:'Search the atlas'});
  await search.fill('WM_POWERBROADCAST');
  await expect(page.getByRole('option').first()).toContainText('Power setting change message');
  await search.fill('tcpip.sys');
  await expect(page.getByRole('option').first()).toContainText('Windows TCP/IP stack');
  await search.press('Enter');
  const file=page.locator('.module-detail');
  await expect(file.locator('h3')).toHaveText('tcpip.sys');
  await file.getByRole('button',{name:'Entry',exact:true}).click();
  await expect(page.locator('#component-entry')).toContainText('Windows TCP/IP stack');
});

test('matrix keeps full row names legible and explains both endpoints for links, gaps and trace steps',async({page})=>{
  await page.setViewportSize({width:1366,height:768});
  await startAtlas(page);
  await page.locator('.architecture [data-action=matrix]').click();
  const matrix=page.locator('.matrix');
  const note=matrix.locator('.matrix-info');
  const row=matrix.locator('[data-node-id="component.ntdll"] span').last();
  const edge=matrix.locator('[data-from="component.ntdll"][data-to="component.system-service-boundary"]');
  await visibleInPane(row);
  await expect.poll(()=>row.evaluate(el=>el.getBoundingClientRect().height)).toBeLessThan(24);
  await edge.focus();
  await expect(note).toContainText('NTDLL → 09 System call boundary · crosses');
  await visibleInPane(edge);
  await matrix.locator('tbody tr').nth(7).locator('td').first().hover();
  await expect(note).toContainText('No link in this view');
  await matrix.locator('tbody tr').nth(7).locator('td').nth(7).hover();
  await expect(note).toContainText('Same component');
  await page.locator('#workpad [data-action=trace]').click();
  const next=page.locator('#workpad .controls [data-action=next]');
  for(let i=1;i<7;i++){
    await next.press('Enter');
    const active=matrix.locator('[data-edge-id][data-trace=true]');
    await visibleInPane(active);
    await expect(note).toContainText('→');
    await expect(next).toBeFocused();
  }
  await page.setViewportSize({width:320,height:640});
  await page.locator('.pane-switcher').getByRole('button',{name:'Map',exact:true}).click();
  await edge.focus();
  await visibleInPane(edge);
  await expect(note).toContainText('NTDLL → 09 System call boundary · crosses');
  await expect(row).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
