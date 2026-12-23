import { expect, test, type Page } from '@playwright/test';
import {startAtlas} from './navigation';
import { parts } from '../../src/domain/system-view.ts';
import { createRequire } from 'node:module';

const axePath=createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const action=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const home=async(page:Page)=>{
  await startAtlas(page);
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

async function dialogFits(page:Page){
  await fits(page);
  expect(await page.locator('dialog[open]').evaluateAll(nodes=>nodes.map(node=>node.scrollWidth-node.clientWidth).filter(x=>x>1))).toEqual([]);
  expect(await page.locator('dialog[open] button:visible').evaluateAll(nodes=>nodes.filter(node=>node.scrollWidth-node.clientWidth>1)
    .map(n=>n.textContent))).toEqual([]);
}


const open=async(page:Page)=>{
  await action(page,'Windows system view').click();
  await expect(page.locator('.pc-scene')).toBeVisible();
  await expect(page.locator('dialog[open]')).toHaveCount(1);
};
const close=async(page:Page)=>{
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
};

for(const width of [320,1366]){
  test('navigate the workstation and inspect a topic at '+width,async({page})=>{
    test.setTimeout(90000);
    await page.addInitScript({path:axePath});
    await page.setViewportSize({width,height:width===320?640:768});
    await home(page);
    await open(page);
    const illustration=page.locator('.pc-window');
    const topic=page.locator('.pc-topic select');
    const node=page.locator('.pc-details label select').last();
    const headline=page.locator('.pc-headline h3');
    await expect(node).toHaveValue('component.ntdll');
    await dialogFits(page);
    await accessibility(page);
    for(const part of parts){
      const key=page.locator('[data-callout="'+part.area+'"]');
      await key.click();
      await expect(key).toHaveAttribute('aria-pressed','true');
      await expect(topic).toHaveValue(part.topic);
      await expect(node).toHaveValue('component.'+part.component);
      await expect(page.locator('.pc-window')).toHaveAttribute('data-zone',part.area);
    }
    const first=illustration.locator('[data-callout]').first();
    await first.focus();
    await first.press('End');
    await expect(illustration.locator('[data-callout=connectivity]')).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(first).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(headline).toHaveText('Desktop & Shell');
    await action(page,'Zoom').click();
    await expect(illustration).toHaveAttribute('data-zoomed','true');
    await expect(illustration.locator('[aria-pressed=true]')).toBeInViewport();
    const box=await illustration.boundingBox();
    if(!box)throw Error('Missing drawing');
    const x=box.x+.72*box.width;
    const y=box.y+.88*box.height;
    const before=await illustration.evaluate(el=>el.scrollLeft);
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x-100,y-16,{steps:6});
    await page.mouse.up();
    await expect.poll(()=>illustration.evaluate(el=>el.scrollLeft)).toBeGreaterThan(before+50);
    await expect(topic).toHaveValue('shell');
    await action(page,'Fit').click();
    const size=await page.locator('.pc-scene').boundingBox();
    if(!size)throw Error('Missing workstation');
    await page.locator('.pc-scene').click({position:{x:580*size.width/720,y:233*size.height/490}});
    await expect(topic).toHaveValue('directory');
    if(width<900)await action(page,'Details').click();
    await expect(headline).toHaveText('Server & virtualization');
    await action(page,'Next system topic').click();
    await expect(topic).not.toHaveValue('directory');
    await action(page,'Previous system topic').click();
    await expect(topic).toHaveValue('directory');
    await node.selectOption('component.windows-server');
    await page.locator('.pc-question summary').click();
    await expect(page.locator('.pc-question p')).toBeVisible();
    await dialogFits(page);
    if(width<900){
      await action(page,'Back to system').click();
      await expect(action(page,'Explore parts')).toBeFocused();
      await expect(page.locator('.pc-scene')).toBeInViewport();
    }
    await close(page);
    await expect(action(page,'Windows system view')).toBeFocused();
    await open(page);
    await expect(topic).toHaveValue('directory');
    await page.locator('.pc-actions').getByRole('button',{name:'Helper'}).click();
    await expect(page.locator('#api-reference')).toContainText('CountAtDepth');
    await expect(page).toHaveURL(/#\/api\/.*workflow\.directory/);
  });
}

test('carry the chosen component into every reading, learning and simulation destination',async({page})=>{
  test.setTimeout(90000);
  await page.setViewportSize({width:1366,height:768});
  await home(page);
  await open(page);
  const top=page.locator('#top');
  const reading=page.locator('.pc-reading');
  const options=page.locator('.pc-details select');
  await options.first().selectOption({index:1});
  await expect(options.nth(1)).not.toHaveValue('windows');
  await options.nth(1).selectOption('windows');
  await options.last().selectOption('component.disk');
  await expect(reading).toContainText('Storage device');
  for(const [name,route,selector] of [
    ['Entry','component/component.disk','#component-entry'],
    ['Sources','explore/component.disk','.dossier'],
    ['Article','article/component.disk','#article'],
    ['Open map','explore/component.disk','#architecture-workspace'],
    ['API','api/','#api-reference'],
    ['Lesson','learn/','#learning-preview'],
    ['Trace','explore/component.disk','#workbench-content'],
    ['Try lab','explore/','#workpad'],
  ] as const){
    await page.locator('.pc-actions').getByRole('button',{name,exact:name!=='Try lab'}).click();
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect.poll(()=>new URL(page.url()).hash).toContain('#/'+route);
    await expect(page.locator(selector)).toBeVisible();
    if(name==='Sources')await expect(page).toHaveURL(/\.sources&/);
    if(name==='Trace')await expect(top).toHaveAttribute('data-pane','trace');
    if(name==='Try lab')await expect(top).toHaveAttribute('data-pane','simulation');
    await open(page);
    await expect(options.last()).toHaveValue('component.disk');
  }
  await action(page,'Current map').click();
  await expect(options.last()).not.toHaveValue('component.disk');
});

test('step across a choice, continue in Stories and inspect either ending without discarding edits',async({page})=>{
  test.setTimeout(90000);
  await page.addInitScript({path:axePath});
  await page.setViewportSize({width:1200,height:720});
  await home(page);
  await action(page,'Plain editor').click();
  const draft=page.locator('.plain-editor');
  await draft.fill('kept at home');
  await open(page);
  await action(page,'Follow a task').click();
  await page.getByLabel('Windows task',{exact:true}).selectOption('open');
  await action(page,'Next task step').press('ArrowRight');
  await action(page,'Next task step').press('ArrowRight');
  const choice=page.locator('.pc-choice button');
  await expect(choice).toHaveCount(2);
  await expect(action(page,'Next task step')).toHaveAttribute('aria-disabled','true');
  await expect(page.locator('.pc-toolbar')).toContainText('Choose a path');
  await dialogFits(page);
  await accessibility(page);
  await choice.last().click();
  await expect(page.getByRole('group',{name:'Task playback'})).toBeFocused();
  await expect(page.locator('.pc-task h3')).toHaveText('Translate the drive letter');
  await expect(page.locator('.pc-window')).toHaveAttribute('data-zone','infrastructure');
  await action(page,'Full story').click();
  await expect(page.locator('.story-caption h3')).toHaveText('Translate the drive letter');
  await action(page,'Next story step').click();
  await close(page);
  await open(page);
  await expect(page.locator('.pc-task h3')).toHaveText('Route the UNC request');
  await action(page,'Previous task step').click();
  await action(page,'Trace step').click();
  await expect(page).toHaveURL(/#\/explore\/trace\.mapped-file\.sm-drivepath/);
  await open(page);
  const tryLab=page.locator('.pc-code button').first();
  await expect(tryLab).toContainText('Atlas');
  await tryLab.click();
  await expect(draft).toHaveValue(/WNetGetUniversalNameW/);
  await draft.fill('saved share draft');
  await open(page);
  await tryLab.press('Enter');
  const confirm=page.getByRole('dialog',{name:/Keep your draft/});
  await expect(confirm.locator('pre')).toContainText('WNetGetUniversalNameW');
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await accessibility(page);
  await page.keyboard.press('Escape');
  await expect(tryLab).toBeFocused();
  await tryLab.click();
  await action(page,'Open my draft').click();
  await expect(draft).toHaveValue('saved share draft');
  await open(page);
  await tryLab.click();
  await action(page,'Replace with Atlas').click();
  await expect(draft).toHaveValue(/WNetGetUniversalNameW/);
  await open(page);
  await page.locator('.pc-playback nav button').last().click();
  await action(page,'Other ending').click();
  await choice.first().click();
  await expect(page.locator('.pc-task h3')).toHaveText('Request a handle');
  await expect(tryLab).toContainText('CreateFileW');
  await action(page,'Explore topic').click();
  await expect(page.locator('.pc-topic select')).toHaveValue('file-open');
  await action(page,'Follow a task').click();
  await expect(page.locator('.pc-task h3')).toHaveText('Request a handle');
  await page.locator('[data-callout=essentials]').click();
  await tryLab.click();
  await expect(draft).toHaveValue('kept at home');
});

test('automatic playback stops at the decision and responds to motion preferences',async({page})=>{
  test.setTimeout(60000);
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript({path:axePath});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await home(page);
  await open(page);
  await action(page,'Follow a task').click();
  await page.getByLabel('Windows task',{exact:true}).selectOption('open');
  await page.getByLabel('Task speed').selectOption('2');
  await action(page,'Play task').click();
  await expect(action(page,'Pause task')).toBeVisible();
  await action(page,'Pause task').click();
  await expect(action(page,'Play task')).toBeVisible();
  await action(page,'Play task').click();
  await expect(page.locator('.pc-choice')).toBeVisible({timeout:18000});
  await expect(action(page,'Choose an ending')).toHaveAttribute('aria-disabled','true');
  await action(page,'Choose').click();
  await expect(page.locator('.pc-choice')).toBeInViewport();
  await page.locator('.pc-choice button').last().click();
  await expect(page.locator('.pc-mini')).toContainText('Translate the drive letter');
  await action(page,'Play task').click();
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(action(page,'Choose a step manually')).toHaveAttribute('aria-disabled','true');
  await expect(page.getByLabel('Task speed')).toBeDisabled();
  await action(page,'Next task step').click();
  await expect(page.locator('.pc-mini')).toContainText('Route the UNC request');
  await dialogFits(page);
  await accessibility(page);
  await page.emulateMedia({forcedColors:'active',reducedMotion:'reduce'});
  await action(page,'Explore parts').click();
  await action(page,'Zoom').click();
  await expect(page.locator('.pc-board [aria-pressed=true]')).toBeInViewport();
  await action(page,'Fit').click();
  await dialogFits(page);
});

test('reach the same system from search, help and the directory',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await home(page);
  await page.getByRole('combobox',{name:'Search the atlas'}).click();
  await action(page,'Explore the system visually').click();
  await page.locator('[data-callout=devices]').click();
  await close(page);
  await action(page,'Help').click();
  await action(page,'System view').click();
  await expect(page.locator('.pc-topic select')).toHaveValue('usb');
  await close(page);
  await page.locator('.all-topics').click();
  await page.locator('.arrange-topics').getByRole('button',{name:'System'}).click();
  await expect(page.locator('.pc-topic select')).toHaveValue('usb');
});

test('long workstation names remain readable at 320 pixels without stretching a selector',async({page})=>{
  test.setTimeout(70000);
  await page.setViewportSize({width:320,height:640});
  await startAtlas(page);
  const entries=[
    ['selection-state.selection-read','IUIAutomationSelectionItemPattern.CurrentIsSelected'],
    ['package-family.manifest-family-get','IAppxManifestPackageId::GetPackageFamilyName'],
    ['update-results.install-precheck','IUpdateInstaller::RebootRequiredBeforeInstallation'],
    ['jobs.job-counts','JOBOBJECT_BASIC_ACCOUNTING_INFORMATION'],
  ] as const;
  for(const large of [false,true]){
    if(large){
      await action(page,'Display settings').click();
      await page.getByLabel('Larger reading text').check();
      await close(page);
    }
    for(const [id,title] of entries){
      await page.evaluate(fragment=>{location.hash='#/system/'+fragment;},id);
      const name=page.locator('.pc-reading b');
      await expect(name).toHaveText(title);
      await name.scrollIntoViewIfNeeded();
      await expect(name).toBeInViewport();
      const chooser=page.locator('.pc-details > label').last().getByRole('combobox');
      await expect(chooser).toHaveAttribute('title',title);
      await expect(chooser.locator('option:checked')).toHaveAttribute('aria-label',title);
      const overflow=await page.locator('.pc-details, .pc-details label, .pc-reading, .system-view').evaluateAll(nodes=>
        nodes.filter(e=>e.clientWidth+1<e.scrollWidth).map(e=>e.className||e.tagName));
      expect(overflow).toEqual([]);
      await dialogFits(page);
      await close(page);
    }
  }
});

for(const place of ['Windows system view','Windows infrastructure']){
  test(place+' respects a new focus command after opening an article',async({page})=>{
    await page.setViewportSize({width:1366,height:768});
    await home(page);
    const system=action(page,'Windows system view');
    await system.press('Enter');
    const pc=page.getByRole('dialog',{name:'Windows system view'});
    if(place==='Windows infrastructure')await pc.getByRole('button',{name:'Infrastructure',exact:true}).click();
    const article=page.getByRole('dialog',{name:place}).getByRole('button',{name:'Article',exact:true});
    await article.evaluate(async button=>{
      if(!(button instanceof HTMLButtonElement))throw new Error('Missing article command');
      button.click();
      await Promise.resolve();
      const controls=document.querySelectorAll<HTMLElement>('button[aria-label="Windows system view"]');
      const trigger=Array.from(controls).find(el=>el.getClientRects().length);
      if(!trigger||document.querySelector('dialog[open]'))throw new Error('View did not close');
      trigger.focus({preventScroll:true});
      await new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
    });
    await expect(page.locator('#article')).toBeVisible();
    await expect(system).toBeFocused({timeout:1800});
    await page.keyboard.press('Enter');
    await expect(pc).toBeVisible();
  });
}
