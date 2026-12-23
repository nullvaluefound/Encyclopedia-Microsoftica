import {startAtlas} from './navigation';
import { expect, test, type Page } from '@playwright/test';

const graph=(page:Page)=>page.locator('#architecture-workspace [data-view=graph]');
const mapButton=(page:Page,name:string)=>page.locator('#architecture-workspace').getByRole('button',{name,exact:true});
const traceButton=(page:Page,name:string)=>page.locator('#workpad .controls').getByRole('button',{name,exact:true});

async function openGraph(page:Page) {
  await page.setViewportSize({width:1366,height:768});
  await startAtlas(page);
  await mapButton(page,'Graph').click();
  await expect(graph(page).locator('.graph-node')).toHaveCount(5);
  await page.locator('#workpad [data-action=trace]').click();
}

test('steps and plays the outgoing connection, keeping the active graph and keyboard focus together',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await openGraph(page);
  const view=graph(page);
  const node=view.locator('.graph-node[data-trace=true]');
  const edge=view.locator('.graph-edge[data-trace=true]');
  await expect(mapButton(page,'Reveal trace participant')).toBeVisible();
  await traceButton(page,'Next').click();
  await expect(node).toHaveAttribute('data-node-id','component.win32');
  await expect(node).toHaveAttribute('aria-pressed','true');
  await expect(edge).toHaveAttribute('data-to','component.ntdll');
  await expect(mapButton(page,'Reveal trace participant')).toHaveCount(0);
  await page.locator('#workpad').getByLabel('Playback speed').selectOption('0.5');
  await traceButton(page,'Play').click();
  const marker=view.locator('.traveler');
  await expect(marker).toBeVisible();
  const x=await marker.evaluate(el=>el.getBoundingClientRect().x);
  await expect.poll(()=>marker.evaluate(el=>el.getBoundingClientRect().x)).toBeGreaterThan(x+2);
  await page.locator('#workpad').getByLabel('Playback speed').selectOption('2');
  await expect(node).toHaveAttribute('data-node-id','component.ntdll');
  await expect(edge).toHaveAttribute('data-to','component.system-service-boundary');
  await edge.focus();
  await expect(edge).toBeFocused();
  await expect(marker).toHaveCount(0);
  await expect(traceButton(page,'Play')).toBeVisible();
  await page.keyboard.press('Home');
  await expect(node).toBeFocused();
  await traceButton(page,'Play').click();
  await view.locator('.graph-scroll').dispatchEvent('pointerdown');
  await expect(traceButton(page,'Play')).toBeVisible();
  await expect(marker).toHaveCount(0);
});

test('honors collapsed neighborhoods, keeps zoom, and shows the active connection without motion',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await openGraph(page);
  await mapButton(page,'Collapse').click();
  await traceButton(page,'Next').click();
  const view=graph(page);
  await expect(view.locator('.graph-node')).toHaveCount(1);
  await expect(view.locator('.graph-node')).toHaveAttribute('data-node-id','component.ntdll');
  await expect(mapButton(page,'Reveal trace participant')).toBeVisible();
  await mapButton(page,'Expand one hop').click();
  await mapButton(page,'Zoom in').click();
  await traceButton(page,'Next').click();
  await traceButton(page,'Next').click();
  await expect(view.locator('.graph-scale')).toContainText('125%');
  await expect(view.locator('.graph-node[aria-pressed=true]')).toHaveAttribute('data-node-id','component.system-service-boundary');
  await expect(view.locator('.graph-edge[data-trace=true]')).toHaveAttribute('data-from','component.system-service-boundary');
  await expect(traceButton(page,'Play')).toHaveAttribute('aria-disabled','true');
  await expect(view.locator('.traveler')).toHaveCount(0);
  await traceButton(page,'Reset').click();
  await expect(view.locator('.graph-node[data-trace=true]')).toHaveAttribute('data-node-id','component.application');
  await page.setViewportSize({width:360,height:740});
  await page.locator('.pane-switcher button').first().click();
  await expect(view.locator('.branch-center [data-trace=true]')).toHaveAttribute('data-node-id','component.application');
  await expect(view.locator('[data-edge-id][data-trace=true]')).toHaveAttribute('data-to','component.win32');
});

test('holds the current trace while inspecting its dossier, timeline or a background tab',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await openGraph(page);
  await page.locator('#workpad').getByLabel('Playback speed').selectOption('0.5');
  for(const target of [page.locator('#dossier-tab'),page.locator('#workpad .timeline button').last()]){
    await traceButton(page,'Start trace').click();
    await expect(traceButton(page,'Pause')).toBeVisible();
    await target.focus();
    await expect(traceButton(page,'Start trace')).toBeVisible();
    await expect(target).toBeFocused();
    await expect(graph(page).locator('.traveler')).toHaveCount(0);
  }
  await traceButton(page,'Next').click();
  await traceButton(page,'Play').click();
  await expect(traceButton(page,'Pause')).toBeVisible();
  const before=await page.locator('.timeline [aria-current]').getAttribute('data-event-id');
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(traceButton(page,'Play')).toBeVisible();
  await page.evaluate(()=>{
    Reflect.deleteProperty(document,'hidden');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(traceButton(page,'Play')).toBeVisible();
  await expect(page.locator('.timeline [aria-current]')).toHaveAttribute('data-event-id',before??'');
});
