import {expect,test,type Page} from '@playwright/test';
import {openPublished,startAtlas} from './navigation';
import {createRequire} from 'node:module';

const axePath=createRequire(import.meta.url).resolve('axe-core/axe.min.js');
async function audit(page:Page){
  const issues=await page.evaluate(async()=>{
    const {axe}=window as unknown as {axe:{run(root:Document,options:{runOnly:string[]}):Promise<{
      violations:{id:string;nodes:{target:string[];failureSummary:string}[]}[]
    }>}};
    const {violations}=await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']});
    return violations.map(v=>[v.id,v.nodes.slice(0,2).map(n=>[n.target,n.failureSummary])]);
  });
  expect(issues).toEqual([]);
}

const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const player=(page:Page)=>page.getByRole('region',{name:'Map trace'});
const steps=(page:Page)=>player(page).locator('[data-visit]');
const now=(page:Page)=>player(page).locator('[aria-current=step]');
const normal=(page:Page)=>page.locator('#workpad [data-event-id][aria-current=step]');
async function begin(page:Page,width=1366,height=768,reduced=false,topic:'windows'|'file-open'='windows'){
  await page.addInitScript({path:axePath});
  await page.setViewportSize({width,height});
  await page.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'});
  await startAtlas(page,topic);
}

test('focus map plays one trace, changes stops from the keyboard and retains the edited lab',async({page})=>{
  await begin(page);
  const editor=page.locator('#example .cm-content');
  await editor.press('Control+End');
  await page.keyboard.type('  ');
  const contents=await editor.innerText();
  expect(contents.endsWith('  ')).toBe(true);
  await button(page,'Focus on the map').click();
  await expect(page.locator('#workpad')).toBeHidden();
  await expect(steps(page)).toHaveCount(8);
  await expect(page.locator('.platform-map [data-node-id]')).toHaveCount(27);
  await expect(page.locator('.platform-map .link-hit')).toHaveCount(29);
  await steps(page).nth(2).click();
  await expect(now(page)).toHaveAttribute('data-visit','trace.windows.ntdll');
  await expect(page.locator('.platform-map [data-node-id="component.ntdll"]')).toHaveAttribute('aria-pressed','true');
  await expect(player(page)).toContainText('Enter a system service');
  await now(page).press('ArrowRight');
  await expect(now(page)).toBeFocused();
  await expect(now(page)).toHaveAttribute('data-visit','trace.windows.system-service-boundary');
  await page.keyboard.press('End');
  await expect(button(page,'Replay map trace')).toBeEnabled();
  await expect(button(page,'Next map step')).toBeDisabled();
  await player(page).getByLabel('Map trace speed').selectOption('2');
  await button(page,'Replay map trace').click();
  await expect(button(page,'Pause map trace')).toBeVisible();
  await expect(now(page)).toHaveAttribute('data-visit','trace.windows.win32');
  await button(page,'Pause map trace').click();
  await expect(button(page,'Play map trace')).toBeEnabled();
  await button(page,'Reset map trace').click();
  await expect(button(page,'Previous map step')).toBeDisabled();
  await button(page,'Next map step').click();
  await expect(now(page)).toHaveAttribute('data-visit','trace.windows.win32');
  await button(page,'Show in trace').click();
  await expect(player(page)).toHaveCount(0);
  await expect(normal(page)).toHaveAttribute('data-event-id','trace.windows.win32');
  await expect(page.getByLabel('Playback speed',{exact:true})).toHaveValue('2');
  await expect(page.locator('#workpad [data-action=trace]')).toBeFocused();
  await page.locator('#workpad [data-action=simulation]').click();
  await expect.poll(()=>editor.innerText()).toBe(contents);
});

test('map playback handles repeated visits separately, respects reduced motion and opens exact evidence',async({page})=>{
  await begin(page,1200,720,true,'file-open');
  await button(page,'Focus on the map').click();
  await expect(steps(page)).toHaveCount(15);
  await expect(button(page,'Manual steps · Playback disabled')).toBeDisabled();
  await expect(player(page).getByLabel('Map trace speed')).toBeDisabled();
  await steps(page).nth(6).click();
  await expect(player(page)).toContainText('I/O Manager handles NtCreateFile');
  await steps(page).nth(9).click();
  await expect(player(page)).toContainText('The I/O Manager prepares the open');
  await expect(now(page)).toHaveAttribute('data-visit','trace.file-open.09b-dispatch');
  await audit(page);
  await button(page,'Map step sources').click();
  await expect(player(page)).toHaveCount(0);
  await expect(page.locator('#dossier-title')).toBeFocused();
  await expect(page.locator('.dossier')).toContainText('The I/O Manager prepares the open');
  await expect(page.locator('.dossier a[href^="https://learn.microsoft.com/"]').first()).toHaveText('Windows Security Model for Driver Developers');
  await button(page,'Focus on the map').click();
  await expect(now(page)).toHaveAttribute('data-visit','trace.file-open.09b-dispatch');
  await now(page).press('Escape');
  await expect(button(page,'Focus on the map')).toBeFocused();
});

test('focused playback hands a numbered stop back to the stacked trace on reflow',async({page})=>{
  await begin(page,1680,945);
  await button(page,'Focus on the map').click();
  await steps(page).nth(3).click();
  await expect(steps(page).nth(3).locator('b')).toBeVisible();
  await audit(page);
  for(const [width,height] of [[1680,945],[1440,900],[1366,768],[1280,744],[1200,720]] as const){
    await page.setViewportSize({width,height});
    await expect.poll(()=>player(page).evaluate(root=>{
      const items=Array.from(root.querySelectorAll<HTMLElement>('button,select,b,.mp-steps,.mp-info,p'));
      return items.filter(e=>e.offsetWidth&&(
        e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1||
        (e.matches('button,select')&&Math.min(e.offsetHeight,e.offsetWidth)<44)
      )).map(e=>e.getAttribute('aria-label')||e.textContent);
    })).toEqual([]);
  }
  await audit(page);
  await now(page).focus();
  await page.setViewportSize({width:320,height:568});
  await expect(player(page)).toHaveCount(0);
  await expect(normal(page)).toHaveAttribute('data-event-id','trace.windows.system-service-boundary');
  await expect(normal(page)).toBeFocused();
  await expect(normal(page)).toBeInViewport();
  await page.setViewportSize({width:1440,height:900});
  await expect(button(page,'Focus on the map')).toBeVisible();
  await expect(normal(page)).toBeFocused();
});

for(const topic of ['windows','file-open'] as const)test('map playback keeps the active participant in view in the outline and layers · '+topic,async({page})=>{
  await begin(page,1200,720,false,topic);
  await button(page,'Focus on the map').click();
  const map=page.locator('#architecture-workspace');
  const participant=map.locator('[data-node-id][data-trace=true]');
  await map.getByRole('button',{name:'Outline',exact:true}).click();
  const check=async()=>{
    await expect(participant).toHaveCount(1);
    await expect(participant).toBeInViewport({ratio:0.99,timeout:2000});
    await expect(now(page)).toBeFocused();
  };
  await now(page).focus();
  await page.keyboard.press('End');
  await check();
  await page.keyboard.press('Home');
  await check();
  await button(page,'Start map trace').click();
  await expect(button(page,'Pause map trace')).toBeVisible();
  await now(page).focus();
  await expect(button(page,'Pause map trace')).toHaveCount(0,{timeout:1400});
  await map.getByRole('button',{name:'Layers',exact:true}).click();
  await now(page).focus();
  await page.keyboard.press('Home');
  await check();
  const count=await steps(page).count();
  for(let i=1;i<count;i++){
    await page.keyboard.press('ArrowRight');
    await expect(now(page)).toHaveAccessibleName(new RegExp('^Map step '+(i+1)+' ·'));
    await check();
  }
  await expect(page.locator('#top')).toBeInViewport({ratio:0.99});
});

for(const [id,width,height,large,first,last] of [
  ['current-thread',1200,720,false,'process','ep-log'],
  ['sleep-models',1680,945,false,'application','system-power'],
  ['time',1200,720,true,'domain','utc-fields'],
  ['wmi-origin',1200,720,true,'wb-parent','bstr-free'],
] as const)test('a history warning keeps the focused trace participant in view · '+id,async({page})=>{
  await page.setViewportSize({width,height});
  await page.emulateMedia({reducedMotion:'reduce'});
  const topic='workflow.'+id;
  await openPublished(page, '/#/explore/'+topic+'?workflow='+topic+'&view=layer.overview&step=1');
  await expect(page.locator('#top')).toHaveAttribute('data-topic-id',topic);
  if(large){
    await button(page,'Display settings').click();
    await page.getByLabel('Larger reading text').check();
    await page.keyboard.press('Escape');
  }
  await expect(page.locator('#top')).toHaveAttribute('data-large',String(large));
  await button(page,'Focus on the map').click();
  const selected=page.locator('.architecture [data-node-id][aria-pressed=true][data-trace=true]');
  const visible=async(component:string)=>{
    await expect(selected).toHaveAttribute('data-node-id','component.'+component);
    // The banner changes the scrollport. Let ResizeObserver reveal the new target.
    await expect(selected).toBeInViewport({ratio:0.99,timeout:2000});
    await expect(now(page)).toBeFocused();
    await expect(now(page)).toBeInViewport({ratio:0.99});
  };
  // The shared link starts on the article. Enter selects the first participant.
  await now(page).press('Enter');
  await visible(first);
  await now(page).press('End');
  await visible(last);
  await now(page).press('Home');
  await visible(first);
  await expect(page.locator('.alerts').filter({hasText:'Browser history is unavailable'})).toHaveCount(0);
  await page.evaluate(()=>{
    history.replaceState=history.pushState=()=>{throw new DOMException('Denied','SecurityError');};
  });
  await now(page).press('End');
  await expect(page.locator('.alerts')).toContainText('Browser history is unavailable');
  await expect(now(page)).toHaveAttribute('data-visit','trace.'+id+'.'+last);
  await visible(last);
  await now(page).press('Home');
  await visible(first);
});
