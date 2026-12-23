import {expect,test,type Page} from '@playwright/test';
import {startAtlas} from './navigation';
import {createRequire} from 'node:module';

const axePath=createRequire(import.meta.url).resolve('axe-core/axe.min.js');
async function begin(page:Page,width:number,file=false){
  test.setTimeout(60_000);
  await page.setViewportSize({width,height:width===320?740:768});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript({path:axePath});
  await startAtlas(page,file?'file-open':'windows');
  const map=page.locator('#architecture-workspace');
  const control=map.getByRole('combobox',{name:'Visible links'});
  const button=(name:string)=>map.getByRole('button',{name,exact:true});
  const pane=(name:string)=>page.locator('.pane-switcher').getByRole('button',{name,exact:true});
  const link=(from:string,to:string)=>map.locator('[data-from="component.'+from+'"][data-to="component.'+to+'"]');
  const nodes=map.locator('[data-node-id]');
  const links=map.locator('[data-edge-id]');
  const count=button('Show all links');
  const countLinks=async(n:number)=>{
    await expect(links).toHaveCount(n);
    await expect(count).toHaveText(String(n));
  };
  async function check(){
    const issues=await map.evaluate(async el=>{
      const {axe}=window as unknown as {axe:{run(root:Element,options:{runOnly:string[]}):Promise<{
        violations:{id:string;nodes:{target:string[];failureSummary:string}[]}[]
      }>}};
      const {violations}=await axe.run(el,{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']});
      return violations.map(v=>[v.id,v.nodes.slice(0,2).map(n=>[n.target,n.failureSummary])]);
    });
    expect(issues).toEqual([]);
    const bad=await map.evaluate(el=>Array.from(el.querySelectorAll('.atlas-toolbar button,.atlas-toolbar select'))
      .filter(n=>{
        const rect=n.getBoundingClientRect();
        return rect.width<43.9||rect.height<43.9||rect.left<0||rect.right>innerWidth;
      }).map(n=>n.textContent));
    expect(bad).toEqual([]);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  return {map,control,button,pane,link,nodes,links,count,countLinks,check};
}

for(const width of [1366,320]){
  test('isolate links and keep trace steps, keyboard selection, filters and the outline synchronized at '+width,async({page})=>{
    const {map,control,button,pane,link,nodes,links,count,countLinks,check}=await begin(page,width);
    const mobile=width===320;
    await expect(nodes).toHaveCount(27);
    await expect(links).toHaveCount(29);
    const positions=()=>nodes.evaluateAll(all=>all.map(n=>{
      const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height];
    }));
    const before=await positions();
    await control.selectOption('selection');
    await countLinks(4);
    if(!mobile)expect(await positions()).toEqual(before);
    const ntdll=map.locator('[data-node-id="component.ntdll"]');
    await expect(ntdll).toHaveAccessibleDescription('documented');
    await expect(ntdll).toHaveAttribute('aria-pressed','true');
    await expect(link('application','win32')).toHaveCount(0);
    await expect(link('win32','ntdll')).toHaveCount(1);
    await expect(link('ntdll','system-service-boundary')).toHaveCount(1);
    await check();
    if(mobile)await map.locator('section[data-layer="native-api"] summary').click();
    const selected=link('com','ntdll');
    await selected.press('Enter');
    await expect(page.locator('.dossier .direction')).toContainText('→');
    if(mobile)await pane('Map').click();
    await countLinks(1);
    await expect(selected).toHaveAttribute('aria-pressed','true');
    await control.selectOption('path');
    await countLinks(7);
    await expect(map.locator('.scope-summary')).toContainText('Selected link outside');
    await button('Outline').click();
    await countLinks(7);
    await expect(map.locator('.outline')).toBeVisible();
    await expect(nodes).toHaveCount(27);
    await button('Layers').click();
    await control.selectOption('step');
    await countLinks(1);
    await expect(link('application','win32')).toHaveCount(1);
    if(mobile)await pane('Trace').click();
    else await page.locator('#workpad [data-action=trace]').click();
    await page.locator('.timeline [data-event-id]').nth(2).click();
    if(mobile)await pane('Map').click();
    await countLinks(2);
    await expect(link('win32','ntdll')).toHaveCount(1);
    await expect(link('ntdll','system-service-boundary')).toHaveAttribute('data-trace','true');
    await button('Filters').click();
    const filters=page.getByRole('dialog');
    await filters.getByLabel('Layer',{exact:true}).selectOption('native-api');
    await filters.getByRole('button',{name:'Apply filters'}).click();
    await countLinks(1);
    await expect(link('win32','ntdll')).toHaveCount(1);
    await count.press('Enter');
    await expect(control).toBeFocused();
    await expect(control).toHaveValue('all');
    await expect(links).toHaveCount(2);
    await button('Clear all').click();
    await expect(links).toHaveCount(29);
    await expect(ntdll).toHaveAttribute('aria-pressed','true');
    await button('Key +').click();
    await expect(map.locator('.connection-key')).toContainText('Return');
    await check();
  });
}

test('the file-open map keeps its markers in place while following a repeated participant',async({page})=>{
  const {map,control,nodes,links,countLinks,link,check}=await begin(page,1366,true);
  await expect(nodes).toHaveCount(13);
  await expect(links).toHaveCount(14);
  const before=await links.evaluateAll(all=>Object.fromEntries(all.map(node=>[node.getAttribute('data-edge-id'),node.getAttribute('style')])));
  await control.selectOption('step');
  await countLinks(1);
  await page.locator('.timeline [data-event-id]').nth(9).click();
  await countLinks(2);
  await expect(map.locator('.connector.return')).toHaveCount(1);
  await expect(link('access-checks','io-manager')).toHaveCount(1);
  await control.selectOption('selection');
  const after=await links.evaluateAll(all=>all.map(node=>({id:node.getAttribute('data-edge-id')??'',style:node.getAttribute('style')})));
  expect(after.length).toBeGreaterThan(2);
  for(const {id,style}of after)expect(style).toBe(before[id]);
  await check();
});
